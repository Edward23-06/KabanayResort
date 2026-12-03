const { pool } = require('../config/database');
const { httpError, isDate, todayStr, peso } = require('../utils/helpers');
const { tablePdf } = require('../services/pdfService');

const STATUSES = ['Pending', 'Confirmed', 'Rejected', 'Cancelled', 'Checked-in', 'Checked-out'];
const NOT_COUNTED = ['Rejected', 'Cancelled']; // excluded from booking value
const PAY = `LEFT JOIN (SELECT booking_id, SUM(CASE WHEN payment_status='Paid' THEN amount END) paid, SUM(CASE WHEN payment_status='Refunded' THEN amount END) refunded FROM payments GROUP BY booking_id) pay ON pay.booking_id=b.booking_id`;

function filters(q) {
  const w = []; const p = [];
  if (isDate(q.from)) { w.push('b.check_in_date >= ?'); p.push(q.from); }
  if (isDate(q.to)) { w.push('b.check_in_date <= ?'); p.push(q.to); }
  if (/^\d{4}$/.test(q.year || '')) { w.push('YEAR(b.check_in_date)=?'); p.push(q.year); }
  if (/^\d{1,2}$/.test(q.month || '')) { w.push('MONTH(b.check_in_date)=?'); p.push(q.month); }
  if (STATUSES.includes(q.booking_status)) { w.push('b.booking_status=?'); p.push(q.booking_status); }
  if (q.payment_status) { w.push('b.payment_status=?'); p.push(q.payment_status); }
  if (/^\d+$/.test(q.room_id || '')) { w.push('b.room_id=?'); p.push(q.room_id); }
  if (/^\d+$/.test(q.service_id || '')) { w.push('EXISTS (SELECT 1 FROM booking_services x WHERE x.booking_id=b.booking_id AND x.service_id=?)'); p.push(q.service_id); }
  if (/^\d+$/.test(q.package_id || '')) { w.push('EXISTS (SELECT 1 FROM booking_packages x WHERE x.booking_id=b.booking_id AND x.package_id=?)'); p.push(q.package_id); }
  return { where: w.length ? 'WHERE ' + w.join(' AND ') : '', params: p, and: w.length ? ' AND ' + w.join(' AND ') : '' };
}
const periodExpr = (g) => g === 'day' ? "DATE_FORMAT(b.check_in_date,'%Y-%m-%d')" : g === 'year' ? "DATE_FORMAT(b.check_in_date,'%Y')" : "DATE_FORMAT(b.check_in_date,'%Y-%m')";
const num = (v) => Number(v || 0);

