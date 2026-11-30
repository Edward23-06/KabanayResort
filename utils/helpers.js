const asyncH = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
function httpError(status, message) { const e = new Error(message); e.status = status; return e; }
const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 150) || 'post';
function pageParams(q, def = 10) {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || def));
  return { page, limit, offset: (page - 1) * limit };
}
const ymd = (d) => new Date(d).toISOString().slice(0, 10);
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function nightsBetween(ci, co) { return Math.round((Date.parse(co + 'T00:00:00Z') - Date.parse(ci + 'T00:00:00Z')) / 86400000); }
const isDate = (s) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false; const d = new Date(s + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === s; };
const peso = (n) => '₱' + Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
module.exports = { asyncH, httpError, slugify, pageParams, ymd, todayStr, nightsBetween, isDate, peso };
