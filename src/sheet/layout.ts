/**
 * Answer-sheet geometry. Single source of truth for where everything sits on the page:
 * the PDF generator draws from it and the scanner samples from it.
 * Units are abstract; the page is 1000 x 1414 (A4 ratio).
 */

export const LAYOUT_VERSION = 2;
export const PAGE = { width: 1000, height: 1414 } as const;

export const MAX_ITEMS = 100;
export const MIN_CHOICES = 2;
export const MAX_CHOICES = 6;

export interface SheetConfig {
  examId: string;
  items: number;
  choices: number;
  idDigits: 3 | 4;
  setsEnabled: boolean;
}

export interface Bubble {
  cx: number;
  cy: number;
  r: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SheetLayout {
  config: SheetConfig;
  /** Corner markers in order TL, TR, BR, BL. */
  markers: [Rect, Rect, Rect, Rect];
  /** Solid markers at the middle of the left and right edges (extra reference points). */
  midMarkers: [Rect, Rect];
  /** Small square at the top of each used answer column (for local alignment). */
  columnMarkers: Rect[];
  qr: Rect;
  /** [digitColumn][digit 0..9] */
  idBubbles: Bubble[][];
  /** [A, B], or [] when sets are disabled. */
  setBubbles: Bubble[];
  /** [item][choice] */
  answerBubbles: Bubble[][];
}

const MARGIN = 30;
/** Side of each solid corner marker, in page units. */
export const MARKER_SIZE = 40;
const MARKER = MARKER_SIZE;
const R = 11;
const STEP = 28; // centre-to-centre spacing: 2r + 6
const QR_SIZE = 120;

const ID_X = 140;
const ID_Y = 290; // first digit row; write-in boxes and the label sit above it
const SET_X = 330;

const GRID_Y = 630; // first answer row; column letters and markers sit above it
const BLOCK_ROWS = 10;
const BLOCK_GAP = 12; // extra space after every 10 rows
const COLUMN_MARKER = 14;
const GRID_LEFT = MARGIN + MARKER;
const GRID_COLS = 4;
const ROWS_PER_COL = 25;
const COL_WIDTH = (PAGE.width - 2 * GRID_LEFT) / GRID_COLS;
const FIRST_CHOICE_OFFSET = 50; // room for the item number label

/** x of the first choice bubble in answer column `col`. */
const columnX = (col: number) => GRID_LEFT + col * COL_WIDTH + FIRST_CHOICE_OFFSET;

function validate(c: SheetConfig): void {
  if (!Number.isInteger(c.items) || c.items < 1 || c.items > MAX_ITEMS) {
    throw new RangeError(`items must be an integer 1-${MAX_ITEMS}, got ${c.items}`);
  }
  if (!Number.isInteger(c.choices) || c.choices < MIN_CHOICES || c.choices > MAX_CHOICES) {
    throw new RangeError(
      `choices must be an integer ${MIN_CHOICES}-${MAX_CHOICES}, got ${c.choices}`,
    );
  }
  if (c.idDigits !== 3 && c.idDigits !== 4) {
    throw new RangeError(`idDigits must be 3 or 4, got ${c.idDigits}`);
  }
}

const far = { x: PAGE.width - MARGIN - MARKER, y: PAGE.height - MARGIN - MARKER };

/** Corner markers are the same on every sheet, so the scanner can straighten a photo before it knows the exam. */
function markerRects(): SheetLayout['markers'] {
  return [
    { x: MARGIN, y: MARGIN, w: MARKER, h: MARKER },
    { x: far.x, y: MARGIN, w: MARKER, h: MARKER },
    { x: far.x, y: far.y, w: MARKER, h: MARKER },
    { x: MARGIN, y: far.y, w: MARKER, h: MARKER },
  ];
}

function midMarkerRects(): SheetLayout['midMarkers'] {
  const y = PAGE.height / 2 - MARKER / 2;
  return [
    { x: MARGIN, y, w: MARKER, h: MARKER },
    { x: far.x, y, w: MARKER, h: MARKER },
  ];
}

/** Centres of the corner markers, TL, TR, BR, BL, in page units. */
export function markerCenters(): { x: number; y: number }[] {
  return markerRects().map((m) => ({ x: m.x + m.w / 2, y: m.y + m.h / 2 }));
}

export function computeLayout(config: SheetConfig): SheetLayout {
  validate(config);

  const markers = markerRects();
  const midMarkers = midMarkerRects();

  const qr: Rect = { x: far.x - 10 - QR_SIZE, y: MARGIN + MARKER + 10, w: QR_SIZE, h: QR_SIZE };

  const idBubbles = Array.from({ length: config.idDigits }, (_, col) =>
    Array.from({ length: 10 }, (_, digit) => ({
      cx: ID_X + col * (STEP + 2),
      cy: ID_Y + digit * STEP,
      r: R,
    })),
  );

  const setBubbles = config.setsEnabled
    ? [0, 1].map((i) => ({ cx: SET_X, cy: ID_Y + i * STEP, r: R }))
    : [];

  const answerBubbles = Array.from({ length: config.items }, (_, item) => {
    const col = Math.floor(item / ROWS_PER_COL);
    const row = item % ROWS_PER_COL;
    const x0 = columnX(col);
    return Array.from({ length: config.choices }, (_, ch) => ({
      cx: x0 + ch * STEP,
      cy: GRID_Y + row * STEP + Math.floor(row / BLOCK_ROWS) * BLOCK_GAP,
      r: R,
    }));
  });

  const usedColumns = Math.ceil(config.items / ROWS_PER_COL);
  const columnMarkers = Array.from({ length: usedColumns }, (_, col) => ({
    x: columnX(col) - 45,
    y: GRID_Y - 36,
    w: COLUMN_MARKER,
    h: COLUMN_MARKER,
  }));

  return { config, markers, midMarkers, columnMarkers, qr, idBubbles, setBubbles, answerBubbles };
}
