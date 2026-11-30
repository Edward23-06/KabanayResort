function requireAuth(req, res, next) {
  if (req.session && req.session.user) return next();
  if (req.originalUrl.startsWith('/api/')) return res.status(401).json({ success: false, message: 'Authentication required.' });
  return res.redirect('/admin/login');
}
module.exports = { requireAuth };
