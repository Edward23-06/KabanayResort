const router = require('express').Router();
const bcrypt = require('bcrypt');
const { pool, withTransaction } = require('../config/database');
const { asyncH, httpError, pageParams, isDate } = require('../utils/helpers');
const { requireRole } = require('../middleware/roleMiddleware');
const { logActivity } = require('../utils/activityLog');

const MODULES = ['bookings', 'rooms', 'customers', 'payments', 'services', 'packages', 'reviews', 'blog', 'gallery', 'faqs', 'testimonials', 'contact', 'reports'];
router.use(requireRole('Admin'));

function clean(b, isUpdate) {
  const out = {};
  const need = (k, label) => { if (!isUpdate && !String(b[k] || '').trim()) throw httpError(400, `${label} is required.`); };
  need('full_name', 'Full name'); need('username', 'Username'); need('email', 'Email');
  if (b.full_name !== undefined) out.full_name = String(b.full_name).trim().slice(0, 120);
  if (b.username !== undefined) { out.username = String(b.username).trim(); if (!/^[A-Za-z0-9_.-]{3,50}$/.test(out.username)) throw httpError(400, 'Username: 3-50 letters, numbers, . _ -'); }
  if (b.email !== undefined) { out.email = String(b.email).trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(out.email)) throw httpError(400, 'Invalid email.'); }
  if (b.contact_number !== undefined) out.contact_number = String(b.contact_number).trim().slice(0, 30) || null;
  if (b.status !== undefined) { if (!['active', 'inactive'].includes(b.status)) throw httpError(400, 'Invalid status.'); out.status = b.status; }
  if (b.role !== undefined && !['Admin', 'Staff'].includes(b.role)) throw httpError(400, 'Role must be Admin or Staff.');
  return out;
}
const perms = (arr) => JSON.stringify((Array.isArray(arr) ? arr : []).filter((m) => MODULES.includes(m)));

