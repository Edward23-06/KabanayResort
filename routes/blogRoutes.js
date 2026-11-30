const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { body, validationResult } = require('express-validator');
const { pool } = require('../config/database');
const { makeCrud } = require('../utils/crud');
const { asyncH, httpError, slugify, pageParams } = require('../utils/helpers');
const { requirePermission } = require('../middleware/roleMiddleware');
const { uploader } = require('../middleware/uploadMiddleware');
const { notify } = require('../utils/notify');

const nowStr = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const posts = makeCrud({
  table: 'blog_posts', pk: 'post_id', module: 'Blog', label: 'Post', searchCols: ['title'], filters: ['status', 'category_id'],
  from: 'blog_posts LEFT JOIN blog_categories ON blog_categories.category_id=blog_posts.category_id', select: 'blog_posts.*, blog_categories.category_name',
  upload: { dir: 'blogs', column: 'featured_image' },
  fields: [
    { name: 'title', type: 'str', required: true, max: 200 }, { name: 'slug', type: 'str', max: 200 }, { name: 'content', type: 'text', required: true },
    { name: 'category_id', label: 'Category', type: 'int', min: 1 },
    { name: 'status', type: 'enum', values: ['Draft', 'Published'], default: 'Draft' }
  ],
  transform: async (d, req, isUpdate, old) => {
    if (!isUpdate) d.user_id = req.session.user.id;
    if (d.slug !== undefined || !isUpdate) {
      let base = slugify(d.slug || d.title); let slug = base; let n = 1;
      for (;;) {
        const [[r]] = await pool.query('SELECT post_id FROM blog_posts WHERE slug=? AND post_id<>?', [slug, isUpdate ? old.post_id : 0]);
        if (!r) break; slug = `${base}-${++n}`;
      }
      d.slug = slug;
    }
    const status = d.status || (old && old.status);
    if (status === 'Published' && !(old && old.published_at)) d.published_at = nowStr();
    return d;
  }
});
const cats = makeCrud({
  table: 'blog_categories', pk: 'category_id', module: 'Blog', label: 'Category', searchCols: ['category_name'], orderBy: 'category_name',
  fields: [{ name: 'category_name', label: 'Category name', type: 'str', required: true, max: 80 }, { name: 'description', type: 'str', max: 255 }]
});
const comments = makeCrud({
  table: 'blog_comments', pk: 'comment_id', module: 'Blog', label: 'Comment', searchCols: ['guest_name', 'comment'], filters: ['status'],
  from: 'blog_comments JOIN blog_posts ON blog_posts.post_id=blog_comments.post_id', select: 'blog_comments.*, blog_posts.title AS post_title',
  fields: [{ name: 'status', type: 'enum', values: ['Pending', 'Approved', 'Rejected'], required: true }]
});
const perm = requirePermission('blog');
const up = uploader('blogs', { maxFiles: 1 }).single('image');
const commentLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many comments. Please try again later.' } });

// Public
router.get('/posts', asyncH(async (req, res) => {
  const { page, limit, offset } = pageParams(req.query, 6);
  const p = []; let w = "p.status='Published'";
  if (req.query.category) { w += ' AND p.category_id=?'; p.push(req.query.category); }
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) total FROM blog_posts p WHERE ${w}`, p);
  const [rows] = await pool.query(`SELECT p.post_id,p.title,p.slug,LEFT(p.content,220) excerpt,p.featured_image,p.published_at,c.category_name,u.full_name author FROM blog_posts p LEFT JOIN blog_categories c ON c.category_id=p.category_id LEFT JOIN users u ON u.user_id=p.user_id WHERE ${w} ORDER BY p.published_at DESC LIMIT ? OFFSET ?`, [...p, limit, offset]);
  res.json({ success: true, data: rows, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
}));
router.get('/posts/:slug', asyncH(async (req, res) => {
  const [[post]] = await pool.query("SELECT p.*,c.category_name,u.full_name author FROM blog_posts p LEFT JOIN blog_categories c ON c.category_id=p.category_id LEFT JOIN users u ON u.user_id=p.user_id WHERE p.slug=? AND p.status='Published'", [req.params.slug]);
  if (!post) throw httpError(404, 'Post not found.');
  const [cm] = await pool.query("SELECT guest_name,comment,created_at FROM blog_comments WHERE post_id=? AND status='Approved' ORDER BY created_at", [post.post_id]);
  res.json({ success: true, data: { ...post, comments: cm } });
}));
router.get('/categories', asyncH(async (req, res) => { const [r] = await pool.query('SELECT * FROM blog_categories ORDER BY category_name'); res.json({ success: true, data: r }); }));
router.post('/posts/:slug/comments', commentLimiter,
  [body('guest_name').trim().isLength({ min: 2, max: 100 }).withMessage('Name is required.'), body('email').optional({ values: 'falsy' }).isEmail().withMessage('Invalid email.'), body('comment').trim().isLength({ min: 2, max: 1000 }).withMessage('Comment is required (max 1000 chars).')],
  asyncH(async (req, res) => {
    const e = validationResult(req); if (!e.isEmpty()) throw httpError(400, e.array()[0].msg);
    const [[post]] = await pool.query("SELECT post_id FROM blog_posts WHERE slug=? AND status='Published'", [req.params.slug]);
    if (!post) throw httpError(404, 'Post not found.');
    await pool.query('INSERT INTO blog_comments (post_id,guest_name,email,comment) VALUES (?,?,?,?)', [post.post_id, req.body.guest_name, req.body.email || null, req.body.comment]);
    res.status(201).json({ success: true, message: 'Thanks! Your comment will appear after moderation.' });
  }));

// Admin / Staff
router.get('/manage/posts', perm, asyncH(posts.list));
router.get('/manage/posts/:id', perm, asyncH(posts.get));
router.post('/manage/posts', perm, up, asyncH(posts.create));
router.put('/manage/posts/:id', perm, up, asyncH(posts.update));
router.delete('/manage/posts/:id', perm, asyncH(posts.remove));
router.get('/manage/categories', perm, asyncH(cats.list));
router.post('/manage/categories', perm, asyncH(cats.create));
router.put('/manage/categories/:id', perm, asyncH(cats.update));
router.delete('/manage/categories/:id', perm, asyncH(cats.remove));
router.get('/manage/comments', perm, asyncH(comments.list));
router.put('/manage/comments/:id', perm, asyncH(comments.update));
router.delete('/manage/comments/:id', perm, asyncH(comments.remove));
module.exports = router;
