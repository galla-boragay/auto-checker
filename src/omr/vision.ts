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
import { cycleCorners, orderCorners, rotationFromQr, type Pt } from './corners';
import { estimateLevels, makeSampler } from './grayImage';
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
export type VisionFailure = { ok: false; reason: 'markers-not-found' | 'image-unreadable' };

let scanner: ReturnType<typeof createBarcodeScanner> | null = null;
const qrScanner = () => (scanner ??= createBarcodeScanner({ barcodeFormats: ['qr-code'] }));

const emptyMat = (rows: number, cols: number) => Mat.create(rows, cols, DataTypes.CV_8U);
const odd = (n: number) => (Math.round(n) % 2 === 0 ? Math.round(n) + 1 : Math.round(n));

/** Solid, roughly square blobs big enough to be a corner marker. Returns their centres, largest first. */
function findMarkerCandidates(gray: Mat): Pt[] {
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

  const contours = PointVectorOfVectors.create();
  OpenCV.findContours(
    bin,
    contours,
    RetrievalModes.RETR_EXTERNAL,
    ContourApproximationModes.CHAIN_APPROX_SIMPLE,
  );

  const minArea = (minDim * 0.015) ** 2;
  const found: { c: Pt; area: number }[] = [];
  for (const contour of contours.getAll()) {
    const area = OpenCV.contourArea(contour).value;
    if (area < minArea) continue;

    const approx = PointVector.create();
    OpenCV.approxPolyDP(contour, approx, 0.04 * OpenCV.arcLength(contour, true).value, true);
    if (approx.getAll().length !== 4) continue;

    const r = OpenCV.boundingRect(contour);
    const aspect = r.width / r.height;
    if (aspect < 0.7 || aspect > 1.4) continue;

    // Solid fill: rejects QR finder patterns (rings) and outlined boxes.
    const roi = emptyMat(r.height, r.width);
    OpenCV.crop(bin, roi, Rect.create(r.x, r.y, r.width, r.height));
    const fill = OpenCV.countNonZero(roi).value / (r.width * r.height);
    if (fill < 0.85) continue;

    found.push({ c: { x: r.x + r.width / 2, y: r.y + r.height / 2 }, area });
  }
  return found.sort((a, b) => b.area - a.area).map((f) => f.c);
}

function warp(gray: Mat, corners: [Pt, Pt, Pt, Pt]): Mat {
  const src = Point2fVector.create(corners.map((p) => Point2f.create(p.x, p.y)));
  const dst = Point2fVector.create(
    markerCenters().map((p) => Point2f.create(p.x * WARP_SCALE, p.y * WARP_SCALE)),
  );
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
  return out;
}

const toPath = (uri: string) => uri.replace(/^file:\/\//, '');

async function saveAndReadQr(img: Mat, path: string): Promise<{ text: string; center: Pt } | null> {
  img.saveToFile(path, 'jpeg', 92);
  const image = await loadImage({ filePath: path });
  const codes = await qrScanner().scanCodesInImageAsync(image);
  const qr = codes.find((c) => c.format === 'qr-code' && c.rawValue);
  if (!qr || !qr.rawValue) return null;
  const b = qr.boundingBox;
  return { text: qr.rawValue, center: { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 } };
}

/** `photoPath` is a plain file path or file:// URI of a captured photo. */
export async function processPhoto(photoPath: string): Promise<VisionResult | VisionFailure> {
  let gray: Mat;
  try {
    const base64 = await new File(
      photoPath.startsWith('file://') ? photoPath : `file://${photoPath}`,
    ).base64();
    const color = Mat.createFromBase64(base64);
    gray = emptyMat(color.rows, color.cols);
    OpenCV.cvtColor(color, gray, ColorConversionCodes.COLOR_BGR2GRAY);
  } catch {
    return { ok: false, reason: 'image-unreadable' };
  }

  const candidates = findMarkerCandidates(gray);
  if (candidates.length < 4) return { ok: false, reason: 'markers-not-found' };
  let corners = orderCorners(candidates.slice(0, 4));

  const warpedPath = toPath(`${Paths.cache.uri.replace(/\/$/, '')}/warped-${Date.now()}.jpg`);
  let warped = warp(gray, corners);
  const qr = await saveAndReadQr(warped, warpedPath);

  if (qr) {
    // The QR belongs at the page's top-right; if it isn't there, the photo was rotated.
    const shift = rotationFromQr(qr.center, W, H);
    if (shift !== 0) {
      corners = cycleCorners(corners, shift);
      warped = warp(gray, corners);
      warped.saveToFile(warpedPath, 'jpeg', 92);
    }
  }

  const { cols, rows, buffer } = warped.toBuffer('uint8');
  const img = { width: cols, height: rows, data: buffer };
  const sample = makeSampler(img, WARP_SCALE, estimateLevels(img, WARP_SCALE));

  return { ok: true, sample, qrText: qr?.text ?? null, warpedImageUri: `file://${warpedPath}` };
}
