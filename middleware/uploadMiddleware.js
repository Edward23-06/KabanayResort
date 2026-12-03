const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { httpError } = require('../utils/helpers');

const IMG = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads');

// Extension comes from the validated MIME type, never from the client filename.
function uploader(dir, { allowPdf = false, maxMB = 5, maxFiles = 10 } = {}) {
  const allowed = allowPdf ? { ...IMG, 'application/pdf': '.pdf' } : IMG;
  const dest = path.join(UPLOAD_ROOT, dir);
  fs.mkdirSync(dest, { recursive: true });
  return multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => cb(null, dest),
      filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + allowed[file.mimetype])
    }),
    limits: { fileSize: maxMB * 1024 * 1024, files: maxFiles },
    fileFilter: (req, file, cb) => allowed[file.mimetype] ? cb(null, true) : cb(httpError(400, 'Invalid file type. Allowed: ' + Object.values(allowed).join(', ')))
  });
}
const publicPath = (dir, file) => `/uploads/${dir}/${file.filename}`;
function removeFile(webPath) {
  if (!webPath || !webPath.startsWith('/uploads/')) return;
  const full = path.join(UPLOAD_ROOT, webPath.replace('/uploads/', ''));
  if (full.startsWith(UPLOAD_ROOT)) fs.unlink(full, () => {});
}
try { fs.mkdirSync(dest, { recursive: true }); } catch (e) { /* read-only filesystem */ }

module.exports = { uploader, publicPath, removeFile, UPLOAD_ROOT };
