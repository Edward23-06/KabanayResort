require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
const { pool } = require('./config/database');
const { issueToken, verifyCsrf } = require('./middleware/csrf');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { requireAuth } = require('./middleware/authMiddleware');

if (!process.env.SESSION_SECRET) {
  console.error('SESSION_SECRET is required. Copy .env.example to .env and set it.');
  process.exit(1);
}

const app = express();
const isProd = process.env.NODE_ENV === 'production';
if (isProd) app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://code.jquery.com', 'https://cdn.jsdelivr.net', 'https://cdnjs.cloudflare.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://cdnjs.cloudflare.com', 'https://cdn.jsdelivr.net'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'https://cdnjs.cloudflare.com', 'https://cdn.jsdelivr.net'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'"],
      upgradeInsecureRequests: isProd ? [] : null,
      frameSrc: ["'self'", 'https://www.google.com'],
      objectSrc: ["'none'"]
    }
  }
}));
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

const sessionStore = new MySQLStore({}, pool);
app.use(session({
  name: 'kabanay.sid',
  secret: process.env.SESSION_SECRET,
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: Number(process.env.SESSION_MAX_AGE_MINUTES || 60) * 60 * 1000
  }
}));

app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

// ---- Admin / Staff pages (server-side gated) ----
const page = (f) => (req, res) => res.sendFile(path.join(__dirname, 'views', f));
app.get('/admin/login', (req, res) => req.session.user ? res.redirect(req.session.user.role === 'Admin' ? '/admin/dashboard' : '/staff/dashboard') : page('login.html')(req, res));
app.get('/staff/login', (req, res) => res.redirect('/admin/login'));
app.get(['/admin', '/admin/dashboard'], requireAuth, (req, res, next) => req.session.user.role === 'Admin' ? page('admin/app.html')(req, res) : res.redirect('/staff/dashboard'));
app.get(['/staff', '/staff/dashboard'], requireAuth, (req, res) => req.session.user.role === 'Staff' ? page('admin/app.html')(req, res) : res.redirect('/admin/dashboard'));
// Payment proofs are private: served only through the authenticated /api/payments/:id/proof route
app.use('/uploads/payments', (req, res) => res.status(404).end());
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
  setHeaders: (res) => res.set('X-Content-Type-Options', 'nosniff')
}));

// Lightweight health check for uptime monitors / hosting platforms (no DB access)
app.get('/healthz', (req, res) => res.json({ ok: true }));

// CSRF: token for any session (guests included) + verification on all /api writes
app.get('/api/csrf-token', (req, res) => res.json({ csrfToken: issueToken(req) }));
app.use('/api', verifyCsrf);

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/settings', require('./routes/settingsRoutes'));
app.use('/api/rooms', require('./routes/roomRoutes'));
app.use('/api/bookings', require('./routes/bookingRoutes'));
app.use('/api/customers', require('./routes/customerRoutes'));
app.use('/api/payments', require('./routes/paymentRoutes'));
app.use('/api/services', require('./routes/serviceRoutes'));
app.use('/api/packages', require('./routes/packageRoutes'));
app.use('/api/reviews', require('./routes/reviewRoutes'));
app.use('/api/blog', require('./routes/blogRoutes'));
app.use('/api/gallery', require('./routes/galleryRoutes'));
app.use('/api/faqs', require('./routes/faqRoutes'));
app.use('/api/testimonials', require('./routes/testimonialRoutes'));
app.use('/api/contact', require('./routes/contactRoutes'));
app.use('/api/staff', requireAuth, require('./routes/staffRoutes'));
app.use('/api/reports', requireAuth, require('./routes/reportRoutes'));
app.use('/api/dashboard', requireAuth, require('./routes/dashboardRoutes'));
app.use('/api/notifications', requireAuth, require('./routes/notificationRoutes'));
app.use('/api/activity-logs', requireAuth, require('./routes/activityLogRoutes'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;

const PORT = Number(process.env.PORT || 3000);
if (require.main === module) {
  app.listen(PORT, () => console.log(`Kabanay Beach Resort running on http://localhost:${PORT}`));
}
