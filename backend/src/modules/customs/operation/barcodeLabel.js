import bwipjs from 'bwip-js';
import PDFDocument from 'pdfkit';

// The old "Download Airport Barcode Label": one 100 x 125 mm label per piece, a CODE128 barcode of
// MAWB + 5 digit piece no, then airline / AWB / origin / pieces / destination / weight / HAWB / Comp.
const MM = 72 / 25.4;
const WIDTH = 100 * MM;
const HEIGHT = 125 * MM;
const MARGIN = 13;
export const MAX_LABELS = 500;

const barcodePng = (text) =>
  bwipjs.toBuffer({ bcid: 'code128', text, scale: 3, height: 14, includetext: true, textxalign: 'center' });

/** One label spec or several (a print of many jobs, at most MAX_LABELS labels in all). @returns Promise<Buffer> the PDF */
export async function airportLabelsPdf(specs) {
  const doc = new PDFDocument({ size: [WIDTH, HEIGHT], margin: MARGIN, autoFirstPage: false });
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const done = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const inner = WIDTH - MARGIN * 2;
  const row = (y, height, text, size, x = MARGIN, width = inner) => {
    doc.rect(x, y, width, height).stroke();
    doc.fontSize(size).text(text, x + 6, y + (height - size) / 2, { width: width - 12, height, ellipsis: true });
  };

  let left = MAX_LABELS;
  for (const { count, airline, mawbNo, hawbNo, origin, destination, packages, weight } of [specs].flat()) {
    const labels = Math.min(Math.max(1, count), left);
    left -= labels;
    const awb = `${mawbNo.slice(0, 3)}-${mawbNo.slice(3)}`;
    for (let piece = 1; piece <= labels; piece += 1) {
      doc.addPage();
      doc.lineWidth(0.6).font('Helvetica');
      let y = MARGIN;
      row(y, 30, airline, 15);
      y += 30;
      const image = await barcodePng(`${mawbNo}${String(piece).padStart(5, '0')}`);
      doc.rect(MARGIN, y, inner, 78).stroke();
      doc.image(image, MARGIN + 8, y + 6, { fit: [inner - 16, 66], align: 'center', valign: 'center' });
      y += 78;
      row(y, 30, `Air Way Bill : ${awb}`, 15);
      y += 30;
      const half = inner / 2;
      row(y, 30, `Origin : ${origin}`, 12, MARGIN, half);
      row(y, 30, `Total Pkt : ${packages ?? ''}`, 12, MARGIN + half, half);
      y += 30;
      row(y, 30, `Destination : ${destination}`, 12, MARGIN, half);
      row(y, 30, `Total Weight : ${weight ?? ''}`, 12, MARGIN + half, half);
      y += 30;
      row(y, 30, `HAWB : ${hawbNo ?? ''}`, 15);
      y += 30;
      row(y, 30, 'Comp :', 15);
    }
  }
  doc.end();
  return done;
}
