const router = require('express').Router();
const { pool } = require('../config/database');
const { makeCrud } = require('../utils/crud');
const { asyncH, httpError } = require('../utils/helpers');
const { requirePermission } = require('../middleware/roleMiddleware');
const { uploader, publicPath, removeFile } = require('../middleware/uploadMiddleware');

const IMG_SQL = '(SELECT image_path FROM service_images WHERE service_id=services.service_id ORDER BY image_id LIMIT 1) AS image_path';
const crud = makeCrud({
  table: 'services', pk: 'service_id', module: 'Services', label: 'Service', searchCols: ['service_name', 'category'], filters: ['status', 'category'],
  fields: [
    { name: 'service_name', label: 'Service name', type: 'str', required: true, max: 120 },
    { name: 'category', type: 'str', max: 60 },
    { name: 'description', type: 'text' },
    { name: 'price', type: 'dec', required: true },
    { name: 'status', type: 'enum', values: ['Available', 'Unavailable'], default: 'Available' },
    { name: 'is_featured', type: 'bool' }
  ],
  select: `services.*, ${IMG_SQL}`,
  afterSave: async (id, req) => {
    if (!req.file) return;
    const [old] = await pool.query('SELECT image_path FROM service_images WHERE service_id=?', [id]);
    old.forEach((o) => removeFile(o.image_path));
    await pool.query('DELETE FROM service_images WHERE service_id=?', [id]);
    await pool.query('INSERT INTO service_images (service_id,image_path) VALUES (?,?)', [id, publicPath('services', req.file)]);
  },
  beforeDelete: async (id) => {
    const [[{ c }]] = await pool.query('SELECT COUNT(*) c FROM booking_services WHERE service_id=?', [id]);
    if (c > 0) throw httpError(409, 'This service is used in bookings. Set it to Unavailable instead.');
    const [imgs] = await pool.query('SELECT image_path FROM service_images WHERE service_id=?', [id]);
    imgs.forEach((i) => removeFile(i.image_path));
  }
});
const perm = requirePermission('services');
const up = uploader('services', { maxFiles: 1 }).single('image');

router.get('/', asyncH(async (req, res) => {
  const where = ["status='Available'"]; const p = [];
  if (req.query.featured) where.push('is_featured=1');
  if (req.query.category) { where.push('category=?'); p.push(req.query.category); }
  const [rows] = await pool.query(`SELECT services.*, ${IMG_SQL} FROM services WHERE ${where.join(' AND ')} ORDER BY is_featured DESC, category, service_name`, p);
  res.json({ success: true, data: rows });
}));
router.get('/manage', perm, asyncH(crud.list));
router.post('/', perm, up, asyncH(crud.create));
router.get('/:id', perm, asyncH(crud.get));
router.put('/:id', perm, up, asyncH(crud.update));
router.delete('/:id', perm, asyncH(crud.remove));
module.exports = router;
