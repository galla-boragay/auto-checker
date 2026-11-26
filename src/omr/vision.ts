/**
 * On-device image pipeline: photo → find corner markers → straighten → read QR → darkness sampler.
 * Thin native glue; the decisions live in pure, unit-tested modules (corners, grayImage, readSheet).
 * Verified on a real phone (Task 7/8), not in Jest.
 */
import { File, Paths } from 'expo-file-system';
import {
  AdaptiveThresholdTypes,
  BorderTypes,
  ColorConversionCodes,
  ContourApproximationModes,
  DataTypes,
  DecompTypes,
  InterpolationFlags,
  Mat,
  OpenCV,
  Point2f,
  Point2fVector,
  PointVector,
  PointVectorOfVectors,
  Rect,
  RetrievalModes,
  Scalar,
  Size,
  ThresholdTypes,
} from 'react-native-fast-opencv';
import { loadImage } from 'react-native-nitro-image';
import { createBarcodeScanner } from 'react-native-vision-camera-barcode-scanner';

import { markerCenters, PAGE } from '../sheet/layout';
import {
  cycleCorners,
  qrInPlace,
  rankMarkerQuads,
  rotationFromQr,
  type PixelBox,
  type MarkerCandidate,
  type Pt,
} from './corners';
import { dumpDetection, type ExaminedContour } from './debugDump';
import { estimateLevels, hasEnoughContrast, makeSampler, markersAligned } from './grayImage';
import type { Sampler } from './readSheet';

/** Pixels per page unit in the straightened image (2000 x 2828 px). */
export const WARP_SCALE = 2;
const W = PAGE.width * WARP_SCALE;
const H = PAGE.height * WARP_SCALE;

export interface VisionResult {
  ok: true;
  sample: Sampler;
  /** Raw QR text, or null if no QR code could be read (caller must ask for a rescan). */
  qrText: string | null;
  warpedImageUri: string;
}
export type VisionFailure =
  | {
      ok: false;
      reason: 'markers-not-found';
      /** marker-like squares seen, 0–4 */ found: number;
      /** what the detector saw, for prototype tuning */ debug: string;
    }
  | { ok: false; reason: 'image-unreadable' }
  | { ok: false; reason: 'too-dark' };

let scanner: ReturnType<typeof createBarcodeScanner> | null = null;
const qrScanner = () => (scanner ??= createBarcodeScanner({ barcodeFormats: ['qr-code'] }));

const emptyMat = (rows: number, cols: number) => Mat.create(rows, cols, DataTypes.CV_8U);
const odd = (n: number) => (Math.round(n) % 2 === 0 ? Math.round(n) + 1 : Math.round(n));

/** Solid, roughly square blobs big enough to be a corner marker. */
function findMarkerCandidates(gray: Mat): {
  found: MarkerCandidate[];
  bin: Mat;
  examined: ExaminedContour[];
} {
  const minDim = Math.min(gray.rows, gray.cols);

  const blurred = emptyMat(gray.rows, gray.cols);
  OpenCV.GaussianBlur(gray, blurred, Size.create(5, 5), 0);
  const bin = emptyMat(gray.rows, gray.cols);
  OpenCV.adaptiveThreshold(
    blurred,
    bin,
    255,
    AdaptiveThresholdTypes.ADAPTIVE_THRESH_GAUSSIAN_C,
    ThresholdTypes.THRESH_BINARY_INV,
    odd(minDim / 8), // block larger than a marker, so its inside stays dark
    15,
  );
  blurred.release();

  const contours = PointVectorOfVectors.create();
  OpenCV.findContours(
    bin,
    contours,
    // LIST, not EXTERNAL: markers sit inside the paper, which is a hole in the background blob.
    RetrievalModes.RETR_LIST,
    ContourApproximationModes.CHAIN_APPROX_SIMPLE,
  );

  const maxDim = Math.max(gray.rows, gray.cols);
  const minArea = (minDim * 0.015) ** 2;
  // A marker is 4% of the sheet's width, and the sheet is smaller than the photo.
  const maxArea = (maxDim * 0.08) ** 2;
  const stats = { contours: 0, small: 0, big: 0, notQuad: 0, aspect: 0, notSolid: 0 };
  const found: MarkerCandidate[] = [];
  const fills: number[] = [];
  const examined: ExaminedContour[] = [];
  for (const contour of contours.getAll()) {
    stats.contours++;
    const area = OpenCV.contourArea(contour).value;
    if (area < minArea) {
      stats.small++;
      continue;
    }
    const r = OpenCV.boundingRect(contour);
    const note = (verdict: ExaminedContour['verdict']) =>
      examined.push({ verdict, x: r.x, y: r.y, w: r.width, h: r.height });
    if (area > maxArea) {
      stats.big++;
      note('big');
      continue;
    }

    const approx = PointVector.create();
    OpenCV.approxPolyDP(contour, approx, 0.04 * OpenCV.arcLength(contour, true).value, true);
    const vertices = approx.getAll();
    approx.release();
    if (vertices.length !== 4) {
      stats.notQuad++;
      note('notQuad');
      continue;
    }

    // Loose: a square seen in perspective or tilted still has a near-square bounding box.
    const aspect = r.width / r.height;
    if (aspect < 0.5 || aspect > 2) {
      stats.aspect++;
      note('aspect');
      continue;
    }

    // Solid fill, measured against the contour's own area so it holds at any tilt.
    // A solid marker is ≈1; QR finder patterns (rings) and outlined boxes are well below.
    const roi = emptyMat(r.height, r.width);
    OpenCV.crop(bin, roi, Rect.create(r.x, r.y, r.width, r.height));
    const fill = OpenCV.countNonZero(roi).value / area;
    roi.release();
    if (fill < 0.85) {
      stats.notSolid++;
      note('notSolid');
      continue;
    }

    const c = {
      x: vertices.reduce((s, p) => s + p.x, 0) / 4,
      y: vertices.reduce((s, p) => s + p.y, 0) / 4,
    };
    found.push({ c, area });
    fills.push(fill);
    note('kept');
  }
  contours.release();

  // Diagnostics for prototype tuning: shown on screen when no sheet is found.
  const pct = (v: number, of: number) => Math.round((v / of) * 100);
  const list = found
    .map((f, i) => ({ ...f, fill: fills[i] }))
    .sort((a, b) => b.area - a.area)
    .slice(0, 10)
    .map(
      (f) =>
        `(${pct(f.c.x, gray.cols)}%,${pct(f.c.y, gray.rows)}%) a=${Math.round(Math.sqrt(f.area))}px f=${f.fill.toFixed(2)}`,
    )
    .join(' ');
  lastDebug =
    `img ${gray.cols}x${gray.rows} contours=${stats.contours} small=${stats.small} big=${stats.big} ` +
    `notQuad=${stats.notQuad} aspect=${stats.aspect} notSolid=${stats.notSolid} ` +
    `kept=${found.length}: ${list}`;
  return { found, bin, examined };
}

