/**
 * Printable player cards as a tiny hand-written PDF 1.4 (no PDF library). One US Letter page per card,
 * vector only: built-in Helvetica fonts, the QR drawn as filled squares.
 *
 * Server-only: `.ts` import extensions and erasable TypeScript only.
 */
import QRCode from 'qrcode';

export type Card = { name: string; code: string; url: string };

// Helvetica / Helvetica-Bold advance widths (per 1000 em) for ASCII 32..126, used to centre and fit text.
const W_REG = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number);
const W_BOLD = '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584'.split(' ').map(Number);

/** Keep Latin-1 (what WinAnsi shares with it); anything else becomes '?'. */
const latin1 = (s: string) => Array.from(s).map((c) => { const n = c.codePointAt(0)!; return (n >= 32 && n < 127) || (n >= 160 && n <= 255) ? c : '?'; }).join('');
const esc = (s: string) => s.replace(/[\\()]/g, (c) => '\\' + c);
const num = (n: number) => (Math.round(n * 100) / 100).toString();

function textWidth(s: string, size: number, bold: boolean) {
  const t = bold ? W_BOLD : W_REG;
  let w = 0;
  for (const ch of s) { const n = ch.charCodeAt(0); w += (n >= 32 && n < 127 ? t[n - 32] : 556); }
  return (w * size) / 1000;
}

/** Centred text on x = 306, shrunk if wider than maxW. */
function centred(s: string, y: number, size: number, bold: boolean, maxW: number, gray = 0) {
  const text = latin1(s);
  let sz = size;
  const w = textWidth(text, sz, bold);
  if (w > maxW) sz = (size * maxW) / w;
  const x = 306 - textWidth(text, sz, bold) / 2;
  return `${num(gray)} g BT /${bold ? 'F2' : 'F1'} ${num(sz)} Tf ${num(x)} ${num(y)} Td (${esc(text)}) Tj ET\n`;
}

function roundedRect(x: number, y: number, w: number, h: number, r: number) {
  const k = r * 0.5523;
  return `${num(x + r)} ${num(y)} m ${num(x + w - r)} ${num(y)} l ${num(x + w - r + k)} ${num(y)} ${num(x + w)} ${num(y + r - k)} ${num(x + w)} ${num(y + r)} c `
    + `${num(x + w)} ${num(y + h - r)} l ${num(x + w)} ${num(y + h - r + k)} ${num(x + w - r + k)} ${num(y + h)} ${num(x + w - r)} ${num(y + h)} c `
    + `${num(x + r)} ${num(y + h)} l ${num(x + r - k)} ${num(y + h)} ${num(x)} ${num(y + h - r + k)} ${num(x)} ${num(y + h - r)} c `
    + `${num(x)} ${num(y + r)} l ${num(x)} ${num(y + r - k)} ${num(x + r - k)} ${num(y)} ${num(x + r)} ${num(y)} c h `;
}

function cardPage(card: Card): string {
  let s = '';
  // dashed cut line, then the card border
  s += `0.7 G 0.8 w [6 4] 0 d ${num(40)} 128 532 580 re S [] 0 d\n`;
  s += `0 G 3 w ${roundedRect(56, 140, 500, 556, 24)} S\n`;
  s += centred('Dream House Car', 646, 30, true, 440);
  s += centred(card.name, 590, 44, true, 440);

  // QR: 3 inches wide including a 4-module quiet zone, centred
  const qr = QRCode.create(card.url, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size;
  const total = n + 8;
  const box = 216;
  const m = box / total;
  const x0 = 306 - box / 2;
  const yTop = 556;
  s += '1 g ' + `${num(x0)} ${num(yTop - box)} ${num(box)} ${num(box)} re f\n`;
  s += '0 g\n';
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!qr.modules.get(r, c)) { c++; continue; }
      let e = c;
      while (e < n && qr.modules.get(r, e)) e++;
      s += `${num(x0 + (c + 4) * m)} ${num(yTop - (r + 5) * m)} ${num(m * (e - c))} ${num(m)} re\n`;
      c = e;
    }
  }
  s += 'f\n';

  s += centred(card.code, 296, 32, true, 440);
  s += centred(card.url, 268, 10, false, 440, 0.4);
  s += centred('Point the iPad camera at the square, then tap the link.', 220, 15, false, 440);
  s += centred('Keep this card at home: it is your key to the game.', 192, 15, true, 440);
  return s;
}

/** One US Letter page per card. */
export function cardsPdf(cards: Card[]): Buffer {
  const streams = cards.length ? cards.map(cardPage) : [''];
  const objs: string[] = []; // object bodies, 1-based ids = index + 1
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  const pageIds = streams.map((_, i) => 5 + i * 2);
  objs.push(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${streams.length} >>`);
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  streams.forEach((st, i) => {
    const contentId = 6 + i * 2;
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`);
    objs.push(`<< /Length ${Buffer.byteLength(st, 'latin1')} >>\nstream\n${st}endstream`);
  });

  const parts: Buffer[] = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')];
  let offset = parts[0].length;
  const offsets: number[] = [];
  objs.forEach((body, i) => {
    offsets.push(offset);
    const b = Buffer.from(`${i + 1} 0 obj\n${body}\nendobj\n`, 'latin1');
    parts.push(b);
    offset += b.length;
  });
  let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) xref += `${String(o).padStart(10, '0')} 00000 n \n`;
  xref += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`;
  parts.push(Buffer.from(xref, 'latin1'));
  return Buffer.concat(parts);
}
