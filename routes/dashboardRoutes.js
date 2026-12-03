const router = require('express').Router();
const { pool } = require('../config/database');
const { asyncH } = require('../utils/helpers');
const { requireRole } = require('../middleware/roleMiddleware');
const n = (v) => Number(v || 0);

router.get('/admin', requireRole('Admin'), asyncH(async (req, res) => {
  const [[b]] = await pool.query("SELECT COUNT(*) total, SUM(booking_status='Pending') pending, SUM(booking_status='Confirmed') confirmed, SUM(booking_status='Cancelled') cancelled FROM bookings");
  const [[r]] = await pool.query("SELECT COUNT(*) total, SUM(status='Available') available, SUM(status='Maintenance') maintenance FROM rooms");
  const [[cu]] = await pool.query('SELECT COUNT(*) c FROM customers');
  const [[rev]] = await pool.query("SELECT COALESCE(SUM(amount),0) t FROM payments WHERE payment_status='Paid'");
  const [[pp]] = await pool.query("SELECT COUNT(*) c FROM payments WHERE payment_status='Pending Verification'");
  const [monthly] = await pool.query(`SELECT DATE_FORMAT(m.d,'%Y-%m') month,
      (SELECT COUNT(*) FROM bookings WHERE DATE_FORMAT(created_at,'%Y-%m')=DATE_FORMAT(m.d,'%Y-%m')) bookings,
      (SELECT COALESCE(SUM(amount),0) FROM payments WHERE payment_status='Paid' AND DATE_FORMAT(COALESCE(verified_at,payment_date),'%Y-%m')=DATE_FORMAT(m.d,'%Y-%m')) revenue
    FROM (SELECT DATE_SUB(DATE_FORMAT(CURDATE(),'%Y-%m-01'), INTERVAL seq MONTH) d FROM (SELECT 0 seq UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5 UNION SELECT 6 UNION SELECT 7 UNION SELECT 8 UNION SELECT 9 UNION SELECT 10 UNION SELECT 11) s) m ORDER BY m.d`);
  const [statusDist] = await pool.query('SELECT booking_status label, COUNT(*) value FROM bookings GROUP BY booking_status');
  const [payDist] = await pool.query('SELECT payment_status label, COUNT(*) value FROM bookings GROUP BY payment_status');
  const [popRooms] = await pool.query("SELECT r.room_name label, COUNT(*) value FROM bookings b JOIN rooms r ON r.room_id=b.room_id WHERE b.booking_status NOT IN ('Rejected','Cancelled') GROUP BY r.room_id ORDER BY value DESC LIMIT 5");
  const [popServices] = await pool.query("SELECT s.service_name label, SUM(bs.quantity) value FROM booking_services bs JOIN services s ON s.service_id=bs.service_id GROUP BY s.service_id ORDER BY value DESC LIMIT 5");
  const [trend] = await pool.query("SELECT DATE_FORMAT(created_at,'%m-%d') label, COUNT(*) value FROM bookings WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 29 DAY) GROUP BY DATE(created_at), label ORDER BY DATE(created_at)");
  const [recentBookings] = await pool.query('SELECT b.booking_id,b.booking_reference,c.full_name,b.booking_status,b.total_amount,b.created_at FROM bookings b JOIN customers c ON c.customer_id=b.customer_id ORDER BY b.booking_id DESC LIMIT 6');
  const [recentPayments] = await pool.query("SELECT p.payment_id,b.booking_reference,p.amount,p.payment_method,p.payment_status,p.created_at FROM payments p JOIN bookings b ON b.booking_id=p.booking_id ORDER BY p.payment_id DESC LIMIT 6");
  const [recentMessages] = await pool.query('SELECT message_id,full_name,subject,status,created_at FROM contact_messages ORDER BY message_id DESC LIMIT 6');
  const [activities] = await pool.query('SELECT l.action,l.module,l.description,l.created_at,u.username FROM activity_logs l LEFT JOIN users u ON u.user_id=l.user_id ORDER BY l.log_id DESC LIMIT 8');
  const [checkins] = await pool.query("SELECT b.booking_id,b.booking_reference,c.full_name,r.room_name,b.check_in_date FROM bookings b JOIN customers c ON c.customer_id=b.customer_id JOIN rooms r ON r.room_id=b.room_id WHERE b.booking_status='Confirmed' AND b.check_in_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 7 DAY) ORDER BY b.check_in_date LIMIT 8");
  const [checkouts] = await pool.query("SELECT b.booking_id,b.booking_reference,c.full_name,r.room_name,b.check_out_date FROM bookings b JOIN customers c ON c.customer_id=b.customer_id JOIN rooms r ON r.room_id=b.room_id WHERE b.booking_status='Checked-in' AND b.check_out_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 7 DAY) ORDER BY b.check_out_date LIMIT 8");
  res.json({ success: true, data: {
    cards: { total_bookings: n(b.total), pending: n(b.pending), confirmed: n(b.confirmed), cancelled: n(b.cancelled), total_rooms: n(r.total), available_rooms: n(r.available), maintenance_rooms: n(r.maintenance), customers: n(cu.c), revenue: n(rev.t), pending_payments: n(pp.c) },
    charts: { monthly, statusDist, payDist, popRooms, popServices, trend }, recentBookings, recentPayments, recentMessages, activities, checkins, checkouts } });
}));