let lastDebug = '';

/**
 * Builds a Point2fVector by pushing points one at a time.
 * Workaround: in react-native-fast-opencv 1.0.1, `Point2fVector.create(points)` ignores its
 * argument and returns an empty vector (cpp/structures/point2fVector/Point2fVectorFactory.cpp).
 */
function toPoint2fVector(points: Pt[]): Point2fVector {
  const v = Point2fVector.create();
  for (const p of points) v.push(Point2f.create(p.x, p.y));
  return v;
}

function warp(gray: Mat, corners: [Pt, Pt, Pt, Pt]): Mat {
  const src = toPoint2fVector(corners);
  const dst = toPoint2fVector(
    markerCenters().map((p) => ({ x: p.x * WARP_SCALE, y: p.y * WARP_SCALE })),
  );
  if (src.length !== 4 || dst.length !== 4) {
    throw new Error(`warp needs 4 corner points, got ${src.length} and ${dst.length}`);
  }
  const m = OpenCV.getPerspectiveTransform(src, dst, DecompTypes.DECOMP_LU);
  const out = emptyMat(H, W);
  OpenCV.warpPerspective(
    gray,
    out,
    m,
    Size.create(W, H),
    InterpolationFlags.INTER_LINEAR,
    BorderTypes.BORDER_CONSTANT,
    Scalar.create(255),
  );
  src.release();
  dst.release();
  m.release();
  return out;
}

