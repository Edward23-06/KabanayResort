const router = require('express').Router();
const { pool } = require('../config/database');
const { makeCrud } = require('../utils/crud');
const { asyncH } = require('../utils/helpers');
const { requirePermission } = require('../middleware/roleMiddleware');
const { uploader } = require('../middleware/uploadMiddleware');
const crud = makeCrud({
  table: 'testimonials', pk: 'testimonial_id', module: 'Testimonials', label: 'Testimonial', searchCols: ['customer_name', 'content'], filters: ['status'],
  upload: { dir: 'testimonials', column: 'image_path' },
  fields: [
    { name: 'customer_name', label: 'Guest name', type: 'str', required: true, max: 120 }, { name: 'content', type: 'text', required: true },
    { name: 'rating', type: 'int', min: 1, max: 5, default: 5 },
    { name: 'status', type: 'enum', values: ['Pending', 'Approved', 'Rejected'], default: 'Approved' }
  ]
});
const perm = requirePermission('testimonials');
const up = uploader('testimonials', { maxFiles: 1 }).single('image');
// Public: approved testimonials + approved verified-guest reviews (first name only)
router.get('/', asyncH(async (req, res) => {
  const limit = Math.min(50, parseInt(req.query.limit, 10) || 12);
  const [rows] = await pool.query(
    `SELECT * FROM (
       SELECT customer_name AS name, content, rating, image_path, created_at FROM testimonials WHERE status='Approved'
       UNION ALL
       SELECT SUBSTRING_INDEX(c.full_name,' ',1), r.review_message, r.rating, NULL, r.created_at FROM reviews r JOIN customers c ON c.customer_id=r.customer_id WHERE r.status='Approved'
     ) t ORDER BY created_at DESC LIMIT ?`, [limit]);
  res.json({ success: true, data: rows });
}));
router.get('/manage', perm, asyncH(crud.list));
router.post('/', perm, up, asyncH(crud.create));
router.get('/:id', perm, asyncH(crud.get));
router.put('/:id', perm, up, asyncH(crud.update));
router.delete('/:id', perm, asyncH(crud.remove));
module.exports = router;
