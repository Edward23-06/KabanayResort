const { pool, withTransaction } = require('../config/database');
const { httpError, isDate, nightsBetween, todayStr } = require('../utils/helpers');

const ACTIVE = ['Pending', 'Confirmed', 'Checked-in'];
const MAX_NIGHTS = 60;

// Peak number of units in use on any night of [ci, co), given the overlapping bookings of ONE room.
// Usage only changes on a booking's check-in date, so checking ci and each later check-in is enough.
function peakUnits(bookings, ci, co) {
  const points = new Set([ci]);
  bookings.forEach((b) => { if (b.check_in_date > ci && b.check_in_date < co) points.add(b.check_in_date); });
  let peak = 0;
  for (const d of points) {
    const used = bookings.reduce((a, b) => a + (b.check_in_date <= d && b.check_out_date > d ? b.quantity : 0), 0);
    if (used > peak) peak = used;
  }
  return peak;
}

// Active reservations use up units of a room; Cancelled/Rejected/Checked-out do not.
async function unitsAvailable(conn, room, ci, co, excludeBookingId = 0) {
  const [rows] = await conn.query(
    `SELECT check_in_date, check_out_date, quantity FROM bookings WHERE room_id=? AND booking_status IN (?) AND check_in_date < ? AND check_out_date > ? AND booking_id <> ?`,
    [room.room_id, ACTIVE, co, ci, excludeBookingId]);
  return Math.max(0, room.quantity - peakUnits(rows, ci, co));
}

// Same, for many rooms at once (public room list). Adds `available_units` to each room.
async function withAvailability(conn, rooms, ci, co) {
  if (!rooms.length) return rooms;
  const [rows] = await conn.query(
    `SELECT room_id, check_in_date, check_out_date, quantity FROM bookings WHERE room_id IN (?) AND booking_status IN (?) AND check_in_date < ? AND check_out_date > ?`,
    [rooms.map((r) => r.room_id), ACTIVE, co, ci]);
  rooms.forEach((r) => { r.available_units = Math.max(0, r.quantity - peakUnits(rows.filter((b) => b.room_id === r.room_id), ci, co)); });
  return rooms;
}

async function buildQuote(conn, input, opts = {}) {
  const { room_id, check_in, check_out } = input;
  const adults = parseInt(input.adults, 10); const children = parseInt(input.children || 0, 10);
  if (!isDate(check_in) || !isDate(check_out)) throw httpError(400, 'Please choose valid check-in and check-out dates.');
  if (!opts.allowPast && check_in < todayStr()) throw httpError(400, 'Check-in date cannot be in the past.');
  if (check_out <= check_in) throw httpError(400, 'Check-out must be later than check-in.');
  const nights = nightsBetween(check_in, check_out);
  if (nights > MAX_NIGHTS) throw httpError(400, `Maximum stay is ${MAX_NIGHTS} nights.`);
  if (!Number.isInteger(adults) || adults < 1) throw httpError(400, 'At least one adult is required.');
  if (!Number.isInteger(children) || children < 0) throw httpError(400, 'Invalid number of children.');

  const quantity = parseInt(input.quantity || 1, 10);
  if (!Number.isInteger(quantity) || quantity < 1) throw httpError(400, 'Quantity must be at least 1.');

  const [[room]] = await conn.query(`SELECT * FROM rooms WHERE room_id=? ${opts.lock ? 'FOR UPDATE' : ''}`, [room_id]);
  if (!room) throw httpError(404, 'Room not found.');
  if (room.status !== 'Available') throw httpError(409, 'This room is not available for booking.');
  if (quantity > room.quantity) throw httpError(400, `We only have ${room.quantity} of this room/cottage in total.`);
  const guests = adults + children;
  if (guests > room.capacity * quantity)
    throw httpError(400, `${quantity} unit(s) of this room allow a maximum of ${room.capacity * quantity} guests.`);
  const available = await unitsAvailable(conn, room, check_in, check_out, opts.excludeBookingId || 0);
  if (available < 1) throw httpError(409, 'Sorry, this room is fully booked for the selected dates.');
  if (available < quantity) throw httpError(409, `Only ${available} of ${room.quantity} unit(s) are available for the selected dates. Please reduce the quantity or choose other dates.`);

  // Services (optional)
  const services = [];
  const items = Array.isArray(input.services) ? input.services : [];
  const seen = new Set();
  for (const it of items) {
    const id = parseInt(it.service_id, 10); const qty = parseInt(it.quantity || 1, 10);
    if (!id || seen.has(id)) continue; seen.add(id);
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) throw httpError(400, 'Service quantity must be between 1 and 20.');
    const [[s]] = await conn.query("SELECT * FROM services WHERE service_id=? AND status='Available'", [id]);
    if (!s) throw httpError(400, 'A selected service is no longer available.');
    services.push({ service_id: id, name: s.service_name, quantity: qty, unit_price: Number(s.price), subtotal: Math.round(s.price * qty * 100) / 100 });
  }
  // Package (optional, single)
  let pkg = null;
  if (input.package_id) {
    const [[p]] = await conn.query(
      `SELECT * FROM packages WHERE package_id=? AND status='Available' AND (valid_from IS NULL OR valid_from<=CURDATE()) AND (valid_until IS NULL OR valid_until>=CURDATE())`, [input.package_id]);
    if (!p) throw httpError(400, 'The selected package is not available.');
    pkg = { package_id: p.package_id, name: p.package_name, unit_price: Number(p.price), discount: Math.min(Number(p.discount), Number(p.price)) };
  }
  const roomTotal = Math.round(room.price_per_night * nights * quantity * 100) / 100;
  const packageTotal = pkg ? pkg.unit_price : 0;
  const servicesTotal = services.reduce((a, s) => a + s.subtotal, 0);
  const discount = pkg ? pkg.discount : 0;
  const total = Math.round((roomTotal + packageTotal + servicesTotal - discount) * 100) / 100;
  return { room, quantity, available_units: available, nights, adults, children, guests, services, package: pkg, room_total: roomTotal, package_total: packageTotal, services_total: servicesTotal, discount, total_amount: total };
}

