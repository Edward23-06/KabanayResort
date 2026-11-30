const router = require('express').Router();
const { pool } = require('../config/database');
const { asyncH } = require('../utils/helpers');
const { requireRole } = require('../middleware/roleMiddleware');
const { logActivity } = require('../utils/activityLog');
const KEYS = ['resort_name', 'tagline', 'address', 'phone', 'email', 'facebook', 'instagram', 'maps_embed_url', 'payment_instructions', 'about_text', 'about_history', 'mission', 'vision'];
router.get('/', asyncH(async (req, res) => {
  const [rows] = await pool.query('SELECT setting_key k, setting_value v FROM settings');
  res.json({ success: true, data: Object.fromEntries(rows.map((r) => [r.k, r.v])) });
}));
router.get('/stats', asyncH(async (req, res) => {
  const [[r]] = await pool.query("SELECT COUNT(*) c FROM rooms WHERE status='Available'");
  const [[g]] = await pool.query("SELECT COUNT(DISTINCT customer_id) c FROM bookings WHERE booking_status IN ('Confirmed','Checked-in','Checked-out')");
  const [[t]] = await pool.query("SELECT COUNT(*) c FROM staff WHERE status='active'");
  const [[v]] = await pool.query("SELECT (SELECT COUNT(*) FROM reviews WHERE status='Approved') + (SELECT COUNT(*) FROM testimonials WHERE status='Approved') c");
  res.json({ success: true, data: { rooms: r.c, guests: g.c, team: t.c, reviews: v.c } });
}));
router.put('/', requireRole('Admin'), asyncH(async (req, res) => {
  for (const k of KEYS) if (req.body[k] !== undefined) {
    let v = String(req.body[k]).slice(0, 4000);
    if (k === 'maps_embed_url' && v && !/^https:\/\/www\.google\.com\/maps\/embed/.test(v)) continue; // only Google Maps embeds
    await pool.query('INSERT INTO settings (setting_key,setting_value) VALUES (?,?) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value)', [k, v]);
  }
  await logActivity(req, 'Update', 'Settings', 'Settings updated');
  res.json({ success: true, message: 'Settings saved.' });
}));
module.exports = router;
