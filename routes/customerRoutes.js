const router = require('express').Router();
const { pool } = require('../config/database');
const { makeCrud } = require('../utils/crud');
const { asyncH, httpError } = require('../utils/helpers');
const { requirePermission } = require('../middleware/roleMiddleware');
const crud = makeCrud({
  table: 'customers', pk: 'customer_id', module: 'Customers', label: 'Customer', searchCols: ['full_name', 'email', 'contact_number'],
  select: 'customers.*, (SELECT COUNT(*) FROM bookings b WHERE b.customer_id=customers.customer_id) AS booking_count',
  fields: [
    { name: 'full_name', label: 'Full name', type: 'str', required: true, max: 120 },
    { name: 'email', type: 'email', required: true },
    { name: 'contact_number', label: 'Contact number', type: 'str', max: 30 },
    { name: 'address', type: 'str', max: 255 }
  ]
});
const perm = requirePermission('customers');
router.get('/manage', perm, asyncH(crud.list));
router.post('/', perm, asyncH(crud.create));
router.get('/:id/history', perm, asyncH(async (req, res) => {
  const [[c]] = await pool.query('SELECT * FROM customers WHERE customer_id=?', [req.params.id]);
  if (!c) throw httpError(404, 'Customer not found.');
  const [bookings] = await pool.query('SELECT b.booking_id,b.booking_reference,r.room_name,b.check_in_date,b.check_out_date,b.total_amount,b.booking_status,b.payment_status FROM bookings b JOIN rooms r ON r.room_id=b.room_id WHERE b.customer_id=? ORDER BY b.created_at DESC', [c.customer_id]);
  const [payments] = await pool.query('SELECT p.payment_id,b.booking_reference,p.payment_method,p.amount,p.payment_status,p.payment_date FROM payments p JOIN bookings b ON b.booking_id=p.booking_id WHERE b.customer_id=? ORDER BY p.payment_id DESC', [c.customer_id]);
  res.json({ success: true, data: { customer: c, bookings, payments } });
}));
router.get('/:id', perm, asyncH(crud.get));
router.put('/:id', perm, asyncH(crud.update));
router.delete('/:id', perm, asyncH(async (req, res) => {
  const [[{ c }]] = await pool.query('SELECT COUNT(*) c FROM bookings WHERE customer_id=?', [req.params.id]);
  if (c > 0) throw httpError(409, 'This customer has bookings and cannot be deleted.');
  return crud.remove(req, res);
}));
module.exports = router;
