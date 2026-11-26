import { computeLayout, type Bubble } from '../sheet/layout';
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
/** Corner and mid-edge markers: all must land in place after straightening. */
const ALL_MARKERS = [...REFERENCE.markers, ...REFERENCE.midMarkers];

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
  const step = 7;
  const samples: number[] = [];
  for (let i = 0; i < img.data.length; i += step) samples.push(img.data[i]);
  samples.sort((a, b) => a - b);
  const white = samples[Math.floor(samples.length * 0.9)];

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

  return { white, black };
}

/**
 * Darkness of a bubble: mean brightness of a square inside the circle (half-side r/2, which keeps
 * the printed outline out), mapped so paper = 0 and marker ink = 1.
 */
export function makeSampler(img: GrayImage, scale: number, levels: Levels): Sampler {
  const range = Math.max(1, levels.white - levels.black);
  return (b: Bubble) => {
    const h = 0.5 * b.r * scale;
    const cx = b.cx * scale;
    const cy = b.cy * scale;
    const mean = meanOfBox(img, cx - h, cy - h, cx + h, cy + h);
    return Math.min(1, Math.max(0, (levels.white - mean) / range));
  };
}

/**
 * A marker's inside must be at most this fraction of paper brightness. Real markers measured
 * 0.31–0.58 on the phone (one faded by low toner); wrong corners on paper/background 0.91–1.03.
 */
const MARKER_MAX_REL_BRIGHTNESS = 0.75;

/**
 * True if, in a straightened sheet, all four corner markers sit where the layout says they should.
 * Catches a wrong corner pick (e.g. a background spot) before any answers are read from it.
 */
export function markersAligned(img: GrayImage, scale: number): boolean {
  const white = estimateLevels(img, scale).white;
  return ALL_MARKERS.every((m) => {
    const q = m.w / 4;
    const mean = meanOfBox(
      img,
      (m.x + q) * scale,
      (m.y + q) * scale,
      (m.x + m.w - q) * scale,
      (m.y + m.h - q) * scale,
    );
    return mean <= white * MARKER_MAX_REL_BRIGHTNESS;
  });
}
