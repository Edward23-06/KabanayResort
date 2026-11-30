const router = require('express').Router();
const { pool } = require('../config/database');
const { asyncH, pageParams, isDate } = require('../utils/helpers');
const { requireRole } = require('../middleware/roleMiddleware');
router.get('/', requireRole('Admin'), asyncH(async (req, res) => {
  const { page, limit, offset } = pageParams(req.query, 15);
  const w = []; const p = [];
  if (req.query.search) { w.push('(l.action LIKE ? OR l.description LIKE ? OR u.username LIKE ?)'); p.push(...Array(3).fill(`%${req.query.search}%`)); }
  if (req.query.module) { w.push('l.module=?'); p.push(req.query.module); }
  if (isDate(req.query.from)) { w.push('l.created_at >= ?'); p.push(req.query.from); }
  if (isDate(req.query.to)) { w.push('l.created_at < DATE_ADD(?, INTERVAL 1 DAY)'); p.push(req.query.to); }
  const ws = w.length ? 'WHERE ' + w.join(' AND ') : '';
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) total FROM activity_logs l LEFT JOIN users u ON u.user_id=l.user_id ${ws}`, p);
  const [rows] = await pool.query(`SELECT l.*, u.username, u.full_name FROM activity_logs l LEFT JOIN users u ON u.user_id=l.user_id ${ws} ORDER BY l.log_id DESC LIMIT ? OFFSET ?`, [...p, limit, offset]);
  res.json({ success: true, data: rows, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
}));
module.exports = router;
