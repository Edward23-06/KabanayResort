const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { body } = require('express-validator');
const c = require('../controllers/bookingController');
const { asyncH } = require('../utils/helpers');
const { requirePermission } = require('../middleware/roleMiddleware');
const { uploader } = require('../middleware/uploadMiddleware');

const limiter = (max) => rateLimit({ windowMs: 15 * 60 * 1000, limit: max, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many requests. Please try again later.' } });
const bookingFields = [
  body('room_id').isInt({ min: 1 }).withMessage('Select a room.'),
  body('check_in').isISO8601({ strict: true }).withMessage('Valid check-in date required.'),
  body('check_out').isISO8601({ strict: true }).withMessage('Valid check-out date required.'),
  body('adults').isInt({ min: 1, max: 50 }).withMessage('At least 1 adult required.'),
  body('children').optional({ values: 'falsy' }).isInt({ min: 0, max: 50 }).withMessage('Invalid children count.')
];
const guestFields = [
  body('full_name').trim().isLength({ min: 2, max: 120 }).withMessage('Full name is required.'),
  body('email').trim().isEmail().isLength({ max: 150 }).withMessage('A valid email is required.').normalizeEmail({ gmail_remove_dots: false, gmail_remove_subaddress: false }),
  body('contact_number').trim().isLength({ min: 6, max: 30 }).withMessage('Contact number is required.'),
  body('address').optional({ values: 'falsy' }).trim().isLength({ max: 255 }),
  body('special_requests').optional({ values: 'falsy' }).trim().isLength({ max: 1000 })
];
const lookupFields = [body('reference').trim().notEmpty().withMessage('Booking reference required.'), body('email').trim().isEmail().withMessage('Valid email required.')];

// Public (guest) endpoints - no login
router.post('/quote', limiter(120), bookingFields, asyncH(c.quote));
router.post('/', limiter(15), bookingFields, guestFields, asyncH(c.create));
router.post('/lookup', limiter(30), lookupFields, asyncH(c.lookup));
router.post('/lookup/pdf', limiter(30), lookupFields, asyncH(c.lookupPdf));
router.post('/payment', limiter(15), uploader('payments', { allowPdf: true, maxFiles: 1 }).single('proof'),
  [...lookupFields, body('payment_method').isIn(['GCash', 'Bank Transfer', 'Cash', 'Other']).withMessage('Select a payment method.'), body('amount').isFloat({ gt: 0 }).withMessage('Enter a valid amount.'),
   body('transaction_reference').optional({ values: 'falsy' }).trim().isLength({ max: 100 })], asyncH(c.submitPayment));

// Admin / Staff
const perm = requirePermission('bookings');
router.get('/manage', perm, asyncH(c.manageList));
router.get('/:id/pdf', perm, asyncH(c.managePdf));
router.get('/:id', perm, asyncH(c.manageGet));
router.put('/:id', perm, asyncH(c.update));
router.post('/:id/status', perm, body('status').isIn(['Confirmed', 'Rejected', 'Cancelled', 'Checked-in', 'Checked-out']), asyncH(c.setStatus));
router.post('/:id/services', perm, asyncH(c.addService));
router.delete('/:id/services/:bsId', perm, asyncH(c.removeService));
module.exports = router;
