const { validationResult } = require('express-validator');
const { pool, withTransaction } = require('../config/database');
const { httpError, pageParams, isDate } = require('../utils/helpers');
const { logActivity } = require('../utils/activityLog');
const { notify } = require('../utils/notify');
const svc = require('../services/bookingService');
const mailer = require('../services/mailer');
const { bookingPdf } = require('../services/pdfService');
const { publicPath, removeFile } = require('../middleware/uploadMiddleware');

const check = (req) => { const e = validationResult(req); if (!e.isEmpty()) throw httpError(400, e.array()[0].msg); };
const quoteOut = (q) => ({
  room: { room_id: q.room.room_id, room_name: q.room.room_name, price_per_night: q.room.price_per_night, total_units: q.room.quantity },
  quantity: q.quantity, available_units: q.available_units, nights: q.nights, guests: q.guests, services: q.services, package: q.package,
  room_total: q.room_total, package_total: q.package_total, services_total: q.services_total, discount: q.discount, total_amount: q.total_amount
});

// ---------- Public ----------
exports.quote = async (req, res) => {
  check(req);
  const conn = await pool.getConnection();
  try { const q = await svc.buildQuote(conn, req.body); res.json({ success: true, available: true, quote: quoteOut(q) }); }
  finally { conn.release(); }
};

exports.create = async (req, res) => {
  check(req);
  const { bookingId, reference } = await svc.createBooking(req.body);
  const b = await svc.getBookingFull('b.booking_id=?', [bookingId]);
  mailer.bookingCreated(b); // fire-and-forget
  res.status(201).json({ success: true, reference, message: 'Booking submitted successfully.' });
};

async function findForGuest(reference, email) {
  const b = await svc.getBookingFull('b.booking_reference=? AND c.email=?', [String(reference || '').trim().toUpperCase(), String(email || '').trim().toLowerCase()]);
  if (!b) throw httpError(404, 'No booking found for that reference and email.');
  return b;
}
const guestView = (b) => { const { customer_id, room_id, staff_notes, ...rest } = b; return rest; };

exports.lookup = async (req, res) => { check(req); res.json({ success: true, booking: guestView(await findForGuest(req.body.reference, req.body.email)) }); };
exports.lookupPdf = async (req, res) => { check(req); const b = await findForGuest(req.body.reference, req.body.email); bookingPdf(b, res, `${b.booking_reference}.pdf`); };

exports.submitPayment = async (req, res) => {
  try {
    check(req);
    const b = await findForGuest(req.body.reference, req.body.email);
    if (['Cancelled', 'Rejected'].includes(b.booking_status)) throw httpError(400, 'Payments cannot be submitted for a cancelled or rejected booking.');
    const amount = Number(req.body.amount);
    if (!(amount > 0) || amount > 99999999) throw httpError(400, 'Enter a valid amount.');
    if (!req.file && !req.body.transaction_reference) throw httpError(400, 'Provide a reference number or upload proof of payment.');
    await withTransaction(async (conn) => {
      await conn.query(`INSERT INTO payments (booking_id,payment_method,amount,transaction_reference,proof_of_payment,payment_status) VALUES (?,?,?,?,?,'Pending Verification')`,
        [b.booking_id, req.body.payment_method, amount, req.body.transaction_reference || null, req.file ? publicPath('payments', req.file) : null]);
      await svc.recomputePaymentStatus(conn, b.booking_id);
      await notify('payment', 'New payment proof', `${b.booking_reference}: ${req.body.payment_method} ₱${amount}`, `#payments`, conn);
    });
    res.status(201).json({ success: true, message: 'Payment submitted for verification.' });
  } catch (e) { if (req.file) removeFile(publicPath('payments', req.file)); throw e; }
};

