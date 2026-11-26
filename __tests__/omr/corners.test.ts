import {
  cycleCorners,
  orderCorners,
  pickMarkerQuad,
  qrInPlace,
  rankMarkerQuads,
  rotationFromQr,
} from '../../src/omr/corners';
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

describe('pickMarkerQuad', () => {
  const blob = (x: number, y: number, area: number) => ({ c: { x, y }, area });
  const sheet = [
    blob(100, 100, 3600),
    blob(1000, 120, 3500),
    blob(1020, 1420, 3300),
    blob(80, 1400, 3400),
  ];

  test('exactly 4 sheet markers → returned in TL, TR, BR, BL order', () => {
    expect(pickMarkerQuad([sheet[2], sheet[0], sheet[3], sheet[1]])).toEqual(sheet.map((b) => b.c));
  });

  test('ignores noise and a smaller sheet shown on a screen behind it', () => {
    const screen = [
      blob(1500, 200, 400),
      blob(1700, 200, 400),
      blob(1700, 490, 400),
      blob(1500, 490, 400),
    ];
    const noise = [blob(500, 700, 150), blob(600, 300, 120), blob(900, 900, 180)];
    expect(pickMarkerQuad([...noise, ...screen, ...sheet])).toEqual(sheet.map((b) => b.c));
  });

  test('3 markers → null', () => {
    expect(pickMarkerQuad(sheet.slice(0, 3))).toBeNull();
  });

  test('square arrangement (wrong aspect for a sheet) → null', () => {
    expect(
      pickMarkerQuad([
        blob(0, 0, 900),
        blob(1000, 0, 900),
        blob(1000, 1000, 900),
        blob(0, 1000, 900),
      ]),
    ).toBeNull();
  });

  test('sheet photographed sideways (landscape) → accepted', () => {
    const q = [blob(0, 0, 900), blob(1400, 0, 900), blob(1400, 950, 900), blob(0, 950, 900)];
    expect(pickMarkerQuad(q)).toEqual(q.map((b) => b.c));
  });

  test('wildly different blob sizes → null', () => {
    expect(
      pickMarkerQuad([
        blob(100, 100, 3600),
        blob(1000, 120, 300),
        blob(1020, 1420, 3300),
        blob(80, 1400, 3400),
      ]),
    ).toBeNull();
  });

  test('non-convex / degenerate arrangement → null', () => {
    expect(
      pickMarkerQuad([blob(0, 0, 900), blob(900, 0, 900), blob(0, 1400, 900), blob(300, 400, 900)]),
    ).toBeNull();
  });
});

describe('marker size must fit the quad (phone test #6 regression)', () => {
  const blob = (x: number, y: number, area: number) => ({ c: { x, y }, area });
  // Real sheet: corners ~920 apart across, marker side ≈ 920 × 40/900 ≈ 41px → area ≈ 1700.
  const real = [
    blob(100, 100, 1700),
    blob(1000, 120, 1700),
    blob(1020, 1420, 1700),
    blob(80, 1400, 1700),
  ];
  // Two same-sized dark spots in the background, far right: with the real left markers they form
  // a bigger, sideways "sheet" — the quad that was wrongly picked on the phone.
  const background = [blob(1900, 130, 1700), blob(1930, 1450, 1700)];

  test('prefers the quad whose marker sizes fit its corner spacing', () => {
    expect(pickMarkerQuad([...background, ...real])).toEqual(real.map((b) => b.c));
  });

  test('rankMarkerQuads lists alternatives after the best, best first', () => {
    const ranked = rankMarkerQuads([...background, ...real]);
    expect(ranked[0]).toEqual(real.map((b) => b.c));
    expect(ranked.length).toBeGreaterThan(1);
  });

  test('markers far too small for the quad are rejected', () => {
    const tiny = real.map((b) => ({ ...b, area: 100 })); // side 10px vs expected ~41px
    expect(pickMarkerQuad(tiny)).toBeNull();
  });
});

describe('qrInPlace: after straightening, the QR must sit where the layout prints it (review finding 3)', () => {
  const S = 2; // pixels per page unit in the straightened image
  const q = computeLayout({
    examId: 'e',
    items: 10,
    choices: 4,
    idDigits: 3,
    setsEnabled: false,
  }).qr;
  const box = (dx: number, dy: number, k = 1) => {
    const cx = (q.x + q.w / 2 + dx) * S;
    const cy = (q.y + q.h / 2 + dy) * S;
    const half = (q.w / 2) * k * S;
    return { left: cx - half, right: cx + half, top: cy - half, bottom: cy + half };
  };
  test('exactly in place → true', () => expect(qrInPlace(box(0, 0), S)).toBe(true));
  test('a few units off (photo noise) → true', () => expect(qrInPlace(box(8, -6), S)).toBe(true));
  test('shifted by a third of its size → false', () =>
    expect(qrInPlace(box(40, 0), S)).toBe(false));
  test('squeezed sheet: QR a fifth smaller → false', () =>
    expect(qrInPlace(box(0, 0, 0.8), S)).toBe(false));
  test('stretched: QR a fifth bigger → false', () =>
    expect(qrInPlace(box(0, 0, 1.2), S)).toBe(false));
});
