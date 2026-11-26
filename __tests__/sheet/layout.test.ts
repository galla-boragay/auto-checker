import {
  computeLayout,
  LAYOUT_VERSION,
  PAGE,
  type Rect,
  type SheetConfig,
} from '../../src/sheet/layout';

test('answer grid shape matches config', () => {
  const l = computeLayout({ examId: 'e1', items: 40, choices: 4, idDigits: 3, setsEnabled: true });
  expect(l.answerBubbles).toHaveLength(40);
  expect(l.answerBubbles.every((r) => r.length === 4)).toBe(true);
  expect(l.idBubbles).toHaveLength(3);
  expect(l.idBubbles.every((c) => c.length === 10)).toBe(true);
  expect(l.setBubbles).toHaveLength(2);
});

test('no set bubbles when sets disabled', () => {
  const l = computeLayout({ examId: 'e', items: 10, choices: 4, idDigits: 3, setsEnabled: false });
  expect(l.setBubbles).toEqual([]);
});

test('max config fits page without overlap', () => {
  const l = computeLayout({ examId: 'e', items: 100, choices: 6, idDigits: 4, setsEnabled: true });
  const all = [...l.idBubbles.flat(), ...l.setBubbles, ...l.answerBubbles.flat()];
  for (const b of all) {
    expect(b.cx - b.r).toBeGreaterThan(l.markers[0].x + l.markers[0].w);
    expect(b.cx + b.r).toBeLessThan(l.markers[1].x);
    expect(b.cy - b.r).toBeGreaterThan(l.markers[0].y + l.markers[0].h);
    expect(b.cy + b.r).toBeLessThan(l.markers[3].y);
    const q = l.qr; // bubble must not overlap the QR box
    const overlapsQr =
      b.cx + b.r > q.x && b.cx - b.r < q.x + q.w && b.cy + b.r > q.y && b.cy - b.r < q.y + q.h;
    expect(overlapsQr).toBe(false);
  }
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++)
      expect(Math.hypot(all[i].cx - all[j].cx, all[i].cy - all[j].cy)).toBeGreaterThanOrEqual(
        all[i].r + all[j].r + 6,
      );
});

test.each([
  [0, 4],
  [101, 4],
  [10, 1],
  [10, 7],
])('rejects items=%i choices=%i', (items, choices) => {
  expect(() =>
    computeLayout({ examId: 'e', items, choices, idDigits: 3, setsEnabled: false }),
  ).toThrow(RangeError);
});

test('deterministic', () => {
  const c: SheetConfig = { examId: 'e', items: 50, choices: 5, idDigits: 4, setsEnabled: true };
  expect(computeLayout(c)).toEqual(computeLayout(c));
});

describe('layout v2 (ZipGrade-style ideas)', () => {
  const max = computeLayout({
    examId: 'e',
    items: 100,
    choices: 6,
    idDigits: 4,
    setsEnabled: true,
  });
  const centre = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

  test('is layout version 2', () => expect(LAYOUT_VERSION).toBe(2));

  test('mid-edge markers sit at the vertical middle of both margins', () => {
    expect(max.midMarkers).toHaveLength(2);
    const [left, right] = max.midMarkers;
    expect(centre(left).y).toBeCloseTo(PAGE.height / 2);
    expect(centre(right).y).toBeCloseTo(PAGE.height / 2);
    expect(left.x).toBe(max.markers[0].x);
    expect(right.x).toBe(max.markers[1].x);
    expect(left.w).toBe(max.markers[0].w);
  });

  test('one column marker per used answer column, above-left of its first bubble', () => {
    const thirty = computeLayout({
      examId: 'e',
      items: 30,
      choices: 4,
      idDigits: 3,
      setsEnabled: false,
    });
    expect(thirty.columnMarkers).toHaveLength(2);
    expect(max.columnMarkers).toHaveLength(4);
    max.columnMarkers.forEach((m, col) => {
      const first = max.answerBubbles[col * 25][0];
      expect(m.y + m.h).toBeLessThan(first.cy - first.r);
      expect(m.x + m.w).toBeLessThan(first.cx - first.r);
      expect(m.w).toBeLessThan(max.markers[0].w / 2); // too small to be mistaken for a corner
    });
  });

  test('answer rows come in blocks of 10', () => {
    const cy = (i: number) => max.answerBubbles[i][0].cy;
    expect(cy(10) - cy(9)).toBeGreaterThan(cy(9) - cy(8));
    expect(cy(20) - cy(19)).toBeGreaterThan(cy(19) - cy(18));
  });

  test('no bubble overlaps any marker, column marker or the QR (max config)', () => {
    const rects = [...max.markers, ...max.midMarkers, ...max.columnMarkers, max.qr];
    const bubbles = [...max.idBubbles.flat(), ...max.setBubbles, ...max.answerBubbles.flat()];
    for (const b of bubbles)
      for (const r of rects) {
        const overlaps =
          b.cx + b.r > r.x && b.cx - b.r < r.x + r.w && b.cy + b.r > r.y && b.cy - b.r < r.y + r.h;
        expect(overlaps).toBe(false);
      }
  });
});