// ---------- Admin / Staff ----------
const SORTS = { created_at: 'b.created_at', check_in_date: 'b.check_in_date', total_amount: 'b.total_amount', booking_reference: 'b.booking_reference' };
exports.manageList = async (req, res) => {
  const { page, limit, offset } = pageParams(req.query);
  const where = []; const p = [];
  const q = req.query;
  if (q.search) { where.push('(b.booking_reference LIKE ? OR c.full_name LIKE ? OR c.email LIKE ?)'); p.push(`%${q.search}%`, `%${q.search}%`, `%${q.search}%`); }
  if (q.booking_status) { where.push('b.booking_status=?'); p.push(q.booking_status); }
  if (q.payment_status) { where.push('b.payment_status=?'); p.push(q.payment_status); }
  if (q.room_id) { where.push('b.room_id=?'); p.push(q.room_id); }
  if (isDate(q.from)) { where.push('b.check_in_date >= ?'); p.push(q.from); }
  if (isDate(q.to)) { where.push('b.check_in_date <= ?'); p.push(q.to); }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const order = `${SORTS[q.sort] || 'b.created_at'} ${q.dir === 'asc' ? 'ASC' : 'DESC'}`;
  const from = 'bookings b JOIN customers c ON c.customer_id=b.customer_id JOIN rooms r ON r.room_id=b.room_id';
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) total FROM ${from} ${w}`, p);
  const [rows] = await pool.query(`SELECT b.booking_id,b.booking_reference,b.check_in_date,b.check_out_date,b.quantity,b.number_of_guests,b.total_amount,b.booking_status,b.payment_status,b.created_at,c.full_name,c.email,r.room_name FROM ${from} ${w} ORDER BY ${order} LIMIT ? OFFSET ?`, [...p, limit, offset]);
  res.json({ success: true, data: rows, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
};

exports.manageGet = async (req, res) => {
  const b = await svc.getBookingFull('b.booking_id=?', [req.params.id]);
  if (!b) throw httpError(404, 'Booking not found.');
  res.json({ success: true, data: b });
};
exports.managePdf = async (req, res) => {
  const b = await svc.getBookingFull('b.booking_id=?', [req.params.id]);
  if (!b) throw httpError(404, 'Booking not found.');
  bookingPdf(b, res, `${b.booking_reference}.pdf`);
};

const TRANSITIONS = {
  Pending: ['Confirmed', 'Rejected', 'Cancelled'],
  Confirmed: ['Checked-in', 'Cancelled'],
  'Checked-in': ['Checked-out'],
  Rejected: [], Cancelled: [], 'Checked-out': []
};
exports.setStatus = async (req, res) => {
  const { status } = req.body;
  const b0 = await svc.getBookingFull('b.booking_id=?', [req.params.id]);
  if (!b0) throw httpError(404, 'Booking not found.');
  if (!(TRANSITIONS[b0.booking_status] || []).includes(status))
    throw httpError(400, `Cannot change a ${b0.booking_status} booking to ${status}.`);
  await withTransaction(async (conn) => {
    if (status === 'Confirmed') {
      await conn.query('SELECT room_id FROM rooms WHERE room_id=? FOR UPDATE', [b0.room_id]);
      const [[room]] = await conn.query('SELECT room_id, quantity FROM rooms WHERE room_id=?', [b0.room_id]);
      if (await svc.unitsAvailable(conn, room, b0.check_in_date, b0.check_out_date, b0.booking_id) < b0.quantity)
        throw httpError(409, 'Not enough units left: other active bookings overlap these dates.');
    }
    await conn.query('UPDATE bookings SET booking_status=? WHERE booking_id=?', [status, b0.booking_id]);
    const types = { Confirmed: 'confirmed', Rejected: 'rejected', Cancelled: 'cancelled' };
    if (types[status]) await notify('booking', `Booking ${types[status]}`, b0.booking_reference, `#bookings/${b0.booking_id}`, conn);
  });
  await logActivity(req, `Booking ${status}`, 'Bookings', `${b0.booking_reference} → ${status}`);
  mailer.bookingStatus({ ...b0, booking_status: status });
  res.json({ success: true, message: `Booking ${status.toLowerCase()}.` });
};

