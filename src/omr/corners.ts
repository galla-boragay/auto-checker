import { computeLayout, MARKER_SIZE, markerCenters } from '../sheet/layout';

export interface Pt {
  x: number;
  y: number;
}

/** Orders four marker centres found in a photo as TL, TR, BR, BL (as they appear in the photo). */
export function orderCorners(points: Pt[]): [Pt, Pt, Pt, Pt] {
  if (points.length !== 4) throw new Error(`expected 4 corner points, got ${points.length}`);
  const bySum = [...points].sort((a, b) => a.x + a.y - (b.x + b.y));
  const byDiff = [...points].sort((a, b) => a.y - a.x - (b.y - b.x));
  return [bySum[0], byDiff[0], bySum[3], byDiff[3]];
}

/**
 * After a first warp, the QR code (printed near the page's top-right) lands in one quadrant.
 * Returns how many places to shift the corner assignment so the page comes out upright.
 */
export function rotationFromQr(qrCenter: Pt, width: number, height: number): number {
  const right = qrCenter.x >= width / 2;
  const bottom = qrCenter.y >= height / 2;
  // Quadrant index in TL, TR, BR, BL order.
  const quadrant = bottom ? (right ? 2 : 3) : right ? 1 : 0;
  return (quadrant + 3) % 4; // the QR sits one corner after the page's TL
}

export function cycleCorners<T>(corners: [T, T, T, T], shift: number): [T, T, T, T] {
  const at = (i: number) => corners[(i + shift) % 4];
  return [at(0), at(1), at(2), at(3)];
}

export interface MarkerCandidate {
  c: Pt;
  area: number;
}

/** Marker-centre aspect of a printed sheet is 1314/900 ≈ 1.46; allow for perspective. */
const MIN_ASPECT = 1.15;
const MAX_ASPECT = 2.0;
const MAX_AREA_RATIO = 3;
const MAX_CANDIDATES = 12;

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

function isConvex(q: [Pt, Pt, Pt, Pt]): boolean {
  const signs = q.map((p, i) => Math.sign(cross(p, q[(i + 1) % 4], q[(i + 2) % 4])));
  return signs.every((s) => s !== 0 && s === signs[0]);
}

function quadArea(q: [Pt, Pt, Pt, Pt]): number {
  let s = 0;
  for (let i = 0; i < 4; i++) s += q[i].x * q[(i + 1) % 4].y - q[(i + 1) % 4].x * q[i].y;
  return Math.abs(s) / 2;
}

function sheetShaped(q: [Pt, Pt, Pt, Pt]): boolean {
  const [tl, tr, br, bl] = q;
  const across = (dist(tl, tr) + dist(bl, br)) / 2;
  const down = (dist(tl, bl) + dist(tr, br)) / 2;
  if (across === 0 || down === 0) return false;
  const r = down / across;
  return (r >= MIN_ASPECT && r <= MAX_ASPECT) || (1 / r >= MIN_ASPECT && 1 / r <= MAX_ASPECT);
}

/**
 * Marker side relative to the shorter marker-centre spacing (40 / 900 on the printed page).
 * Lets us check that four blobs are the right size for how far apart they are.
 */
const SIDE_PER_SPACING =
  MARKER_SIZE /
  Math.min(
    markerCenters()[1].x - markerCenters()[0].x,
    markerCenters()[3].y - markerCenters()[0].y,
  );
/** Allowed blob-side / expected-side range (perspective and blur make markers look bigger or smaller). */
const MIN_SIZE_FIT = 0.5;
const MAX_SIZE_FIT = 2;

/** How badly the blob sizes fit the quad: 0 = perfect; null if any blob is far off. */
function sizeMisfit(q: [Pt, Pt, Pt, Pt], areas: number[]): number | null {
  const [tl, tr, br, bl] = q;
  const across = (dist(tl, tr) + dist(bl, br)) / 2;
  const down = (dist(tl, bl) + dist(tr, br)) / 2;
  const expected = Math.min(across, down) * SIDE_PER_SPACING;
  let misfit = 0;
  for (const a of areas) {
    const r = Math.sqrt(a) / expected;
    if (r < MIN_SIZE_FIT || r > MAX_SIZE_FIT) return null;
    misfit += Math.abs(Math.log(r));
  }
  return misfit;
}