async function nextReference(conn) {
  const year = new Date().getFullYear();
  await conn.query('INSERT INTO booking_counters (year,last_number) VALUES (?, LAST_INSERT_ID(1)) ON DUPLICATE KEY UPDATE last_number = LAST_INSERT_ID(last_number + 1)', [year]);
  const [[{ n }]] = await conn.query('SELECT LAST_INSERT_ID() n');
  return `KAB-${year}-${String(n).padStart(6, '0')}`;
}

async function createBooking(input) {
  return withTransaction(async (conn) => {
    await conn.query('SELECT room_id FROM rooms WHERE room_id=? FOR UPDATE', [input.room_id]); // serialize bookings per room
    const q = await buildQuote(conn, input, { lock: true });
    const email = String(input.email).trim().toLowerCase();
    const [cr] = await conn.query(
      `INSERT INTO customers (full_name,email,contact_number,address) VALUES (?,?,?,?)
       ON DUPLICATE KEY UPDATE customer_id = LAST_INSERT_ID(customer_id),
         contact_number = COALESCE(contact_number, VALUES(contact_number)), address = COALESCE(address, VALUES(address))`,
      [input.full_name.trim(), email, input.contact_number || null, input.address || null]);
    const customerId = cr.insertId;
    const reference = await nextReference(conn);
    const [br] = await conn.query(
      `INSERT INTO bookings (booking_reference,customer_id,room_id,quantity,check_in_date,check_out_date,number_of_adults,number_of_children,number_of_guests,number_of_nights,
        room_total,package_total,services_total,discount,total_amount,booking_status,payment_status,special_requests)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'Pending','Unpaid',?)`,
      [reference, customerId, q.room.room_id, q.quantity, input.check_in, input.check_out, q.adults, q.children, q.guests, q.nights,
       q.room_total, q.package_total, q.services_total, q.discount, q.total_amount, input.special_requests || null]);
    const bookingId = br.insertId;
    for (const s of q.services)
      await conn.query('INSERT INTO booking_services (booking_id,service_id,quantity,unit_price,subtotal) VALUES (?,?,?,?,?)', [bookingId, s.service_id, s.quantity, s.unit_price, s.subtotal]);
    if (q.package)
      await conn.query('INSERT INTO booking_packages (booking_id,package_id,unit_price,discount,subtotal) VALUES (?,?,?,?,?)', [bookingId, q.package.package_id, q.package.unit_price, q.package.discount, q.package.unit_price - q.package.discount]);
    await conn.query("INSERT INTO notifications (type,title,message,link) VALUES ('booking','New booking',?,?)", [`${reference} by ${input.full_name.trim()}`, `#bookings/${bookingId}`]);
    return { bookingId, reference };
  });
}