const toPath = (uri: string) => uri.replace(/^file:\/\//, '');

async function saveAndReadQr(
  img: Mat,
  path: string,
): Promise<{ text: string; center: Pt; box: PixelBox } | null> {
  img.saveToFile(path, 'jpeg', 0.92);
  const image = await loadImage({ filePath: path });
  const codes = await qrScanner().scanCodesInImageAsync(image);
  const qr = codes.find((c) => c.format === 'qr-code' && c.rawValue);
  if (!qr || !qr.rawValue) return null;
  const b = qr.boundingBox;
  return {
    text: qr.rawValue,
    center: { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 },
    box: { left: b.left, top: b.top, right: b.right, bottom: b.bottom },
  };
}

/** Which pipeline step is running, so a native error can say where it happened. */
let stage = '';

/** `photoPath` is a plain file path or file:// URI of a captured photo. */
export async function processPhoto(photoPath: string): Promise<VisionResult | VisionFailure> {
  stage = 'load photo';
  try {
    return await runPipeline(photoPath);
  } catch (e) {
    console.log('@@ERR', stage, String(e), e instanceof Error ? e.stack : '');
    throw new Error(`[${stage}] ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** Longest side of the small copy used to find the corner squares (speed). */
const DETECT_MAX_SIDE = 1000;

async function runPipeline(photoPath: string): Promise<VisionResult | VisionFailure> {
  const t0 = Date.now();
  const times: string[] = [];
  const lap = (label: string) => times.push(`${label}=${Date.now() - t0}ms`);
  // Every OpenCV image this scan creates; native memory the JS engine can't see, freed at the end.
  const owned: Mat[] = [];
  const own = (m: Mat) => {
    owned.push(m);
    return m;
  };
  try {
    return await scanImages(photoPath, own, lap, times);
  } finally {
    for (const m of owned) {
      try {
        m.release();
      } catch {
        // already freed
      }
    }
  }
}

async function scanImages(
  photoPath: string,
  own: (m: Mat) => Mat,
  lap: (label: string) => void,
  times: string[],
): Promise<VisionResult | VisionFailure> {
  let gray: Mat;
  try {
    const base64 = await new File(
      photoPath.startsWith('file://') ? photoPath : `file://${photoPath}`,
    ).base64();
    const color = own(Mat.createFromBase64(base64));
    gray = own(emptyMat(color.rows, color.cols));
    OpenCV.cvtColor(color, gray, ColorConversionCodes.COLOR_BGR2GRAY);
    color.release();
  } catch {
    return { ok: false, reason: 'image-unreadable' };
  }
  lap('load');

  // Find the squares on a small copy, then map them back to the full photo for straightening.
  stage = 'find squares';
  const k = Math.min(1, DETECT_MAX_SIDE / Math.max(gray.cols, gray.rows));
  let small = gray;
  if (k < 1) {
    const w = Math.round(gray.cols * k);
    const h = Math.round(gray.rows * k);
    small = own(emptyMat(h, w));
    OpenCV.resize(gray, small, Size.create(w, h), 0, 0, InterpolationFlags.INTER_AREA);
  }
  const detection = findMarkerCandidates(small);
  own(detection.bin);
  const candidates = detection.found.map((c) => ({
    c: { x: c.c.x / k, y: c.c.y / k },
    area: c.area / (k * k),
  }));
  lap('squares');
  const warpedPath = toPath(`${Paths.cache.uri.replace(/\/$/, '')}/warped-${Date.now()}.jpg`);

  // Try the most plausible corner sets in order; accept the first whose straightened image
  // really has all four black squares in the corners. Never read answers from a bad warp.
  stage = 'rank corner sets';
  for (const quad of rankMarkerQuads(candidates).slice(0, MAX_QUAD_TRIES)) {
    let corners = quad;
    stage = 'straighten';
    let warped = own(warp(gray, corners));
    stage = 'read straightened pixels';
    let img = grayOf(warped);
    stage = 'check corners';
    const aligned = markersAligned(img, WARP_SCALE);
    lap(aligned ? 'warp+check' : 'warp+check(rejected)');
    if (!aligned) continue;

    stage = 'read QR';
    let qr = await saveAndReadQr(warped, warpedPath);
    lap('qr');
    if (qr) {
      // The QR belongs at the page's top-right; if it isn't there, the photo was rotated.
      stage = 'fix rotation';
      // The box we can check against the layout: only valid on an upright image.
      let uprightBox: PixelBox | null = qr.box;
      const shift = rotationFromQr(qr.center, W, H);
      if (shift !== 0) {
        corners = cycleCorners(corners, shift);
        warped = own(warp(gray, corners));
        img = grayOf(warped);
        // Read it again on the upright image: a sideways first warp stretches the QR.
        const again = await saveAndReadQr(warped, warpedPath);
        lap('qr-again');
        uprightBox = again?.box ?? null;
        if (again) qr = again;
      }
      // Final check: in the upright image the QR must sit exactly where it is printed, at the
      // printed size. Otherwise these four squares are the wrong ones; try the next set.
      if (!uprightBox || !qrInPlace(uprightBox, WARP_SCALE)) continue;
    }

    stage = 'measure bubbles';
    const levels = estimateLevels(img, WARP_SCALE);
    if (!hasEnoughContrast(levels)) return { ok: false, reason: 'too-dark' };
    const sample = makeSampler(img, WARP_SCALE, levels);
    lap('done');
    console.log('@@TIME', `photo ${gray.cols}x${gray.rows}`, times.join(' '));
    return { ok: true, sample, qrText: qr?.text ?? null, warpedImageUri: `file://${warpedPath}` };
  }

  if (__DEV__) {
    try {
      dumpDetection(small, detection.bin, detection.examined);
    } catch (e) {
      console.log('@@DBG dump failed', String(e));
    }
  }
  return {
    ok: false,
    reason: 'markers-not-found',
    found: Math.min(4, candidates.length),
    debug: lastDebug,
  };
}

/** How many ranked corner sets to try before giving up. */
const MAX_QUAD_TRIES = 5;

function grayOf(m: Mat) {
  const { cols, rows, buffer } = m.toBuffer('uint8');
  return { width: cols, height: rows, data: buffer };
}
