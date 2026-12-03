const router = require('express').Router();
const { pool } = require('../config/database');
const { makeCrud } = require('../utils/crud');
const { asyncH, httpError, isDate, todayStr } = require('../utils/helpers');
const { requirePermission } = require('../middleware/roleMiddleware');
const { uploader, publicPath, removeFile } = require('../middleware/uploadMiddleware');
const { logActivity } = require('../utils/activityLog');
const { withAvailability } = require('../services/bookingService');

const crud = makeCrud({
  table: 'rooms', pk: 'room_id', module: 'Rooms', label: 'Room', searchCols: ['room_name', 'room_type'], filters: ['status', 'room_type'],
  fields: [
    { name: 'room_name', label: 'Room name', type: 'str', required: true, max: 120 },
    { name: 'room_type', label: 'Room type', type: 'str', required: true, max: 60 },
    { name: 'description', type: 'text' },
    { name: 'capacity', label: 'Guests per unit', type: 'int', min: 1, max: 50, required: true },
    { name: 'quantity', label: 'Quantity (units)', type: 'int', min: 1, max: 500, default: 1 },
    { name: 'bed_configuration', label: 'Bed configuration', type: 'str', max: 100 },
    { name: 'price_per_night', label: 'Price per night', type: 'dec', required: true },
    { name: 'amenities', type: 'text' },
    { name: 'status', type: 'enum', values: ['Available', 'Maintenance', 'Inactive'], default: 'Available' },
    { name: 'is_featured', type: 'bool' }
  ],
  select: 'rooms.*, (SELECT image_path FROM room_images WHERE room_id=rooms.room_id ORDER BY is_primary DESC, image_id LIMIT 1) AS primary_image',
  beforeDelete: async (id) => {
    const [imgs] = await pool.query('SELECT image_path FROM room_images WHERE room_id=?', [id]);
    imgs.forEach((i) => removeFile(i.image_path));
  }
});

async function withImages(rooms) {
  if (!rooms.length) return rooms;
  const [imgs] = await pool.query('SELECT * FROM room_images WHERE room_id IN (?) ORDER BY is_primary DESC, image_id', [rooms.map((r) => r.room_id)]);
  rooms.forEach((r) => { r.images = imgs.filter((i) => i.room_id === r.room_id); r.primary_image = r.images[0] ? r.images[0].image_path : null; });
  return rooms;
}

// Public: list (optionally with availability for dates/guests)
router.get('/', asyncH(async (req, res) => {
  const where = ["status='Available'"]; const p = [];
  if (req.query.featured) where.push('is_featured=1');
  if (req.query.type) { where.push('room_type=?'); p.push(req.query.type); }
  const wanted = Math.max(1, parseInt(req.query.quantity, 10) || 1); // units requested
  const guests = parseInt(req.query.guests, 10);
  if (guests > 0) { where.push('capacity*?>=? AND quantity>=?'); p.push(wanted, guests, wanted); }
  else if (wanted > 1) { where.push('quantity>=?'); p.push(wanted); }
  const ci = req.query.check_in, co = req.query.check_out;
  const hasDates = isDate(ci) && isDate(co);
  if (hasDates && (ci < todayStr() || co <= ci)) throw httpError(400, 'Please choose valid dates.');
  let [rooms] = await pool.query(`SELECT * FROM rooms WHERE ${where.join(' AND ')} ORDER BY is_featured DESC, price_per_night`, p);
  if (hasDates) rooms = (await withAvailability(pool, rooms, ci, co)).filter((r) => r.available_units >= wanted);
  res.json({ success: true, data: await withImages(rooms) });
}));

// Admin (declared before /:id)
const perm = requirePermission('rooms');
router.get('/manage', perm, asyncH(crud.list));
router.post('/', perm, asyncH(crud.create));

router.get('/:id', asyncH(async (req, res) => {
  const [rooms] = await pool.query("SELECT * FROM rooms WHERE room_id=? AND status='Available'", [req.params.id]);
  if (!rooms.length) throw httpError(404, 'Room not found.');
  res.json({ success: true, data: (await withImages(rooms))[0] });
}));
router.get('/manage/:id', perm, asyncH(async (req, res) => {
  const [rooms] = await pool.query('SELECT * FROM rooms WHERE room_id=?', [req.params.id]);
  if (!rooms.length) throw httpError(404, 'Room not found.');
  res.json({ success: true, data: (await withImages(rooms))[0] });
}));
router.put('/:id', perm, asyncH(crud.update));
router.delete('/:id', perm, asyncH(async (req, res) => {
  const [[{ c }]] = await pool.query('SELECT COUNT(*) c FROM bookings WHERE room_id=?', [req.params.id]);
  if (c > 0) throw httpError(409, 'This room has booking history and cannot be deleted. Set its status to Inactive instead.');
  return crud.remove(req, res);
}));

const up = uploader('rooms', { maxFiles: 10 });
router.post('/:id/images', perm, up.array('images', 10), asyncH(async (req, res) => {
  const [[room]] = await pool.query('SELECT room_id FROM rooms WHERE room_id=?', [req.params.id]);
  if (!room) { (req.files || []).forEach((f) => removeFile(publicPath('rooms', f))); throw httpError(404, 'Room not found.'); }
  if (!req.files || !req.files.length) throw httpError(400, 'Choose at least one image.');
  const [[{ c }]] = await pool.query('SELECT COUNT(*) c FROM room_images WHERE room_id=?', [req.params.id]);
  let first = c === 0;
  for (const f of req.files) { await pool.query('INSERT INTO room_images (room_id,image_path,is_primary) VALUES (?,?,?)', [req.params.id, publicPath('rooms', f), first ? 1 : 0]); first = false; }
  await logActivity(req, 'Upload', 'Rooms', `${req.files.length} image(s) for room #${req.params.id}`);
  res.status(201).json({ success: true, message: 'Images uploaded.' });
}));
router.post('/images/:imageId/primary', perm, asyncH(async (req, res) => {
  const [[img]] = await pool.query('SELECT * FROM room_images WHERE image_id=?', [req.params.imageId]);
  if (!img) throw httpError(404, 'Image not found.');
  await pool.query('UPDATE room_images SET is_primary=(image_id=?) WHERE room_id=?', [img.image_id, img.room_id]);
  res.json({ success: true, message: 'Primary image updated.' });
}));
router.delete('/images/:imageId', perm, asyncH(async (req, res) => {
  const [[img]] = await pool.query('SELECT * FROM room_images WHERE image_id=?', [req.params.imageId]);
  if (!img) throw httpError(404, 'Image not found.');
  await pool.query('DELETE FROM room_images WHERE image_id=?', [img.image_id]);
  removeFile(img.image_path);
  if (img.is_primary) await pool.query('UPDATE room_images SET is_primary=1 WHERE room_id=? ORDER BY image_id LIMIT 1', [img.room_id]);
  await logActivity(req, 'Delete Image', 'Rooms', `Room #${img.room_id}`);
  res.json({ success: true, message: 'Image deleted.' });
}));
module.exports = router;