const builders = {
  async bookings(q) {
    const f = filters(q); const per = periodExpr(q.group);
    const [rows] = await pool.query(`SELECT ${per} period, COUNT(*) total, ${STATUSES.map((s) => `SUM(b.booking_status='${s}') \`${s}\``).join(', ')} FROM bookings b ${f.where} GROUP BY period ORDER BY period`, f.params);
    rows.forEach((r) => { r.total = num(r.total); STATUSES.forEach((s) => { r[s] = num(r[s]); }); });
    const summary = { 'Total bookings': rows.reduce((a, r) => a + r.total, 0) };
    STATUSES.forEach((s) => { summary[s] = rows.reduce((a, r) => a + r[s], 0); });
    return { title: 'Booking Report', columns: [{ key: 'period', label: 'Period' }, { key: 'total', label: 'Total' }, ...STATUSES.map((s) => ({ key: s, label: s }))], rows, summary };
  },
  async revenue(q) {
    const f = filters(q); const per = periodExpr(q.group);
    const notCounted = `b.booking_status NOT IN ('Rejected','Cancelled')`;
    const [rows] = await pool.query(
      `SELECT ${per} period, COUNT(*) bookings, SUM(CASE WHEN ${notCounted} THEN b.total_amount ELSE 0 END) booking_value,
        SUM(CASE WHEN ${notCounted} THEN COALESCE(pay.paid,0) ELSE 0 END) received,
        SUM(CASE WHEN ${notCounted} THEN GREATEST(b.total_amount-COALESCE(pay.paid,0),0) ELSE 0 END) unpaid,
        SUM(COALESCE(pay.refunded,0)) refunded
       FROM bookings b ${PAY} ${f.where} GROUP BY period ORDER BY period`, f.params);
    rows.forEach((r) => { ['bookings', 'booking_value', 'received', 'unpaid', 'refunded'].forEach((k) => { r[k] = num(r[k]); }); });
    const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
    const [byRoom] = await pool.query(`SELECT r.room_name label, SUM(b.total_amount) booking_value, SUM(COALESCE(pay.paid,0)) received FROM bookings b JOIN rooms r ON r.room_id=b.room_id ${PAY} ${f.where ? f.where + ' AND' : 'WHERE'} b.booking_status NOT IN ('Rejected','Cancelled') GROUP BY r.room_id ORDER BY received DESC`, f.params);
    const [byPackage] = await pool.query(`SELECT p.package_name label, SUM(bp.subtotal) booking_value, COUNT(*) bookings FROM booking_packages bp JOIN bookings b ON b.booking_id=bp.booking_id JOIN packages p ON p.package_id=bp.package_id ${f.where ? f.where + ' AND' : 'WHERE'} b.booking_status NOT IN ('Rejected','Cancelled') GROUP BY p.package_id ORDER BY booking_value DESC`, f.params);
    const [byService] = await pool.query(`SELECT s.service_name label, SUM(bs.subtotal) booking_value, SUM(bs.quantity) quantity FROM booking_services bs JOIN bookings b ON b.booking_id=bs.booking_id JOIN services s ON s.service_id=bs.service_id ${f.where ? f.where + ' AND' : 'WHERE'} b.booking_status NOT IN ('Rejected','Cancelled') GROUP BY s.service_id ORDER BY booking_value DESC`, f.params);
    return { title: 'Revenue Report', note: 'Booking value = total of non-cancelled bookings. Payments received counts only verified (Paid) payments. Unpaid balance = booking value − payments received.',
      columns: [{ key: 'period', label: 'Period' }, { key: 'bookings', label: 'Bookings' }, { key: 'booking_value', label: 'Booking value' }, { key: 'received', label: 'Payments received' }, { key: 'unpaid', label: 'Unpaid balance' }, { key: 'refunded', label: 'Refunded' }],
      rows, summary: { 'Booking value': sum('booking_value'), 'Payments received': sum('received'), 'Unpaid balance': sum('unpaid'), Refunded: sum('refunded') },
      extra: { by_room: byRoom.map((r) => ({ ...r, booking_value: num(r.booking_value), received: num(r.received) })), by_package: byPackage.map((r) => ({ ...r, booking_value: num(r.booking_value) })), by_service: byService.map((r) => ({ ...r, booking_value: num(r.booking_value), quantity: num(r.quantity) })) }, money: ['booking_value', 'received', 'unpaid', 'refunded'] };
  },
  async rooms(q) {
    const from = isDate(q.from) ? q.from : todayStr().slice(0, 8) + '01';
    let to = isDate(q.to) ? q.to : new Date(new Date(from + 'T00:00:00Z').getUTCFullYear(), new Date(from + 'T00:00:00Z').getUTCMonth() + 1, 0).toISOString().slice(0, 10);
    if (to < from) throw httpError(400, 'End date must be after start date.');
    const toExcl = new Date(Date.parse(to + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
    const days = Math.round((Date.parse(toExcl) - Date.parse(from)) / 86400000);
    const rw = /^\d+$/.test(q.room_id || '') ? 'WHERE r.room_id=' + Number(q.room_id) : '';
    const [rows] = await pool.query(
      `SELECT r.room_name, r.status, COUNT(b.booking_id) bookings,
        COALESCE(SUM(GREATEST(0, DATEDIFF(LEAST(b.check_out_date, ?), GREATEST(b.check_in_date, ?)))),0) nights, COALESCE(SUM(b.total_amount),0) booking_value
       FROM rooms r LEFT JOIN bookings b ON b.room_id=r.room_id AND b.booking_status IN ('Confirmed','Checked-in','Checked-out') AND b.check_in_date < ? AND b.check_out_date > ?
       ${rw} GROUP BY r.room_id ORDER BY bookings DESC, r.room_name`, [toExcl, from, toExcl, from]);
    rows.forEach((r) => { r.bookings = num(r.bookings); r.nights = num(r.nights); r.booking_value = num(r.booking_value); r.occupancy = days ? Math.round((r.nights / days) * 1000) / 10 + '%' : '0%'; });
    const [[cnt]] = await pool.query("SELECT COUNT(*) total, SUM(status='Available') available, SUM(status='Maintenance') maintenance FROM rooms");
    const [[occ]] = await pool.query("SELECT COUNT(DISTINCT room_id) c FROM bookings WHERE booking_status='Checked-in'");
    const nightsSum = rows.reduce((a, r) => a + r.nights, 0);
    const avail = rows.filter((r) => r.status === 'Available').length;
    return { title: `Room Report (${from} to ${to})`, columns: [{ key: 'room_name', label: 'Room' }, { key: 'status', label: 'Status' }, { key: 'bookings', label: 'Bookings' }, { key: 'nights', label: 'Nights occupied' }, { key: 'occupancy', label: 'Occupancy' }, { key: 'booking_value', label: 'Booking value' }], rows, money: ['booking_value'],
      summary: { 'Total rooms': num(cnt.total), Available: num(cnt.available), 'Occupied now': num(occ.c), Maintenance: num(cnt.maintenance), 'Occupancy rate': (avail && days ? Math.round((nightsSum / (avail * days)) * 1000) / 10 : 0) + '%' } };
  },
  async customers(q) {
    const f = filters(q);
    const [rows] = await pool.query(`SELECT c.full_name, c.email, COUNT(b.booking_id) bookings, SUM(CASE WHEN b.booking_status NOT IN ('Rejected','Cancelled') THEN b.total_amount ELSE 0 END) total_value, MIN(b.check_in_date) first_stay, MAX(b.check_in_date) last_stay FROM customers c JOIN bookings b ON b.customer_id=c.customer_id ${f.where} GROUP BY c.customer_id ORDER BY bookings DESC, total_value DESC`, f.params);
    rows.forEach((r) => { r.bookings = num(r.bookings); r.total_value = num(r.total_value); r.type = r.bookings > 1 ? 'Repeat' : 'New'; });
    const [byMonth] = await pool.query("SELECT DATE_FORMAT(created_at,'%Y-%m') label, COUNT(*) count FROM customers GROUP BY label ORDER BY label DESC LIMIT 12");
    const [[tot]] = await pool.query('SELECT COUNT(*) c FROM customers');
    return { title: 'Customer Report', columns: [{ key: 'full_name', label: 'Guest' }, { key: 'email', label: 'Email' }, { key: 'bookings', label: 'Bookings' }, { key: 'total_value', label: 'Total value' }, { key: 'type', label: 'Type' }, { key: 'first_stay', label: 'First stay' }, { key: 'last_stay', label: 'Last stay' }], rows, money: ['total_value'],
      summary: { 'Total customers': num(tot.c), 'Repeat customers': rows.filter((r) => r.bookings > 1).length }, extra: { new_by_month: byMonth.reverse() } };
  },
  async services(q) {
    const f = filters(q);
    const [rows] = await pool.query(`SELECT s.service_name, s.category, COUNT(DISTINCT bs.booking_id) bookings, SUM(bs.quantity) quantity, SUM(bs.subtotal) revenue FROM booking_services bs JOIN bookings b ON b.booking_id=bs.booking_id JOIN services s ON s.service_id=bs.service_id ${f.where ? f.where + ' AND' : 'WHERE'} b.booking_status NOT IN ('Rejected','Cancelled') GROUP BY s.service_id ORDER BY quantity DESC`, f.params);
    rows.forEach((r) => { r.bookings = num(r.bookings); r.quantity = num(r.quantity); r.revenue = num(r.revenue); });
    const [[t]] = await pool.query(`SELECT COUNT(*) bookings, (SELECT COUNT(*) FROM booking_services bs JOIN bookings b2 ON b2.booking_id=bs.booking_id WHERE 1=1 ${f.and.replace(/\bb\./g, 'b2.')}) line_count FROM bookings b ${f.where}`, [...f.params, ...f.params]);
    return { title: 'Service Report', columns: [{ key: 'service_name', label: 'Service' }, { key: 'category', label: 'Category' }, { key: 'bookings', label: 'Bookings' }, { key: 'quantity', label: 'Qty sold' }, { key: 'revenue', label: 'Revenue (booking value)' }], rows, money: ['revenue'],
      summary: { 'Service revenue': rows.reduce((a, r) => a + r.revenue, 0), 'Avg services per booking': t.bookings ? Math.round((num(t.line_count) / t.bookings) * 100) / 100 : 0 } };
  },
  async packages(q) {
    const f = filters(q);
    const [rows] = await pool.query(`SELECT p.package_name, COUNT(*) bookings, SUM(bp.subtotal) revenue FROM booking_packages bp JOIN bookings b ON b.booking_id=bp.booking_id JOIN packages p ON p.package_id=bp.package_id ${f.where ? f.where + ' AND' : 'WHERE'} b.booking_status NOT IN ('Rejected','Cancelled') GROUP BY p.package_id ORDER BY bookings DESC`, f.params);
    rows.forEach((r) => { r.bookings = num(r.bookings); r.revenue = num(r.revenue); });
    return { title: 'Package Report', columns: [{ key: 'package_name', label: 'Package' }, { key: 'bookings', label: 'Bookings' }, { key: 'revenue', label: 'Revenue (booking value)' }], rows, money: ['revenue'], summary: { 'Package bookings': rows.reduce((a, r) => a + r.bookings, 0), 'Package revenue': rows.reduce((a, r) => a + r.revenue, 0) } };
  }
};

async function build(req) {
  const fn = builders[req.params.type];
  if (!fn) throw httpError(404, 'Unknown report.');
  return fn(req.query);
}
exports.json = async (req, res) => res.json({ success: true, report: await build(req) });

const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
exports.csv = async (req, res) => {
  const r = await build(req);
  const lines = [r.columns.map((c) => csvCell(c.label)).join(',')];
  r.rows.forEach((row) => lines.push(r.columns.map((c) => csvCell(row[c.key])).join(',')));
  lines.push(''); Object.entries(r.summary).forEach(([k, v]) => lines.push(`${csvCell(k)},${csvCell(v)}`));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${req.params.type}-report.csv"`);
  res.send('\ufeff' + lines.join('\r\n'));
};
exports.pdf = async (req, res) => {
  const r = await build(req);
  const money = new Set(r.money || []);
  const rows = r.rows.map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, money.has(k) ? peso(v) : v])));
  const sub = Object.entries(r.summary).map(([k, v]) => `${k}: ${typeof v === 'number' && /value|revenue|received|unpaid|refunded/i.test(k) ? peso(v) : v}`).join('   |   ');
  tablePdf(res, `${req.params.type}-report.pdf`, r.title, sub, r.columns, rows);
};
