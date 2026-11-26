import { PAGE, type Bubble, type Rect, type SheetLayout } from './layout';
import { planPrint, type PrintPlan } from './printLayout';

export interface SheetMeta {
  title: string;
  subject: string;
  /** SVG markup for the QR code (e.g. from `QRCode.toString(payload, { type: 'svg' })`). */
  qrSvg: string;
}

const CHOICE_LABELS = 'ABCDEF';
const ROWS_PER_COLUMN = 25;

/** Header box (not scanned, so it lives here rather than in the layout). */
const HEADER = { x: 90, y: 80, w: 690, h: 120, split: 560 };

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Empty bubble: nothing printed inside, so only the student's pencil darkens it. */
function bubble(b: Bubble): string {
  return `<circle cx="${b.cx}" cy="${b.cy}" r="${b.r}" fill="none" stroke="#000" stroke-width="1.5"/>`;
}

function rect(r: Rect, cls: string): string {
  return `<rect class="${cls}" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`;
}

function text(x: number, y: number, s: string, cls = ''): string {
  return `<text x="${x}" y="${y}"${cls ? ` class="${cls}"` : ''}>${esc(s)}</text>`;
}

/** Places the QR SVG inside the layout's QR box by giving its root element a position and size. */
function placeQr(svg: string, l: SheetLayout): string {
  const { x, y, w, h } = l.qr;
  return svg.replace(/<svg\b/, `<svg x="${x}" y="${y}" width="${w}" height="${h}"`);
}

function header(): string[] {
  const { x, y, w, h, split } = HEADER;
  const mid = y + h / 2;
  return [
    `<rect class="hdrbox" x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/>`,
    `<line class="hdrline" x1="${x}" y1="${mid}" x2="${x + w}" y2="${mid}"/>`,
    `<line class="hdrline" x1="${split}" y1="${y}" x2="${split}" y2="${y + h}"/>`,
    text(x + 8, y + 16, 'Name', 'hdrlbl'),
    text(split + 8, y + 16, 'Section', 'hdrlbl'),
    text(x + 8, mid + 16, 'Subject', 'hdrlbl'),
    text(split + 8, mid + 16, 'Date', 'hdrlbl'),
  ];
}

function studentId(l: SheetLayout): string[] {
  const parts: string[] = [];
  const first = l.idBubbles[0][0];
  parts.push(text(first.cx - first.r - 22, first.cy - first.r - 40, 'Student ID', 'lbl'));
  for (const col of l.idBubbles) {
    const top = col[0];
    parts.push(
      `<rect class="idbox" x="${top.cx - 13}" y="${top.cy - top.r - 34}" width="26" height="28"/>`,
    );
    col.forEach((b) => parts.push(bubble(b)));
  }
  l.idBubbles[0].forEach((b, digit) =>
    parts.push(text(b.cx - b.r - 8, b.cy + 5, String(digit), 'digit')),
  );
  return parts;
}

function setBlock(l: SheetLayout): string[] {
  if (l.setBubbles.length === 0) return [];
  const s = l.setBubbles[0];
  const parts = [text(s.cx - s.r - 16, s.cy - s.r - 40, 'Set', 'lbl')];
  l.setBubbles.forEach((b, i) => {
    parts.push(bubble(b));
    parts.push(text(b.cx - b.r - 8, b.cy + 5, 'AB'[i], 'setlbl'));
  });
  return parts;
}

function answers(l: SheetLayout): string[] {
  const parts: string[] = [];
  l.columnMarkers.forEach((m, col) => {
    parts.push(rect(m, 'colmark'));
    const firstRow = l.answerBubbles[col * ROWS_PER_COLUMN];
    firstRow.forEach((b, ch) =>
      parts.push(text(b.cx, b.cy - b.r - 8, CHOICE_LABELS[ch], 'colhdr')),
    );
  });
  l.answerBubbles.forEach((row, item) => {
    const first = row[0];
    parts.push(text(first.cx - first.r - 6, first.cy + 5, `${item + 1}`, 'num'));
    row.forEach((b) => parts.push(bubble(b)));
  });
  return parts;
}

type OkPlan = Extract<PrintPlan, { ok: true }>;

/** One page with one or more sheet copies placed per the print plan (default: one A4 sheet). */
export function renderSheetHtml(
  layout: SheetLayout,
  meta: SheetMeta,
  plan: OkPlan = planPrint('a4', 1, layout.config.items) as OkPlan,
): string {
  const parts: string[] = [
    ...layout.markers.map((m) => rect(m, 'marker')),
    ...layout.midMarkers.map((m) => rect(m, 'marker')),
    placeQr(meta.qrSvg, layout),
    text(HEADER.x, 60, meta.title, 'title'),
    text(HEADER.x, 75, meta.subject, 'sub'),
    ...header(),
    ...studentId(layout),
    ...setBlock(layout),
    ...answers(layout),
  ];
  const sheet = parts.join('\n');
  const mm = (n: number) => `${n.toFixed(2)}mm`;
  const copies = plan.slots
    .map(
      (s) =>
        `<svg class="page" style="left: ${mm(s.xMm)}; top: ${mm(s.yMm)}; width: ${mm(s.wMm)}; height: ${mm(s.hMm)}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PAGE.width} ${PAGE.height}">
${sheet}
</svg>`,
    )
    .join('\n');

  return `<!doctype html>
<html><head><meta charset="utf-8"/>
<style>
  @page { size: ${plan.pageWMm}mm ${plan.pageHMm}mm; margin: 0 }
  html, body { margin: 0; padding: 0 }
  body { position: relative; width: ${plan.pageWMm}mm; height: ${plan.pageHMm}mm; overflow: hidden }
  svg.page { position: absolute; display: block }
  .marker, .colmark { fill: #000 }
  .hdrbox { fill: none; stroke: #000; stroke-width: 2.5 }
  .hdrline { stroke: #000; stroke-width: 1.5 }
  .idbox { fill: none; stroke: #000; stroke-width: 1.2 }
  text { font-family: Arial, Helvetica, sans-serif; font-size: 14px; fill: #000 }
  .title { font-size: 20px; font-weight: bold }
  .sub { font-size: 11px; fill: #444 }
  .hdrlbl { font-size: 11px; fill: #444 }
  .lbl { font-size: 13px; font-weight: bold }
  .digit, .setlbl, .num { font-size: 13px; font-weight: bold; text-anchor: end }
  .colhdr { font-size: 13px; font-weight: bold; text-anchor: middle }
</style></head>
<body>
${copies}
</body></html>`;
}
