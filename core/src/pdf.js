// Renders a document model to PDF with jsPDF. Works in Node and in the browser.
import { jsPDF } from 'jspdf';

const clean = (s) => String(s ?? '').replace(/₹/g, 'Rs. ').replace(/[‘’]/g, "'").replace(/[“”]/g, '"');

export function renderPdf(doc) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, M = 18, CW = W - 2 * M; let y = 18;
  const ensure = (h) => { if (y + h > 280) { pdf.addPage(); y = 20; } };
  const c = doc.company || {};
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(16); pdf.setTextColor(16, 42, 67); pdf.text(clean(c.name), M, y);
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5); pdf.setTextColor(90);
  y += 5; if (c.line) { pdf.text(clean(c.line), M, y); y += 4; }
  if (c.contact) { pdf.text(clean(c.contact), M, y); y += 4; }
  if (c.ids) { pdf.text(clean(c.ids), M, y); y += 4; }
  pdf.setDrawColor(31, 111, 235); pdf.setLineWidth(0.6); pdf.line(M, y, W - M, y); y += 8;
  pdf.setTextColor(20);
  if (doc.ref || doc.date) { pdf.setFontSize(9.5); if (doc.ref) pdf.text(clean('Ref: ' + doc.ref), M, y); if (doc.date) pdf.text(clean('Date: ' + doc.date), W - M, y, { align: 'right' }); y += 8; }
  if (doc.to && doc.to.length) { pdf.setFontSize(10.5); for (const l of doc.to) { for (const ln of pdf.splitTextToSize(clean(l), CW)) { ensure(5); pdf.text(ln, M, y); y += 5; } } y += 3; }
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(13); ensure(10); pdf.text(clean(doc.title), W / 2, y, { align: 'center' }); y += 9;
  pdf.setFont('helvetica', 'normal');
  for (const b of doc.blocks || []) {
    if (b.type === 'p') {
      pdf.setFontSize(10.5);
      for (const ln of pdf.splitTextToSize(clean(b.text), CW)) { ensure(5.4); pdf.text(ln, M, y); y += 5.4; }
      y += 3;
    } else if (b.type === 'small') {
      pdf.setFontSize(8.5); pdf.setTextColor(100);
      for (const ln of pdf.splitTextToSize(clean(b.text), CW)) { ensure(4.4); pdf.text(ln, M, y); y += 4.4; }
      pdf.setTextColor(20); y += 2;
    } else if (b.type === 'kv') {
      pdf.setFontSize(9.5); const cols = b.cols || 2, cw = CW / cols;
      for (let i = 0; i < b.rows.length; i += cols) {
        ensure(6);
        for (let j = 0; j < cols && i + j < b.rows.length; j++) {
          const [k, v] = b.rows[i + j]; const x = M + j * cw;
          pdf.setTextColor(110); pdf.text(clean(k), x, y); pdf.setTextColor(20); pdf.text(clean(v), x + cw * 0.42, y);
        }
        y += 5.6;
      }
      y += 3;
    } else if (b.type === 'table') {
      if (b.title) { ensure(8); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10.5); pdf.text(clean(b.title), M, y); y += 5; pdf.setFont('helvetica', 'normal'); }
      const n = b.head.length, widths = b.widths || (n === 4 ? [0.32, 0.18, 0.32, 0.18] : n === 3 ? [0.5, 0.25, 0.25] : Array(n).fill(1 / n));
      const row = (cells, bold, fill) => {
        ensure(7); if (fill) { pdf.setFillColor(235, 241, 250); pdf.rect(M, y - 4.6, CW, 6.6, 'F'); }
        pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(9.5); let x = M;
        cells.forEach((t, i) => { const w = widths[i] * CW; const right = (b.align || [])[i] === 'r'; pdf.text(clean(t), right ? x + w - 2 : x + 2, y, right ? { align: 'right' } : undefined); x += w; });
        pdf.setDrawColor(220); pdf.setLineWidth(0.2); pdf.line(M, y + 2, M + CW, y + 2); y += 6.6;
      };
      row(b.head, true, true);
      b.rows.forEach((r, i) => row(r, b.boldLast && i === b.rows.length - 1, false));
      pdf.setFont('helvetica', 'normal'); y += 4;
    } else if (b.type === 'net') {
      ensure(16); pdf.setFillColor(16, 42, 67); pdf.rect(M, y - 5, CW, 9, 'F'); pdf.setTextColor(255); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11);
      pdf.text(clean(b.label), M + 3, y + 0.8); pdf.text(clean(b.value), M + CW - 3, y + 0.8, { align: 'right' }); pdf.setTextColor(20); pdf.setFont('helvetica', 'normal');
      y += 9; pdf.setFontSize(9); pdf.text(clean(b.words), M, y); y += 7;
    }
  }
  if (doc.sign) {
    ensure(30); y += 6; pdf.setFontSize(10.5); pdf.text(clean('For ' + doc.sign.company), M, y); y += 16;
    pdf.setFont('helvetica', 'bold'); pdf.text(clean(doc.sign.name || 'Authorised signatory'), M, y); y += 5;
    pdf.setFont('helvetica', 'normal'); pdf.text(clean(doc.sign.title || ''), M, y);
  }
  return pdf.output('arraybuffer');
}
