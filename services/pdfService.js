const PDFDocument = require('pdfkit');
const { peso } = require('../utils/helpers');

function bookingPdf(b, res, filename) {
  const doc = new PDFDocument({ margin: 50 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  doc.pipe(res);
  doc.fontSize(22).text('Kabanay Beach Resort', { align: 'center' });
  doc.fontSize(14).text('Booking Confirmation', { align: 'center' }).moveDown();
  doc.fontSize(12);
  const row = (k, v) => doc.font('Helvetica-Bold').text(k + ': ', { continued: true }).font('Helvetica').text(String(v ?? '-'));
  row('Reference', b.booking_reference); row('Guest', b.full_name); row('Email', b.email); row('Contact', b.contact_number);
  row('Room', `${b.room_name} (${b.room_type})`); row('Quantity', `${b.quantity} unit(s)`); row('Check-in', b.check_in_date); row('Check-out', b.check_out_date);
  row('Nights', b.number_of_nights); row('Guests', `${b.number_of_guests} (${b.number_of_adults} adults, ${b.number_of_children} children)`);
  row('Booking status', b.booking_status); row('Payment status', b.payment_status); row('Booked on', b.created_at);
  doc.moveDown().font('Helvetica-Bold').text('Price Breakdown').font('Helvetica');
  doc.text(`Room (${b.number_of_nights} night/s × ${b.quantity} unit/s): ${peso(b.room_total)}`);
  (b.packages || []).forEach((p) => doc.text(`Package - ${p.package_name}: ${peso(p.unit_price)}`));
  (b.services || []).forEach((s) => doc.text(`${s.service_name} x${s.quantity}: ${peso(s.subtotal)}`));
  if (Number(b.discount) > 0) doc.text(`Discount: -${peso(b.discount)}`);
  doc.font('Helvetica-Bold').fontSize(14).text(`Total: ${peso(b.total_amount)}`).font('Helvetica').fontSize(11);
  if (b.special_requests) doc.moveDown().text('Special requests: ' + b.special_requests);
  doc.moveDown().fontSize(10).text('Please keep your booking reference. Check your booking status anytime using your reference and email.', { align: 'center' });
  doc.end();
}

// Generic table report PDF
function tablePdf(res, filename, title, subtitle, columns, rows) {
  const doc = new PDFDocument({ margin: 36, size: 'A4', layout: 'landscape' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  doc.pipe(res);
  doc.fontSize(18).text(title).fontSize(9).fillColor('#555').text(subtitle || '').fillColor('#000').moveDown();
  const width = (doc.page.width - 72) / columns.length;
  const drawRow = (vals, bold) => {
    if (doc.y > doc.page.height - 60) doc.addPage();
    const y = doc.y; doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
    let h = 0;
    vals.forEach((v, i) => { const t = String(v ?? ''); doc.text(t, 36 + i * width, y, { width: width - 4 }); h = Math.max(h, doc.heightOfString(t, { width: width - 4 })); });
    doc.y = y + h + 4;
  };
  drawRow(columns.map((c) => c.label), true);
  rows.forEach((r) => drawRow(columns.map((c) => r[c.key]), false));
  if (!rows.length) doc.text('No data for the selected filters.');
  doc.end();
}
module.exports = { bookingPdf, tablePdf };