router.get('/modules', (req, res) => res.json({ success: true, data: MODULES }));
router.get('/', asyncH(async (req, res) => {
  const { page, limit, offset } = pageParams(req.query);
  const p = []; let w = '';
  if (req.query.search) { w = 'WHERE (u.full_name LIKE ? OR u.username LIKE ? OR u.email LIKE ?)'; p.push(...Array(3).fill(`%${req.query.search}%`)); }
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) total FROM users u ${w}`, p);
  const [rows] = await pool.query(`SELECT u.user_id,u.full_name,u.username,u.email,u.contact_number,u.status,u.created_at,r.role_name role,s.position,s.department,s.hire_date,s.permissions FROM users u JOIN roles r ON r.role_id=u.role_id LEFT JOIN staff s ON s.user_id=u.user_id ${w} ORDER BY u.user_id DESC LIMIT ? OFFSET ?`, [...p, limit, offset]);
  res.json({ success: true, data: rows, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
}));
router.post('/', asyncH(async (req, res) => {
  const b = req.body; const d = clean(b, false);
  if (!b.password || String(b.password).length < 10) throw httpError(400, 'Password must be at least 10 characters.');
  const role = b.role || 'Staff';
  if (b.hire_date && !isDate(b.hire_date)) throw httpError(400, 'Invalid hire date.');
  const id = await withTransaction(async (conn) => {
    const [[r]] = await conn.query('SELECT role_id FROM roles WHERE role_name=?', [role]);
    const [u] = await conn.query('INSERT INTO users (role_id,full_name,username,email,password,contact_number,status) VALUES (?,?,?,?,?,?,?)',
      [r.role_id, d.full_name, d.username, d.email, await bcrypt.hash(String(b.password), 12), d.contact_number || null, d.status || 'active']);
    if (role === 'Staff') await conn.query('INSERT INTO staff (user_id,position,department,hire_date,status,permissions) VALUES (?,?,?,?,?,?)', [u.insertId, b.position || null, b.department || null, b.hire_date || null, d.status || 'active', perms(b.permissions)]);
    return u.insertId;
  });
  await logActivity(req, 'Create', 'Staff', `Created ${role} account ${d.username}`);
  res.status(201).json({ success: true, id, message: 'Account created.' });
}));
router.put('/:id', asyncH(async (req, res) => {
  const b = req.body; const d = clean(b, true);
  const id = Number(req.params.id);
  const [[u]] = await pool.query('SELECT u.user_id, r.role_name FROM users u JOIN roles r ON r.role_id=u.role_id WHERE u.user_id=?', [id]);
  if (!u) throw httpError(404, 'Account not found.');
  if (id === req.session.user.id && d.status === 'inactive') throw httpError(400, 'You cannot deactivate your own account.');
  if (b.role && b.role !== u.role_name && id === req.session.user.id) throw httpError(400, 'You cannot change your own role.');
  await withTransaction(async (conn) => {
    const cols = Object.keys(d);
    if (cols.length) await conn.query(`UPDATE users SET ${cols.map((c) => c + '=?').join(',')} WHERE user_id=?`, [...cols.map((c) => d[c]), id]);
    if (b.role && b.role !== u.role_name) { const [[r]] = await conn.query('SELECT role_id FROM roles WHERE role_name=?', [b.role]); await conn.query('UPDATE users SET role_id=? WHERE user_id=?', [r.role_id, id]); }
    const newRole = b.role || u.role_name;
    const [[s]] = await conn.query('SELECT staff_id FROM staff WHERE user_id=?', [id]);
    if (newRole === 'Staff') {
      if (s) await conn.query('UPDATE staff SET position=COALESCE(?,position), department=COALESCE(?,department), hire_date=COALESCE(?,hire_date), status=COALESCE(?,status), permissions=COALESCE(?,permissions) WHERE user_id=?',
        [b.position ?? null, b.department ?? null, b.hire_date || null, d.status ?? null, b.permissions !== undefined ? perms(b.permissions) : null, id]);
      else await conn.query('INSERT INTO staff (user_id,position,department,hire_date,status,permissions) VALUES (?,?,?,?,?,?)', [id, b.position || null, b.department || null, b.hire_date || null, d.status || 'active', perms(b.permissions)]);
    }
  });
  await logActivity(req, 'Update', 'Staff', `Updated account #${id}`);
  res.json({ success: true, message: 'Account updated.' });
}));
router.post('/:id/reset-password', asyncH(async (req, res) => {
  if (!req.body.password || String(req.body.password).length < 10) throw httpError(400, 'Password must be at least 10 characters.');
  const [r] = await pool.query('UPDATE users SET password=? WHERE user_id=?', [await bcrypt.hash(String(req.body.password), 12), req.params.id]);
  if (!r.affectedRows) throw httpError(404, 'Account not found.');
  await logActivity(req, 'Reset Password', 'Staff', `Account #${req.params.id}`);
  res.json({ success: true, message: 'Password reset.' });
}));
router.delete('/:id', asyncH(async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.session.user.id) throw httpError(400, 'You cannot delete your own account.');
  const [[u]] = await pool.query('SELECT u.user_id, r.role_name FROM users u JOIN roles r ON r.role_id=u.role_id WHERE u.user_id=?', [id]);
  if (!u) throw httpError(404, 'Account not found.');
  if (u.role_name === 'Admin') { const [[{ c }]] = await pool.query("SELECT COUNT(*) c FROM users u JOIN roles r ON r.role_id=u.role_id WHERE r.role_name='Admin' AND u.status='active'"); if (c <= 1) throw httpError(400, 'Cannot delete the last active admin.'); }
  await pool.query('DELETE FROM users WHERE user_id=?', [id]);
  await logActivity(req, 'Delete', 'Staff', `Deleted account #${id}`);
  res.json({ success: true, message: 'Account deleted.' });
}));
module.exports = router;
