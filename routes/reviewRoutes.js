const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { body, validationResult } = require('express-validator');
const { pool } = require('../config/database');
const { asyncH, httpError, pageParams } = require('../utils/helpers');
const { requirePermission } = require('../middleware/roleMiddleware');
const { logActivity } = require('../utils/activityLog');
const { notify } = require('../utils/notify');
const limiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many submissions. Please try again later.' } });
const perm = requirePermission('reviews');

router.post('/', limiter, [
  body('guest_name').trim().isLength({ min: 2, max: 120 }).withMessage('Your name is required.'),
  body('reference').trim().notEmpty().withMessage('Booking reference is required.'),
  body('email').trim().isEmail().withMessage('A valid email is required.'),
  body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be 1 to 5.'),
  body('review_message').trim().isLength({ min: 5, max: 1500 }).withMessage('Review must be 5-1500 characters.')
], asyncH(async (req, res) => {
  const e = validationResult(req); if (!e.isEmpty()) throw httpError(400, e.array()[0].msg);
  const [[b]] = await pool.query(`SELECT b.booking_id,b.customer_id,b.booking_status FROM bookings b JOIN customers c ON c.customer_id=b.customer_id WHERE b.booking_reference=? AND c.email=?`, [req.body.reference.trim().toUpperCase(), req.body.email.trim().toLowerCase()]);
  if (!b) throw httpError(404, 'No booking found for that reference and email.');
  if (!['Checked-in', 'Checked-out'].includes(b.booking_status)) throw httpError(400, 'Reviews can be submitted once your stay has started.');
  const [[ex]] = await pool.query('SELECT review_id FROM reviews WHERE booking_id=?', [b.booking_id]);
  if (ex) throw httpError(409, 'A review has already been submitted for this booking.');
  await pool.query('INSERT INTO reviews (customer_id,booking_id,rating,review_message) VALUES (?,?,?,?)', [b.customer_id, b.booking_id, req.body.rating, req.body.review_message]);
  await notify('review', 'New review submitted', `Rating ${req.body.rating}/5 from ${req.body.guest_name}`, '#reviews');
  res.status(201).json({ success: true, message: 'Thank you! Your review will be published after approval.' });
}));

router.get('/manage', perm, asyncH(async (req, res) => {
  const { page, limit, offset } = pageParams(req.query);
  const p = []; let w = '';
  if (req.query.status) { w = 'WHERE r.status=?'; p.push(req.query.status); }
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) total FROM reviews r ${w}`, p);
  const [rows] = await pool.query(`SELECT r.*, c.full_name, c.email, b.booking_reference FROM reviews r JOIN customers c ON c.customer_id=r.customer_id JOIN bookings b ON b.booking_id=r.booking_id ${w} ORDER BY r.review_id DESC LIMIT ? OFFSET ?`, [...p, limit, offset]);
  res.json({ success: true, data: rows, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
}));
router.put('/:id', perm, asyncH(async (req, res) => {
  if (!['Pending', 'Approved', 'Rejected'].includes(req.body.status)) throw httpError(400, 'Invalid status.');
  const [r] = await pool.query('UPDATE reviews SET status=? WHERE review_id=?', [req.body.status, req.params.id]);
  if (!r.affectedRows) throw httpError(404, 'Review not found.');
  await logActivity(req, 'Review ' + req.body.status, 'Reviews', `Review #${req.params.id}`);
  res.json({ success: true, message: 'Review updated.' });
}));
router.delete('/:id', perm, asyncH(async (req, res) => {
  await pool.query('DELETE FROM reviews WHERE review_id=?', [req.params.id]);
  await logActivity(req, 'Delete', 'Reviews', `Review #${req.params.id}`);
  res.json({ success: true, message: 'Review deleted.' });
}));
module.exports = router;
