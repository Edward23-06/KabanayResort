const crypto = require('crypto');
// Session-bound CSRF token. Clients fetch it from GET /api/csrf-token and send it as X-CSRF-Token.
function issueToken(req) {
  if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  return req.session.csrfToken;
}
function verifyCsrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const sent = req.get('X-CSRF-Token') || (req.body && req.body._csrf);
  const expected = req.session && req.session.csrfToken;
  if (!sent || !expected || sent.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(expected))) {
    return res.status(403).json({ success: false, message: 'Invalid or missing CSRF token.' });
  }
  next();
}
module.exports = { issueToken, verifyCsrf };
