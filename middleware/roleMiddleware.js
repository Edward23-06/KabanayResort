// Admin always passes. Staff pass only if the module is in their permissions list.
function requireRole(...roles) {
  return (req, res, next) => {
    const u = req.session && req.session.user;
    if (!u || !roles.includes(u.role)) return res.status(403).json({ success: false, message: 'Forbidden.' });
    next();
  };
}
function requirePermission(moduleKey) {
  return (req, res, next) => {
    const u = req.session && req.session.user;
    if (!u) return res.status(401).json({ success: false, message: 'Authentication required.' });
    if (u.role === 'Admin') return next();
    if (u.role === 'Staff' && Array.isArray(u.permissions) && u.permissions.includes(moduleKey)) return next();
    return res.status(403).json({ success: false, message: 'You do not have access to this module.' });
  };
}
module.exports = { requireRole, requirePermission };
