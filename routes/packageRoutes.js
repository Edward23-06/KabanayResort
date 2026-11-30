const router = require('express').Router();
const { pool } = require('../config/database');
const { makeCrud } = require('../utils/crud');
const { asyncH, httpError } = require('../utils/helpers');
const { requirePermission } = require('../middleware/roleMiddleware');
const { uploader } = require('../middleware/uploadMiddleware');

const crud = makeCrud({
  table: 'packages', pk: 'package_id', module: 'Packages', label: 'Package', searchCols: ['package_name'], filters: ['status'],
  upload: { dir: 'packages', column: 'image_path' },
  fields: [
    { name: 'package_name', label: 'Package name', type: 'str', required: true, max: 120 },
    { name: 'description', type: 'text' },
    { name: 'price', type: 'dec', required: true },
    { name: 'duration', type: 'str', max: 60 },
    { name: 'discount', type: 'dec', default: 0 },
    { name: 'valid_from', label: 'Valid from', type: 'date' },
    { name: 'valid_until', label: 'Valid until', type: 'date' },
    { name: 'status', type: 'enum', values: ['Available', 'Unavailable'], default: 'Available' },
    { name: 'is_featured', type: 'bool' }
  ],
  select: 'packages.*, (SELECT GROUP_CONCAT(service_id) FROM package_services WHERE package_id=packages.package_id) AS service_ids',
  transform: async (d) => {
    if (d.valid_from && d.valid_until && d.valid_until < d.valid_from) throw httpError(400, 'Valid until must be after valid from.');
    if (d.price !== undefined && d.discount !== undefined && d.discount > d.price) throw httpError(400, 'Discount cannot exceed price.');
    return d;
  },
  afterSave: async (id, req) => {
    if (req.body.service_ids === undefined) return;
    let ids = req.body.service_ids;
    if (typeof ids === 'string') { try { ids = JSON.parse(ids); } catch { ids = ids.split(',').filter(Boolean); } }
    ids = [...new Set((ids || []).map(Number).filter(Boolean))];
    await pool.query('DELETE FROM package_services WHERE package_id=?', [id]);
    for (const sid of ids) await pool.query('INSERT IGNORE INTO package_services (package_id,service_id) VALUES (?,?)', [id, sid]);
  }
});
const perm = requirePermission('packages');
const up = uploader('packages', { maxFiles: 1 }).single('image');

router.get('/', asyncH(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT p.*, (SELECT GROUP_CONCAT(s.service_name SEPARATOR ', ') FROM package_services ps JOIN services s ON s.service_id=ps.service_id WHERE ps.package_id=p.package_id) AS included_services
     FROM packages p WHERE p.status='Available' AND (p.valid_from IS NULL OR p.valid_from<=CURDATE()) AND (p.valid_until IS NULL OR p.valid_until>=CURDATE())
     ${req.query.featured ? 'AND p.is_featured=1' : ''} ORDER BY p.is_featured DESC, p.price`);
  res.json({ success: true, data: rows });
}));
router.get('/manage', perm, asyncH(crud.list));
router.post('/', perm, up, asyncH(crud.create));
router.get('/:id', perm, asyncH(crud.get));
router.put('/:id', perm, up, asyncH(crud.update));
router.delete('/:id', perm, asyncH(async (req, res) => {
  const [[{ c }]] = await pool.query('SELECT COUNT(*) c FROM booking_packages WHERE package_id=?', [req.params.id]);
  if (c > 0) throw httpError(409, 'This package is used in bookings. Set it to Unavailable instead.');
  return crud.remove(req, res);
}));
module.exports = router;
