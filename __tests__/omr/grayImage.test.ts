import {
  estimateLevels,
  makeSampler,
  markersAligned,
  hasEnoughContrast,
  type GrayImage,
} from '../../src/omr/grayImage';
import { computeLayout, PAGE, type Bubble } from '../../src/sheet/layout';

const SCALE = 0.5;
const layout = computeLayout({
  examId: 'e',
  items: 4,
  choices: 4,
  idDigits: 3,
  setsEnabled: false,
});

/** A straightened sheet: paper at `paper`, solid markers at `ink`, chosen bubbles filled with `pencil`. */
function sheet(paper: number, ink: number, pencil: number, filled: Bubble[]): GrayImage {
  const width = Math.round(PAGE.width * SCALE);
  const height = Math.round(PAGE.height * SCALE);
  const data = new Uint8Array(width * height).fill(paper);
  const paint = (x0: number, y0: number, x1: number, y1: number, v: number) => {
    for (let y = Math.floor(y0 * SCALE); y < Math.ceil(y1 * SCALE); y++)
      for (let x = Math.floor(x0 * SCALE); x < Math.ceil(x1 * SCALE); x++) data[y * width + x] = v;
  };
  for (const m of [...layout.markers, ...layout.midMarkers])
    paint(m.x, m.y, m.x + m.w, m.y + m.h, ink);
  for (const b of filled) paint(b.cx - b.r, b.cy - b.r, b.cx + b.r, b.cy + b.r, pencil);
  return { width, height, data };
}

test('estimateLevels finds paper white and marker black', () => {
  const levels = estimateLevels(sheet(230, 20, 60, []), SCALE);
  expect(levels.white).toBeCloseTo(230, 0);
  expect(levels.black).toBeCloseTo(20, 0);
});

test('sampler: shaded bubble is dark, blank bubble is ~0', () => {
  const shaded = layout.answerBubbles[0][2];
  const blank = layout.answerBubbles[0][1];
  const img = sheet(230, 20, 60, [shaded]);
  const sample = makeSampler(img, SCALE, estimateLevels(img, SCALE));
  expect(sample(shaded)).toBeCloseTo((230 - 60) / (230 - 20), 2);
  expect(sample(blank)).toBeCloseTo(0, 2);
});

test('sampler is lighting-independent: same marks in dim light read the same', () => {
  const shaded = layout.answerBubbles[1][0];
  // Same pencil mark, whole scene ~40% darker: paper, ink and graphite all scale together.
  const bright = sheet(240, 20, 70, [shaded]);
  const dim = sheet(150, 15, 46, [shaded]);
  const sb = makeSampler(bright, SCALE, estimateLevels(bright, SCALE))(shaded);
  const sd = makeSampler(dim, SCALE, estimateLevels(dim, SCALE))(shaded);
  expect(sb).toBeGreaterThan(0.75);
  expect(Math.abs(sb - sd)).toBeLessThan(0.02);
});

test('sampler clamps to 0..1', () => {
  const img = sheet(200, 20, 0, [layout.answerBubbles[2][0]]);
  const sample = makeSampler(img, SCALE, { white: 180, black: 40 });
  expect(sample(layout.answerBubbles[2][0])).toBe(1);
  expect(sample(layout.answerBubbles[2][1])).toBe(0);
});

