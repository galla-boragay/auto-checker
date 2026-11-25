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
