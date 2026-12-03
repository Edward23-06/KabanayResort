const bcrypt = require('bcrypt');
const { validationResult } = require('express-validator');
const { pool } = require('../config/database');
const { logActivity } = require('../utils/activityLog');
const { issueToken } = require('../middleware/csrf');

const DUMMY_HASH = bcrypt.hashSync('kabanay-not-a-real-password', 12);

exports.login = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, message: errors.array()[0].msg });
    const { identifier, password } = req.body;
    const [rows] = await pool.query(
      `SELECT u.user_id, u.full_name, u.username, u.email, u.password, u.status, r.role_name, s.permissions, s.status AS staff_status
       FROM users u JOIN roles r ON r.role_id = u.role_id
       LEFT JOIN staff s ON s.user_id = u.user_id
       WHERE u.username = ? OR u.email = ? LIMIT 1`,
      [identifier, identifier.toLowerCase()]
    );
    const u = rows[0];
    // Always run a bcrypt compare so response time does not reveal whether the account exists.
    const ok = await bcrypt.compare(password, u ? u.password : DUMMY_HASH) && !!u;
    if (!ok) return res.status(401).json({ success: false, message: 'Invalid username/email or password.' });
    if (u.status !== 'active' || (u.role_name === 'Staff' && u.staff_status === 'inactive'))
      return res.status(403).json({ success: false, message: 'This account is deactivated.' });

    req.session.regenerate(async (err) => {
      if (err) return next(err);
      let permissions = [];
      if (u.permissions) permissions = typeof u.permissions === 'string' ? JSON.parse(u.permissions) : u.permissions;
      req.session.user = { id: u.user_id, name: u.full_name, username: u.username, email: u.email, role: u.role_name, permissions };
      await logActivity(req, 'Login', 'Auth', `${u.username} logged in`);
      res.json({
        success: true,
        csrfToken: issueToken(req),
        redirect: u.role_name === 'Admin' ? '/admin/dashboard' : '/staff/dashboard'
      });
    });
  } catch (e) { next(e); }
};

exports.logout = async (req, res, next) => {
  try {
    await logActivity(req, 'Logout', 'Auth', `${req.session.user.username} logged out`);
    req.session.destroy((err) => {
      if (err) return next(err);
      res.clearCookie('kabanay.sid');
      res.json({ success: true });
    });
  } catch (e) { next(e); }
};

exports.me = (req, res) => res.json({ success: true, user: req.session.user, csrfToken: issueToken(req) });

exports.changePassword = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, message: errors.array()[0].msg });
    const { currentPassword, newPassword } = req.body;
    const [[u]] = await pool.query('SELECT password FROM users WHERE user_id = ?', [req.session.user.id]);
    if (!(await bcrypt.compare(currentPassword, u.password)))
      return res.status(400).json({ success: false, message: 'Current password is incorrect.' });
    await pool.query('UPDATE users SET password = ? WHERE user_id = ?', [await bcrypt.hash(newPassword, 12), req.session.user.id]);
    await logActivity(req, 'Password Change', 'Auth', 'Password changed');
    res.json({ success: true, message: 'Password updated.' });
  } catch (e) { next(e); }
};
