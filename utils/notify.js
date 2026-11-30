const { pool } = require('../config/database');
async function notify(type, title, message, link, conn = pool) {
  try { await conn.query('INSERT INTO notifications (type,title,message,link) VALUES (?,?,?,?)', [type, title, (message || '').slice(0, 255), link || null]); }
  catch (e) { console.error('Notify failed:', e.message); }
}
module.exports = { notify };