describe('markersAligned: did straightening put all 4 black squares in the corners?', () => {
  test('correctly straightened sheet → true', () => {
    expect(markersAligned(sheet(230, 20, 60, []), SCALE)).toBe(true);
  });

  test('dim but correct sheet → true', () => {
    expect(markersAligned(sheet(140, 25, 40, []), SCALE)).toBe(true);
  });

  test('faded corner square (low toner / glare: 58% of paper) → still true (phone test #8)', () => {
    const img = sheet(203, 65, 60, []);
    const m = layout.markers[2];
    for (let y = Math.floor(m.y * SCALE); y < Math.ceil((m.y + m.h) * SCALE); y++)
      for (let x = Math.floor(m.x * SCALE); x < Math.ceil((m.x + m.w) * SCALE); x++)
        img.data[y * img.width + x] = 117;
    expect(markersAligned(img, SCALE)).toBe(true);
  });

  test('corner landed on near-white background (91% of paper) → false', () => {
    const img = sheet(203, 65, 60, []);
    const m = layout.markers[2];
    for (let y = Math.floor(m.y * SCALE); y < Math.ceil((m.y + m.h) * SCALE); y++)
      for (let x = Math.floor(m.x * SCALE); x < Math.ceil((m.x + m.w) * SCALE); x++)
        img.data[y * img.width + x] = 185;
    expect(markersAligned(img, SCALE)).toBe(false);
  });

  test('sheet photographed sideways: before the QR fixes rotation, mid markers sit top/bottom → true (phone test #9)', () => {
    const img = sheet(230, 20, 60, []);
    const paintBox = (x0: number, y0: number, v: number) => {
      for (let y = Math.floor(y0 * SCALE); y < Math.ceil((y0 + 40) * SCALE); y++)
        for (let x = Math.floor(x0 * SCALE); x < Math.ceil((x0 + 40) * SCALE); x++)
          img.data[y * img.width + x] = v;
    };
    for (const m of layout.midMarkers) paintBox(m.x, m.y, 230); // not at left/right middle...
    paintBox(PAGE.width / 2 - 20, layout.markers[0].y, 20); // ...but at top middle
    paintBox(PAGE.width / 2 - 20, layout.markers[3].y, 20); // and bottom middle
    expect(markersAligned(img, SCALE)).toBe(true);
  });

  test('a mid-edge marker landed on paper (e.g. half-sheet warp) → false', () => {
    const img = sheet(230, 20, 60, []);
    const m = layout.midMarkers[1];
    for (let y = Math.floor(m.y * SCALE); y < Math.ceil((m.y + m.h) * SCALE); y++)
      for (let x = Math.floor(m.x * SCALE); x < Math.ceil((m.x + m.w) * SCALE); x++)
        img.data[y * img.width + x] = 230;
    expect(markersAligned(img, SCALE)).toBe(false);
  });

  test('one corner landed on blank paper (wrong corner picked) → false', () => {
    const img = sheet(230, 20, 60, []);
    const m = layout.markers[0];
    for (let y = Math.floor(m.y * SCALE); y < Math.ceil((m.y + m.h) * SCALE); y++)
      for (let x = Math.floor(m.x * SCALE); x < Math.ceil((m.x + m.w) * SCALE); x++)
        img.data[y * img.width + x] = 230;
    expect(markersAligned(img, SCALE)).toBe(false);
  });
});

describe('shadows, faded ink and dark photos (review finding 2)', () => {
  /** Darkens a rectangle in page units by factor f (a shadow). */
  function shade(img: GrayImage, x0: number, y0: number, x1: number, y1: number, f: number) {
    for (let y = Math.floor(y0 * SCALE); y < Math.ceil(y1 * SCALE); y++)
      for (let x = Math.floor(x0 * SCALE); x < Math.ceil(x1 * SCALE); x++)
        img.data[y * img.width + x] = Math.round(img.data[y * img.width + x] * f);
  }

  test('blank bubbles inside a shadow still read as blank', () => {
    const row = layout.answerBubbles[1];
    const img = sheet(230, 20, 60, []);
    shade(img, 0, row[0].cy - 40, PAGE.width, row[0].cy + 40, 0.6);
    const sample = makeSampler(img, SCALE, estimateLevels(img, SCALE));
    for (const b of row) expect(sample(b)).toBeLessThan(0.15);
  });

  test('shadow edge between two bubbles of a row: the shadowed blank one stays blank', () => {
    const row = layout.answerBubbles[1];
    const img = sheet(230, 20, 60, []);
    const edgeX = (row[1].cx + row[2].cx) / 2; // bubbles C, D in shadow; A, B lit
    shade(img, edgeX, row[0].cy - 40, PAGE.width, row[0].cy + 40, 0.6);
    const sample = makeSampler(img, SCALE, estimateLevels(img, SCALE));
    expect(sample(row[2])).toBeLessThan(0.2);
    expect(sample(row[3])).toBeLessThan(0.2);
  });

  test('a shaded bubble inside a shadow still reads as shaded', () => {
    const row = layout.answerBubbles[1];
    const img = sheet(230, 20, 60, [row[2]]);
    shade(img, 0, row[0].cy - 40, PAGE.width, row[0].cy + 40, 0.6);
    const sample = makeSampler(img, SCALE, estimateLevels(img, SCALE));
    expect(sample(row[2])).toBeGreaterThan(0.6);
  });

  test('faded corner markers (low toner) do not inflate readings', () => {
    const erased = layout.answerBubbles[2][0];
    const normal = sheet(230, 75, 185, [erased]); // markers at 0.33 of white
    const faded = sheet(230, 133, 185, [erased]); // markers at 0.58 of white
    const sn = makeSampler(normal, SCALE, estimateLevels(normal, SCALE))(erased);
    const sf = makeSampler(faded, SCALE, estimateLevels(faded, SCALE))(erased);
    expect(Math.abs(sf - sn)).toBeLessThan(0.03);
  });

  test('a very dark, low-contrast photo is refused', () => {
    expect(hasEnoughContrast(estimateLevels(sheet(40, 25, 30, []), SCALE))).toBe(false);
    expect(hasEnoughContrast(estimateLevels(sheet(200, 60, 90, []), SCALE))).toBe(true);
  });
});
