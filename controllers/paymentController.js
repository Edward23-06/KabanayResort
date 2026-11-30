const { pool, withTransaction } = require('../config/database');
const path = require('path');
const { httpError, pageParams } = require('../utils/helpers');
const { logActivity } = require('../utils/activityLog');
const { notify } = require('../utils/notify');
const svc = require('../services/bookingService');
const mailer = require('../services/mailer');
const { UPLOAD_ROOT } = require('../middleware/uploadMiddleware');

exports.list = async (req, res) => {
  const { page, limit, offset } = pageParams(req.query);
  const where = []; const p = [];
  if (req.query.payment_status) { where.push('p.payment_status=?'); p.push(req.query.payment_status); }
  if (req.query.search) { where.push('(b.booking_reference LIKE ? OR c.full_name LIKE ? OR p.transaction_reference LIKE ?)'); p.push(...Array(3).fill(`%${req.query.search}%`)); }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const from = 'payments p JOIN bookings b ON b.booking_id=p.booking_id JOIN customers c ON c.customer_id=b.customer_id LEFT JOIN users u ON u.user_id=p.verified_by';
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) total FROM ${from} ${w}`, p);
  const [rows] = await pool.query(`SELECT p.*, (p.proof_of_payment IS NOT NULL) has_proof, b.booking_reference, b.total_amount, b.payment_status booking_payment_status, c.full_name, u.full_name verified_by_name FROM ${from} ${w} ORDER BY p.payment_id DESC LIMIT ? OFFSET ?`, [...p, limit, offset]);
  rows.forEach((r) => delete r.proof_of_payment);
  res.json({ success: true, data: rows, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
};

exports.proof = async (req, res) => {
  const [[p]] = await pool.query('SELECT proof_of_payment FROM payments WHERE payment_id=?', [req.params.id]);
  if (!p || !p.proof_of_payment) throw httpError(404, 'No proof uploaded.');
  const full = path.join(UPLOAD_ROOT, p.proof_of_payment.replace('/uploads/', ''));
  if (!full.startsWith(UPLOAD_ROOT)) throw httpError(400, 'Invalid file.');
  res.set('X-Content-Type-Options', 'nosniff');
  if (req.query.download) return res.download(full);
  res.sendFile(full);
};

async function transition(req, res, newStatus, allowedFrom) {
  const remarks = (req.body.remarks || '').toString().slice(0, 500);
  const [[p]] = await pool.query('SELECT * FROM payments WHERE payment_id=?', [req.params.id]);
  if (!p) throw httpError(404, 'Payment not found.');
  if (!allowedFrom.includes(p.payment_status)) throw httpError(400, `A ${p.payment_status} payment cannot be set to ${newStatus}.`);
  await withTransaction(async (conn) => {
    await conn.query('UPDATE payments SET payment_status=?, verified_by=?, verified_at=NOW(), remarks=? WHERE payment_id=?', [newStatus, req.session.user.id, remarks || null, p.payment_id]);
    await svc.recomputePaymentStatus(conn, p.booking_id);
    await notify('payment', `Payment ${newStatus.toLowerCase()}`, `Payment #${p.payment_id}`, '#payments', conn);
  });
  await logActivity(req, `Payment ${newStatus}`, 'Payments', `Payment #${p.payment_id} (booking #${p.booking_id})`);
  const b = await svc.getBookingFull('b.booking_id=?', [p.booking_id]);
  mailer.paymentStatus(b, { ...p, payment_status: newStatus, remarks });
  res.json({ success: true, message: `Payment ${newStatus.toLowerCase()}.` });
}
exports.approve = (req, res) => transition(req, res, 'Paid', ['Pending Verification', 'Rejected']);
exports.reject = (req, res) => transition(req, res, 'Rejected', ['Pending Verification']);
exports.refund = (req, res) => transition(req, res, 'Refunded', ['Paid']);

// Staff records a cash / over-the-counter payment (already verified in person)
exports.manual = async (req, res) => {
  const amount = Number(req.body.amount); const method = String(req.body.payment_method || 'Cash');
  if (!(amount > 0)) throw httpError(400, 'Enter a valid amount.');
  const [[b]] = await pool.query('SELECT booking_id, booking_status FROM bookings WHERE booking_id=?', [req.body.booking_id]);
  if (!b) throw httpError(404, 'Booking not found.');
  if (['Cancelled', 'Rejected'].includes(b.booking_status)) throw httpError(400, 'Booking is cancelled/rejected.');
  await withTransaction(async (conn) => {
    await conn.query(`INSERT INTO payments (booking_id,payment_method,amount,transaction_reference,payment_status,verified_by,verified_at,remarks) VALUES (?,?,?,?, 'Paid', ?, NOW(), ?)`,
      [b.booking_id, method, amount, req.body.transaction_reference || null, req.session.user.id, req.body.remarks || 'Recorded by staff']);
    await svc.recomputePaymentStatus(conn, b.booking_id);
  });
  await logActivity(req, 'Record Payment', 'Payments', `Booking #${b.booking_id}: ${method} ${amount}`);
  res.status(201).json({ success: true, message: 'Payment recorded.' });
};
