import { cycleCorners, orderCorners, rotationFromQr } from '../../src/omr/corners';
import { computeLayout, markerCenters } from '../../src/sheet/layout';

const TL = { x: 10, y: 12 };
const TR = { x: 300, y: 8 };
const BR = { x: 310, y: 420 };
const BL = { x: 5, y: 415 };

test('orderCorners sorts shuffled points into TL, TR, BR, BL', () => {
  expect(orderCorners([BR, TL, BL, TR])).toEqual([TL, TR, BR, BL]);
});

test('orderCorners rejects anything but four points', () => {
  expect(() => orderCorners([TL, TR, BR])).toThrow();
});

test.each([
  // QR quadrant in the first warp → how far to rotate the corner assignment
  [{ x: 900, y: 100 }, 0], // top-right: upright
  [{ x: 900, y: 1300 }, 1], // bottom-right
  [{ x: 100, y: 1300 }, 2], // bottom-left: upside down
  [{ x: 100, y: 100 }, 3], // top-left
])('rotationFromQr %j → %i', (qrCenter, shift) => {
  expect(rotationFromQr(qrCenter, 1000, 1414)).toBe(shift);
});

test('upside-down photo: shift 2 puts the true top-left first', () => {
  // Photo of a page rotated 180°: the photo's corners, in photo order, are the page's BR, BL, TL, TR.
  const pageBR = { x: 1, y: 1 };
  const pageBL = { x: 2, y: 2 };
  const pageTL = { x: 3, y: 3 };
  const pageTR = { x: 4, y: 4 };
  expect(cycleCorners([pageBR, pageBL, pageTL, pageTR], 2)).toEqual([
    pageTL,
    pageTR,
    pageBR,
    pageBL,
  ]);
});

test('markerCenters matches the layout markers for any config', () => {
  const l = computeLayout({ examId: 'e', items: 7, choices: 3, idDigits: 4, setsEnabled: true });
  expect(markerCenters()).toEqual(l.markers.map((m) => ({ x: m.x + m.w / 2, y: m.y + m.h / 2 })));
});
