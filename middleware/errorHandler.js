function notFound(req, res) {
  if (req.originalUrl.startsWith('/api/')) return res.status(404).json({ success: false, message: 'Not found.' });
  res.status(404).sendFile(require('path').join(__dirname, '..', 'public', '404.html'));
}
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.status || 500; let message = err.message;
  if (err.code === 'ER_ROW_IS_REFERENCED_2') { status = 409; message = 'This record is in use by other records and cannot be deleted.'; }
  else if (err.code === 'ER_DUP_ENTRY') { status = 409; message = 'A record with the same unique value already exists.'; }
  else if (err.code === 'LIMIT_FILE_SIZE') { status = 400; message = 'File is too large (max 5 MB).'; }
  else if (err.name === 'MulterError') { status = 400; message = err.message; }
  else if (status === 500) { console.error(err); message = 'Something went wrong. Please try again.'; }
  res.status(status).json({ success: false, message });
}
module.exports = { notFound, errorHandler };
