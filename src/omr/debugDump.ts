/**
 * Prototype-only diagnostics: logs a downscaled photo with every examined contour outlined, plus
 * the thresholded image, to the Metro dev-server console so they can be inspected on the laptop.
 * Lines are chunked because very long console lines may be truncated.
 */
import {
  ColorConversionCodes,
  DataTypes,
  InterpolationFlags,
  LineTypes,
  Mat,
  OpenCV,
  Point,
  Scalar,
  Size,
} from 'react-native-fast-opencv';

export type ContourVerdict = 'kept' | 'big' | 'notQuad' | 'aspect' | 'notSolid';
export interface ExaminedContour {
  verdict: ContourVerdict;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** BGR colours per verdict. */
const COLORS: Record<ContourVerdict, [number, number, number]> = {
  kept: [0, 200, 0], // green
  big: [255, 0, 255], // magenta
  notQuad: [0, 0, 255], // red
  aspect: [255, 0, 0], // blue
  notSolid: [0, 220, 255], // yellow
};

const CHUNK = 3000;

function logImage(tag: string, mat: Mat): void {
  const b64 = mat.toBase64();
  const parts = Math.ceil(b64.length / CHUNK);
  for (let i = 0; i < parts; i++) {
    console.log(`@@${tag} ${i + 1}/${parts} ${b64.slice(i * CHUNK, (i + 1) * CHUNK)}`);
  }
}

export function dumpDetection(gray: Mat, bin: Mat, examined: ExaminedContour[]): void {
  const scale = 1000 / Math.max(gray.cols, gray.rows);
  const w = Math.round(gray.cols * scale);
  const h = Math.round(gray.rows * scale);

  const smallGray = Mat.create(h, w, DataTypes.CV_8U);
  OpenCV.resize(gray, smallGray, Size.create(w, h), 0, 0, InterpolationFlags.INTER_AREA);
  const annotated = Mat.create(h, w, DataTypes.CV_8UC3);
  OpenCV.cvtColor(smallGray, annotated, ColorConversionCodes.COLOR_GRAY2BGR);
  for (const c of examined) {
    const [b, g, r] = COLORS[c.verdict];
    OpenCV.rectangle(
      annotated,
      Point.create(Math.round(c.x * scale), Math.round(c.y * scale)),
      Point.create(Math.round((c.x + c.w) * scale), Math.round((c.y + c.h) * scale)),
      Scalar.create(b, g, r),
      2,
      LineTypes.LINE_8,
    );
  }

  const smallBin = Mat.create(h, w, DataTypes.CV_8U);
  OpenCV.resize(bin, smallBin, Size.create(w, h), 0, 0, InterpolationFlags.INTER_AREA);

  console.log(`@@DBG start ${new Date().toISOString()} ${JSON.stringify(examined)}`);
  logImage('ANNOTATED', annotated);
  logImage('BIN', smallBin);
  console.log('@@DBG end');
}
