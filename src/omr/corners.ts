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
const MAX_CANDIDATES = 8;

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
 * Chooses the four candidates that most plausibly are this sheet's corner markers:
 * similar sizes, a convex sheet-shaped quad, and the largest such quad (the real sheet is
 * nearer the camera than, say, the same PDF on a screen behind it). Null if none fits.
 */
export function pickMarkerQuad(cands: MarkerCandidate[]): [Pt, Pt, Pt, Pt] | null {
  const top = [...cands].sort((a, b) => b.area - a.area).slice(0, MAX_CANDIDATES);
  let best: [Pt, Pt, Pt, Pt] | null = null;
  let bestArea = 0;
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
          const area = quadArea(q);
          if (area > bestArea) {
            best = q;
            bestArea = area;
          }
        }
  return best;
}
