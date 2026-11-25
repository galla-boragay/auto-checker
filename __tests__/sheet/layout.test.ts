import { computeLayout, type SheetConfig } from '../../src/sheet/layout';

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
