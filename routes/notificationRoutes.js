const router = require('express').Router();
const { pool } = require('../config/database');
const { asyncH } = require('../utils/helpers');
router.get('/', asyncH(async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM notifications ORDER BY notification_id DESC LIMIT 30');
  const [[{ unread }]] = await pool.query('SELECT COUNT(*) unread FROM notifications WHERE is_read=0');
  res.json({ success: true, data: rows, unread });
}));
router.post('/read-all', asyncH(async (req, res) => { await pool.query('UPDATE notifications SET is_read=1 WHERE is_read=0'); res.json({ success: true }); }));
router.post('/:id/read', asyncH(async (req, res) => { await pool.query('UPDATE notifications SET is_read=1 WHERE notification_id=?', [req.params.id]); res.json({ success: true }); }));
module.exports = router;
