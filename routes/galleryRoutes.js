const router = require('express').Router();
const { pool } = require('../config/database');
const { makeCrud } = require('../utils/crud');
const { asyncH, httpError } = require('../utils/helpers');
const { requirePermission } = require('../middleware/roleMiddleware');
const { uploader } = require('../middleware/uploadMiddleware');
const crud = makeCrud({
  table: 'gallery', pk: 'gallery_id', module: 'Gallery', label: 'Photo', searchCols: ['title', 'category'], filters: ['status', 'category'], orderBy: 'display_order, gallery_id DESC',
  upload: { dir: 'gallery', column: 'image_path' },
  fields: [
    { name: 'title', type: 'str', max: 150 }, { name: 'description', type: 'str', max: 255 }, { name: 'category', type: 'str', max: 60 },
    { name: 'display_order', label: 'Display order', type: 'int', min: 0, max: 100000, default: 0 },
    { name: 'status', type: 'enum', values: ['Enabled', 'Disabled'], default: 'Enabled' }
  ],
  transform: async (d, req, isUpdate) => { if (!isUpdate && !d.image_path) throw httpError(400, 'Please choose an image.'); return d; }
});
const perm = requirePermission('gallery');
const up = uploader('gallery', { maxFiles: 1 }).single('image');
router.get('/', asyncH(async (req, res) => {
  const p = []; let w = "status='Enabled'";
  if (req.query.category) { w += ' AND category=?'; p.push(req.query.category); }
  const [rows] = await pool.query(`SELECT * FROM gallery WHERE ${w} ORDER BY display_order, gallery_id DESC ${req.query.limit ? 'LIMIT ' + Math.min(50, parseInt(req.query.limit, 10) || 6) : ''}`, p);
  res.json({ success: true, data: rows });
}));
router.get('/manage', perm, asyncH(crud.list));
router.post('/', perm, up, asyncH(crud.create));
router.get('/:id', perm, asyncH(crud.get));
router.put('/:id', perm, up, asyncH(crud.update));
router.delete('/:id', perm, asyncH(crud.remove));
module.exports = router;
