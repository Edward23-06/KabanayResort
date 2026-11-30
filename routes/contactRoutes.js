const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { body, validationResult } = require('express-validator');
const { pool } = require('../config/database');
const { makeCrud } = require('../utils/crud');
const { asyncH, httpError } = require('../utils/helpers');
const { requirePermission } = require('../middleware/roleMiddleware');
const { notify } = require('../utils/notify');
const crud = makeCrud({
  table: 'contact_messages', pk: 'message_id', module: 'Contact', label: 'Message', searchCols: ['full_name', 'email', 'subject', 'message'], filters: ['status'],
  fields: [{ name: 'status', type: 'enum', values: ['New', 'Read', 'Replied', 'Archived'], required: true }, { name: 'admin_remarks', label: 'Remarks', type: 'text' }]
});
const perm = requirePermission('contact');
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many messages. Please try again later.' } });
router.post('/', limiter, [
  body('full_name').trim().isLength({ min: 2, max: 120 }).withMessage('Name is required.'),
  body('email').trim().isEmail().withMessage('A valid email is required.'),
  body('contact_number').optional({ values: 'falsy' }).trim().isLength({ max: 30 }),
  body('subject').trim().isLength({ min: 2, max: 200 }).withMessage('Subject is required.'),
  body('message').trim().isLength({ min: 5, max: 3000 }).withMessage('Message must be 5-3000 characters.')
], asyncH(async (req, res) => {
  const e = validationResult(req); if (!e.isEmpty()) throw httpError(400, e.array()[0].msg);
  const b = req.body;
  await pool.query('INSERT INTO contact_messages (full_name,email,contact_number,subject,message) VALUES (?,?,?,?,?)', [b.full_name, b.email.toLowerCase(), b.contact_number || null, b.subject, b.message]);
  await notify('contact', 'New contact message', `${b.full_name}: ${b.subject}`, '#contact');
  res.status(201).json({ success: true, message: 'Thank you! Your message has been sent.' });
}));
router.get('/manage', perm, asyncH(crud.list));
router.get('/:id', perm, asyncH(crud.get));
router.put('/:id', perm, asyncH(crud.update));
router.delete('/:id', perm, asyncH(crud.remove));
module.exports = router;
