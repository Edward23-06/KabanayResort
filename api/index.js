// Vercel entry point (see vercel.json). Exports the Express app instead of calling listen().
// Note: serverless hosts have a read-only, non-persistent filesystem, so file uploads (rooms, gallery,
// payment proofs) need external storage there. A VPS / Render / Railway style host is the simpler fit.
module.exports = require('../server');
