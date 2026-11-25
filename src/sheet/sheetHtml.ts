import { PAGE, type Bubble, type SheetLayout } from './layout';

export interface SheetMeta {
  title: string;
  subject: string;
  /** SVG markup for the QR code (e.g. from `QRCode.toString(payload, { type: 'svg' })`). */
  qrSvg: string;
}

const CHOICE_LABELS = 'ABCDEF';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function bubble(b: Bubble, label: string): string {
  return (
    `<circle cx="${b.cx}" cy="${b.cy}" r="${b.r}" fill="none" stroke="#000" stroke-width="1.5"/>` +
    `<text x="${b.cx}" y="${b.cy + 4}" class="in">${label}</text>`
  );
}

function text(x: number, y: number, s: string, cls = ''): string {
  return `<text x="${x}" y="${y}"${cls ? ` class="${cls}"` : ''}>${esc(s)}</text>`;
}

/** Places the QR SVG inside the layout's QR box by giving its root element a position and size. */
function placeQr(svg: string, l: SheetLayout): string {
  const { x, y, w, h } = l.qr;
  return svg.replace(/<svg\b/, `<svg x="${x}" y="${y}" width="${w}" height="${h}"`);
}

export function renderSheetHtml(layout: SheetLayout, meta: SheetMeta): string {
  const parts: string[] = [];

  for (const m of layout.markers) {
    parts.push(`<rect class="marker" x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}"/>`);
  }
  parts.push(placeQr(meta.qrSvg, layout));

  parts.push(text(90, 105, meta.title, 'title'));
  parts.push(text(90, 135, meta.subject, 'sub'));
  parts.push(text(90, 170, 'Name: ______________________   Section: __________'));

  const firstId = layout.idBubbles[0][0];
  parts.push(text(firstId.cx - firstId.r, 200, 'Student ID', 'lbl'));
  layout.idBubbles.forEach((col) =>
    col.forEach((b, digit) => parts.push(bubble(b, String(digit)))),
  );

  if (layout.setBubbles.length > 0) {
    const s = layout.setBubbles[0];
    parts.push(text(s.cx - s.r, 200, 'Set', 'lbl'));
    layout.setBubbles.forEach((b, i) => parts.push(bubble(b, 'AB'[i])));
  }

  layout.answerBubbles.forEach((row, item) => {
    const first = row[0];
    parts.push(text(first.cx - first.r - 30, first.cy + 5, `${item + 1}.`, 'num'));
    row.forEach((b, ch) => parts.push(bubble(b, CHOICE_LABELS[ch])));
  });

  return `<!doctype html>
<html><head><meta charset="utf-8"/>
<style>
  @page { size: A4; margin: 0 }
  html, body { margin: 0; padding: 0 }
  svg.page { width: 210mm; height: 297mm; display: block }
  .marker { fill: #000 }
  text { font-family: Arial, Helvetica, sans-serif; font-size: 14px; fill: #000 }
  .title { font-size: 24px; font-weight: bold }
  .sub { font-size: 16px }
  .lbl { font-size: 13px; font-weight: bold }
  .num { font-size: 13px; text-anchor: start }
  .in { font-size: 10px; fill: #aaa; text-anchor: middle }
</style></head>
<body><svg class="page" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PAGE.width} ${PAGE.height}">
${parts.join('\n')}
</svg></body></html>`;
}