async function getBookingFull(where, params) {
  const [[b]] = await pool.query(
    `SELECT b.*, c.full_name, c.email, c.contact_number, c.address, r.room_name, r.room_type, r.price_per_night
     FROM bookings b JOIN customers c ON c.customer_id=b.customer_id JOIN rooms r ON r.room_id=b.room_id WHERE ${where}`, params);
  if (!b) return null;
  [b.services] = await pool.query('SELECT bs.*, s.service_name FROM booking_services bs JOIN services s ON s.service_id=bs.service_id WHERE bs.booking_id=?', [b.booking_id]);
  [b.packages] = await pool.query('SELECT bp.*, p.package_name FROM booking_packages bp JOIN packages p ON p.package_id=bp.package_id WHERE bp.booking_id=?', [b.booking_id]);
  [b.payments] = await pool.query('SELECT payment_id,payment_method,amount,transaction_reference,payment_status,payment_date,verified_at,remarks,(proof_of_payment IS NOT NULL) AS has_proof FROM payments WHERE booking_id=? ORDER BY payment_id DESC', [b.booking_id]);
  return b;
}

// Recompute booking totals after services/dates change. Nightly rate is preserved from the original booking.
// `previousQuantity` is needed when the same request also changed bookings.quantity.
async function recomputeTotals(conn, bookingId, previousQuantity = 0) {
  const [[b]] = await conn.query('SELECT room_total, number_of_nights, quantity, check_in_date, check_out_date FROM bookings WHERE booking_id=?', [bookingId]);
  const nights = nightsBetween(b.check_in_date, b.check_out_date);
  const oldUnits = previousQuantity || b.quantity || 1;
  const rate = b.number_of_nights ? b.room_total / (b.number_of_nights * oldUnits) : 0; // per unit, per night
  const roomTotal = Math.round(rate * nights * b.quantity * 100) / 100;
  const [[s]] = await conn.query('SELECT COALESCE(SUM(subtotal),0) t FROM booking_services WHERE booking_id=?', [bookingId]);
  const [[p]] = await conn.query('SELECT COALESCE(SUM(unit_price),0) t, COALESCE(SUM(discount),0) d FROM booking_packages WHERE booking_id=?', [bookingId]);
  const total = Math.round((roomTotal + p.t + s.t - p.d) * 100) / 100;
  await conn.query('UPDATE bookings SET number_of_nights=?, room_total=?, package_total=?, services_total=?, discount=?, total_amount=? WHERE booking_id=?', [nights, roomTotal, p.t, s.t, p.d, total, bookingId]);
  await recomputePaymentStatus(conn, bookingId);
}

async function recomputePaymentStatus(conn, bookingId) {
  const [[b]] = await conn.query('SELECT total_amount FROM bookings WHERE booking_id=?', [bookingId]);
  const [rows] = await conn.query('SELECT payment_status, SUM(amount) amt FROM payments WHERE booking_id=? GROUP BY payment_status', [bookingId]);
  const m = Object.fromEntries(rows.map((r) => [r.payment_status, Number(r.amt)]));
  const paid = m['Paid'] || 0;
  let status = 'Unpaid';
  if (paid > 0 && paid >= b.total_amount) status = 'Paid';
  else if (paid > 0) status = 'Partially Paid';
  else if (m['Pending Verification']) status = 'Pending Verification';
  else if (m['Refunded']) status = 'Refunded';
  else if (m['Rejected']) status = 'Rejected';
  await conn.query('UPDATE bookings SET payment_status=? WHERE booking_id=?', [status, bookingId]);
  return status;
}

module.exports = { ACTIVE, unitsAvailable, withAvailability, buildQuote, createBooking, getBookingFull, recomputeTotals, recomputePaymentStatus };
