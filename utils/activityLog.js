const { pool } = require('../config/database');
async function logActivity(req, action, module, description) {
  try {
    const userId = req.session && req.session.user ? req.session.user.id : null;
    await pool.query(
      'INSERT INTO activity_logs (user_id, action, module, description, ip_address) VALUES (?,?,?,?,?)',
      [userId, action, module, (description || '').slice(0, 500), req.ip]
    );
  } catch (e) { console.error('Activity log failed:', e.message); }
}
module.exports = { logActivity };