exports.update = async (req, res) => {
  const b0 = await svc.getBookingFull('b.booking_id=?', [req.params.id]);
  if (!b0) throw httpError(404, 'Booking not found.');
  if (['Rejected', 'Cancelled', 'Checked-out'].includes(b0.booking_status)) throw httpError(400, 'This booking can no longer be edited.');
  const ci = req.body.check_in_date || b0.check_in_date; const co = req.body.check_out_date || b0.check_out_date;
  const quantity = parseInt(req.body.quantity ?? b0.quantity, 10);
  const adults = parseInt(req.body.number_of_adults ?? b0.number_of_adults, 10); const children = parseInt(req.body.number_of_children ?? b0.number_of_children, 10);
  await withTransaction(async (conn) => {
    await conn.query('SELECT room_id FROM rooms WHERE room_id=? FOR UPDATE', [b0.room_id]);
    if (!isDate(ci) || !isDate(co) || co <= ci) throw httpError(400, 'Invalid dates.');
    const [[room]] = await conn.query('SELECT room_id, capacity, quantity FROM rooms WHERE room_id=?', [b0.room_id]);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > room.quantity) throw httpError(400, `Quantity must be between 1 and ${room.quantity}.`);
    if (!(adults >= 1) || !(children >= 0) || adults + children > room.capacity * quantity) throw httpError(400, `Guests must be between 1 and ${room.capacity * quantity}.`);
    const free = await svc.unitsAvailable(conn, room, ci, co, b0.booking_id);
    if (free < quantity) throw httpError(409, free ? `Only ${free} unit(s) are available for those dates.` : 'Room is fully booked for those dates.');
    await conn.query('UPDATE bookings SET quantity=?, check_in_date=?, check_out_date=?, number_of_adults=?, number_of_children=?, number_of_guests=?, special_requests=?, staff_notes=? WHERE booking_id=?',
      [quantity, ci, co, adults, children, adults + children, req.body.special_requests ?? b0.special_requests, req.body.staff_notes ?? b0.staff_notes, b0.booking_id]);
    await svc.recomputeTotals(conn, b0.booking_id, b0.quantity);
  });
  await logActivity(req, 'Update', 'Bookings', `Updated ${b0.booking_reference}`);
  res.json({ success: true, message: 'Booking updated.' });
};

exports.addService = async (req, res) => {
  const sid = parseInt(req.body.service_id, 10); const qty = parseInt(req.body.quantity || 1, 10);
  if (!sid || !(qty >= 1 && qty <= 20)) throw httpError(400, 'Choose a service and a quantity from 1 to 20.');
  const [[s]] = await pool.query("SELECT * FROM services WHERE service_id=? AND status='Available'", [sid]);
  if (!s) throw httpError(400, 'Service is not available.');
  const [[b]] = await pool.query('SELECT booking_reference, booking_status FROM bookings WHERE booking_id=?', [req.params.id]);
  if (!b) throw httpError(404, 'Booking not found.');
  if (['Rejected', 'Cancelled', 'Checked-out'].includes(b.booking_status)) throw httpError(400, 'This booking can no longer be edited.');
  await withTransaction(async (conn) => {
    await conn.query('INSERT INTO booking_services (booking_id,service_id,quantity,unit_price,subtotal) VALUES (?,?,?,?,?)', [req.params.id, sid, qty, s.price, s.price * qty]);
    await svc.recomputeTotals(conn, req.params.id);
  });
  await logActivity(req, 'Add Service', 'Bookings', `${b.booking_reference}: ${s.service_name} x${qty}`);
  res.json({ success: true, message: 'Service added.' });
};
exports.removeService = async (req, res) => {
  await withTransaction(async (conn) => {
    const [r] = await conn.query('DELETE FROM booking_services WHERE booking_service_id=? AND booking_id=?', [req.params.bsId, req.params.id]);
    if (!r.affectedRows) throw httpError(404, 'Service line not found.');
    await svc.recomputeTotals(conn, req.params.id);
  });
  await logActivity(req, 'Remove Service', 'Bookings', `Booking #${req.params.id}`);
  res.json({ success: true, message: 'Service removed.' });
};