/**
 * All plausible sets of four corner markers, best first. A set must have similar blob sizes,
 * form a convex sheet-shaped quad, and have blobs the right size for their spacing. Ranked by
 * size fit combined with quad area (bigger = more likely the real sheet). The caller can fall back to later entries if the
 * best one doesn't check out (e.g. no QR code where it should be).
 */
export function rankMarkerQuads(cands: MarkerCandidate[]): [Pt, Pt, Pt, Pt][] {
  const top = [...cands].sort((a, b) => b.area - a.area).slice(0, MAX_CANDIDATES);
  const ranked: { q: [Pt, Pt, Pt, Pt]; misfit: number; area: number }[] = [];
  const n = top.length;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      for (let c = b + 1; c < n; c++)
        for (let d = c + 1; d < n; d++) {
          const set = [top[a], top[b], top[c], top[d]];
          const areas = set.map((s) => s.area);
          if (Math.max(...areas) / Math.min(...areas) > MAX_AREA_RATIO) continue;
          const q = orderCorners(set.map((s) => s.c));
          if (new Set(q).size !== 4 || !isConvex(q) || !sheetShaped(q)) continue;
          const misfit = sizeMisfit(q, areas);
          if (misfit === null) continue;
          ranked.push({ q, misfit, area: quadArea(q) });
        }
  // Score = size misfit + how much smaller than the biggest valid quad (log scale).
  // Size fit beats background spots that make a bigger "sheet"; the area term beats small clutter.
  const biggest = Math.max(0, ...ranked.map((r) => r.area));
  const score = (r: (typeof ranked)[number]) => r.misfit + Math.log(biggest / r.area);
  ranked.sort((x, y) => score(x) - score(y));
  return ranked.map((r) => r.q);
}

/** The best set from {@link rankMarkerQuads}, or null if none fits. */
export function pickMarkerQuad(cands: MarkerCandidate[]): [Pt, Pt, Pt, Pt] | null {
  return rankMarkerQuads(cands)[0] ?? null;
}

/** The QR box as a barcode scanner reports it, in straightened-image pixels. */
export interface PixelBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Allowed QR centre offset, as a fraction of its printed size. */
const QR_MAX_OFFSET = 0.2;
/** Allowed QR side ratio (found / printed): squeezed or stretched warps fall outside. */
const QR_MIN_SIZE = 0.88;
const QR_MAX_SIZE = 1.14;
const QR_RECT = computeLayout({
  examId: 'qr',
  items: 1,
  choices: 2,
  idDigits: 3,
  setsEnabled: false,
}).qr;

/**
 * True if, in the final straightened image, the QR sits where the layout prints it, at the
 * printed size. Guards against a warp built from the wrong four squares (e.g. an uncut 2-per-page
 * sheet) that would shift every bubble while still looking aligned at the corners.
 */
export function qrInPlace(box: PixelBox, scale: number): boolean {
  const cx = (box.left + box.right) / 2 / scale;
  const cy = (box.top + box.bottom) / 2 / scale;
  const side = (box.right - box.left + (box.bottom - box.top)) / 2 / scale;
  const ex = QR_RECT.x + QR_RECT.w / 2;
  const ey = QR_RECT.y + QR_RECT.h / 2;
  const ratio = side / QR_RECT.w;
  return (
    Math.abs(cx - ex) <= QR_MAX_OFFSET * QR_RECT.w &&
    Math.abs(cy - ey) <= QR_MAX_OFFSET * QR_RECT.h &&
    ratio >= QR_MIN_SIZE &&
    ratio <= QR_MAX_SIZE
  );
}