// Staff dashboard: each section included only if the staff member has that module permission
router.get('/staff', asyncH(async (req, res) => {
  const u = req.session.user; const can = (m) => u.role === 'Admin' || (u.permissions || []).includes(m);
  const out = { permissions: u.permissions || [] };
  if (can('bookings')) {
    [out.recentBookings] = await pool.query('SELECT b.booking_id,b.booking_reference,c.full_name,b.booking_status,b.payment_status,b.created_at FROM bookings b JOIN customers c ON c.customer_id=b.customer_id ORDER BY b.booking_id DESC LIMIT 8');
    [out.pendingActions] = await pool.query("SELECT b.booking_id,b.booking_reference,c.full_name,r.room_name,b.check_in_date FROM bookings b JOIN customers c ON c.customer_id=b.customer_id JOIN rooms r ON r.room_id=b.room_id WHERE b.booking_status='Pending' ORDER BY b.created_at LIMIT 10");
    [out.checkins] = await pool.query("SELECT b.booking_id,b.booking_reference,c.full_name,r.room_name,b.check_in_date FROM bookings b JOIN customers c ON c.customer_id=b.customer_id JOIN rooms r ON r.room_id=b.room_id WHERE b.booking_status='Confirmed' AND b.check_in_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 7 DAY) ORDER BY b.check_in_date LIMIT 10");
    [out.checkouts] = await pool.query("SELECT b.booking_id,b.booking_reference,c.full_name,r.room_name,b.check_out_date FROM bookings b JOIN customers c ON c.customer_id=b.customer_id JOIN rooms r ON r.room_id=b.room_id WHERE b.booking_status='Checked-in' AND b.check_out_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 7 DAY) ORDER BY b.check_out_date LIMIT 10");
  }
  if (can('rooms') || can('bookings')) [out.rooms] = await pool.query("SELECT r.room_id,r.room_name,r.status,r.quantity,(SELECT COALESCE(SUM(b.quantity),0) FROM bookings b WHERE b.room_id=r.room_id AND b.booking_status='Checked-in') occupied FROM rooms r ORDER BY r.room_name");
  if (can('payments')) [out.paymentsAwaiting] = await pool.query("SELECT p.payment_id,b.booking_reference,p.amount,p.payment_method,p.created_at FROM payments p JOIN bookings b ON b.booking_id=p.booking_id WHERE p.payment_status='Pending Verification' ORDER BY p.payment_id LIMIT 10");
  [out.activities] = await pool.query('SELECT action,module,description,created_at FROM activity_logs WHERE user_id=? ORDER BY log_id DESC LIMIT 8', [u.id]);
  res.json({ success: true, data: out });
}));
module.exports = router;
