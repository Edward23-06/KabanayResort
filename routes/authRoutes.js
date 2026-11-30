const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { body } = require('express-validator');
const ctrl = require('../controllers/authController');
const { requireAuth } = require('../middleware/authMiddleware');

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts. Try again later.' } });

router.post('/login', loginLimiter,
  [body('identifier').trim().notEmpty().withMessage('Username or email is required.'),
   body('password').notEmpty().withMessage('Password is required.')],
  ctrl.login);
router.post('/logout', requireAuth, ctrl.logout);
router.get('/me', requireAuth, ctrl.me);
router.post('/change-password', requireAuth,
  [body('currentPassword').notEmpty().withMessage('Current password is required.'),
   body('newPassword').isLength({ min: 10 }).withMessage('New password must be at least 10 characters.')],
  ctrl.changePassword);

module.exports = router;
