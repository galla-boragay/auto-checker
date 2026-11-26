import { computeLayout, PAGE, type Bubble } from '../sheet/layout';
import type { Sampler } from './readSheet';

/** 8-bit grayscale image of a straightened sheet, `scale` pixels per page unit. */
export interface GrayImage {
  width: number;
  height: number;
  data: Uint8Array;
}

/** Brightness of blank paper and of printed black ink in this photo. */
export interface Levels {
  white: number;
  black: number;
}

const REFERENCE = computeLayout({
  examId: 'levels',
  items: 1,
  choices: 2,
  idDigits: 3,
  setsEnabled: false,
});
const MARKERS = REFERENCE.markers;

function meanOfBox(img: GrayImage, x0: number, y0: number, x1: number, y1: number): number {
  const xa = Math.max(0, Math.floor(x0));
  const ya = Math.max(0, Math.floor(y0));
  const xb = Math.min(img.width, Math.ceil(x1));
  const yb = Math.min(img.height, Math.ceil(y1));
  let sum = 0;
  let n = 0;
  for (let y = ya; y < yb; y++) {
    const row = y * img.width;
    for (let x = xa; x < xb; x++) {
      sum += img.data[row + x];
      n++;
    }
  }
  return n === 0 ? 0 : sum / n;
}

/**
 * White = 90th percentile of a pixel subsample (most of a sheet is paper).
 * Black = mean of the inner half of the four solid corner markers.
 */
export function estimateLevels(img: GrayImage, scale: number): Levels {
  // 90th percentile of a pixel subsample, via a 256-bin histogram (no sorting: fast on 5 MP).
  const step = 7;
  const hist = new Uint32Array(256);
  let n = 0;
  for (let i = 0; i < img.data.length; i += step) {
    hist[img.data[i]]++;
    n++;
  }
  const target = Math.floor(n * 0.9);
  let white = 255;
  for (let v = 0, seen = 0; v < 256; v++) {
    seen += hist[v];
    if (seen > target) {
      white = v;
      break;
    }
  }

  const black =
    MARKERS.reduce((acc, m) => {
      const q = m.w / 4;
      return (
        acc +
        meanOfBox(
          img,
          (m.x + q) * scale,
          (m.y + q) * scale,
          (m.x + m.w - q) * scale,
          (m.y + m.h - q) * scale,
        )
      );
    }, 0) / MARKERS.length;

  // Printed black can be lighter than it should (low toner); assume at most 35% of paper white,
  // so faded markers don't inflate every reading (good prints measured 0.31–0.33).
  return { white, black: Math.min(black, white * MAX_BLACK_REL) };
}

const MAX_BLACK_REL = 0.35;
/** Below this paper-to-ink difference the photo is too dark for reliable readings. */
export const MIN_CONTRAST = 40;

export function hasEnoughContrast(levels: Levels): boolean {
  return levels.white - levels.black >= MIN_CONTRAST;
}

/** p-th percentile of the pixels in a box (subsampled), via a 256-bin histogram. */
function percentileOfBox(
  img: GrayImage,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  p: number,
  step: number,
): number {
  const xa = Math.max(0, Math.floor(x0));
  const ya = Math.max(0, Math.floor(y0));
  const xb = Math.min(img.width, Math.ceil(x1));
  const yb = Math.min(img.height, Math.ceil(y1));
  const hist = new Uint32Array(256);
  let n = 0;
  for (let y = ya; y < yb; y += step) {
    const row = y * img.width;
    for (let x = xa; x < xb; x += step) {
      hist[img.data[row + x]]++;
      n++;
    }
  }
  if (n === 0) return 255;
  const target = Math.floor(n * p);
  for (let v = 0, seen = 0; v < 256; v++) {
    seen += hist[v];
    if (seen > target) return v;
  }
  return 255;
}

/** Half-size of the window (in bubble radii) used to measure the paper right around a bubble. */
const LOCAL_WINDOW_R = 1.6;
/**
 * Percentile taken as "local paper": a shaded bubble covers about a third of the window, and a
 * nearby shadow edge only a sliver, so the 75th percentile lands on this bubble's own paper.
 */
const LOCAL_WHITE_PCT = 0.75;

/**
 * Darkness of a bubble: mean brightness of a square inside the circle (half-side r/2, which keeps
 * the printed outline out), mapped so the paper right around this bubble = 0 and ink = 1.
 * Using local paper brightness keeps shadows across the sheet from looking like pencil marks.
 */
export function makeSampler(img: GrayImage, scale: number, levels: Levels): Sampler {
  const inkRel = levels.black / Math.max(1, levels.white); // ink brightness relative to paper
  return (b: Bubble) => {
    const h = 0.5 * b.r * scale;
    const w = LOCAL_WINDOW_R * b.r * scale;
    const cx = b.cx * scale;
    const cy = b.cy * scale;
    const mean = meanOfBox(img, cx - h, cy - h, cx + h, cy + h);
    const white = percentileOfBox(img, cx - w, cy - w, cx + w, cy + w, LOCAL_WHITE_PCT, 2);
    const range = Math.max(1, white * (1 - inkRel));
    return Math.min(1, Math.max(0, (white - mean) / range));
  };
}

/**
 * A marker's inside must be at most this fraction of paper brightness. Real markers measured
 * 0.31–0.58 on the phone (one faded by low toner); wrong corners on paper/background 0.91–1.03.
 */
const MARKER_MAX_REL_BRIGHTNESS = 0.75;

/**
 * Where the mid-edge markers land if the photo was sideways: the straightening step can't know
 * the rotation until the QR is read, so a 90°-turned sheet puts them at top/bottom middle.
 */
const ROTATED_MIDS = [
  { ...REFERENCE.markers[0], x: PAGE.width / 2 - REFERENCE.markers[0].w / 2 },
  { ...REFERENCE.markers[3], x: PAGE.width / 2 - REFERENCE.markers[3].w / 2 },
];

/**
 * True if, in a straightened sheet, the four corner markers sit where the layout says, and both
 * mid-edge markers are present: left/right middle (upright or upside down) or top/bottom middle
 * (sideways, before the QR fixes the rotation). Catches a wrong corner pick before any answers
 * are read from it.
 */
export function markersAligned(img: GrayImage, scale: number): boolean {
  const white = estimateLevels(img, scale).white;
  const dark = (m: { x: number; y: number; w: number; h: number }) => {
    const q = m.w / 4;
    const mean = meanOfBox(
      img,
      (m.x + q) * scale,
      (m.y + q) * scale,
      (m.x + m.w - q) * scale,
      (m.y + m.h - q) * scale,
    );
    return mean <= white * MARKER_MAX_REL_BRIGHTNESS;
  };
  return (
    REFERENCE.markers.every(dark) && (REFERENCE.midMarkers.every(dark) || ROTATED_MIDS.every(dark))
  );
}
