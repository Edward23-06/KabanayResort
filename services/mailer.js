const nodemailer = require('nodemailer');
const { peso } = require('../utils/helpers');
let transporter = null;
function enabled() { return !!process.env.SMTP_HOST; }
function get() {
  if (!transporter && enabled()) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_SECURE) === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
    });
  }
  return transporter;
}
// Never throws: email problems must not break the app.
async function sendMail(to, subject, html) {
  if (!enabled() || !to) return false;
  try { await get().sendMail({ from: process.env.MAIL_FROM, to, subject, html }); return true; }
  catch (e) { console.error('Email failed:', e.message); return false; }
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function bookingSummary(b) {
  return `<table cellpadding="6" style="border-collapse:collapse">
  <tr><td><b>Reference</b></td><td>${esc(b.booking_reference)}</td></tr>
  <tr><td><b>Room</b></td><td>${esc(b.room_name)} × ${esc(b.quantity)}</td></tr>
  <tr><td><b>Check-in</b></td><td>${esc(b.check_in_date)}</td></tr>
  <tr><td><b>Check-out</b></td><td>${esc(b.check_out_date)}</td></tr>
  <tr><td><b>Total</b></td><td>${peso(b.total_amount)}</td></tr>
  <tr><td><b>Booking status</b></td><td>${esc(b.booking_status)}</td></tr>
  <tr><td><b>Payment status</b></td><td>${esc(b.payment_status)}</td></tr></table>`;
}
const bookingCreated = (b) => sendMail(b.email, `Booking received ${b.booking_reference}`,
  `<h2>Thank you, ${esc(b.full_name)}!</h2><p>We received your reservation at Kabanay Beach Resort. It is pending confirmation.</p>${bookingSummary(b)}<p>Use your reference and this email address to check your booking status on our website.</p>`);
const bookingStatus = (b) => sendMail(b.email, `Booking ${b.booking_status}: ${b.booking_reference}`,
  `<h2>Your booking is now ${esc(b.booking_status)}</h2>${bookingSummary(b)}`);
const paymentStatus = (b, p) => sendMail(b.email, `Payment ${p.payment_status}: ${b.booking_reference}`,
  `<h2>Payment update</h2><p>Your payment of ${peso(p.amount)} is <b>${esc(p.payment_status)}</b>.${p.remarks ? '<br>Remarks: ' + esc(p.remarks) : ''}</p>${bookingSummary(b)}`);
module.exports = { sendMail, bookingCreated, bookingStatus, paymentStatus };
