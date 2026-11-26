/**
 * Where answer sheets go on the printed page. The scanner only relies on the printed markers,
 * so a sheet scaled uniformly (aspect kept) scans exactly like a full-page one.
 */
import { PAGE } from './layout';

export const PAPERS = {
  a4: { label: 'A4', wMm: 210, hMm: 297 },
  short: { label: 'Short bond (8.5×11)', wMm: 215.9, hMm: 279.4 },
  long: { label: 'Long bond (8.5×13)', wMm: 215.9, hMm: 330.2 },
  legal: { label: 'Legal (8.5×14)', wMm: 215.9, hMm: 355.6 },
} as const;
export type PaperId = keyof typeof PAPERS;
export type PerPage = 1 | 2;

/** Above this, two sheets per page make the bubbles too small to shade reliably. */
export const MAX_ITEMS_TWO_UP = 50;

const MARGIN_MM = 6;
const SHEET_ASPECT = PAGE.width / PAGE.height;

export interface Slot {
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
}
export type PrintPlan =
  { ok: true; pageWMm: number; pageHMm: number; slots: Slot[] } | { ok: false; error: string };

/** Largest sheet of the right aspect that fits the box, centred in it. */
function fit(x: number, y: number, w: number, h: number): Slot {
  const wMm = Math.min(w, h * SHEET_ASPECT);
  const hMm = wMm / SHEET_ASPECT;
  return { xMm: x + (w - wMm) / 2, yMm: y + (h - hMm) / 2, wMm, hMm };
}

export function planPrint(paper: PaperId, perPage: PerPage, items: number): PrintPlan {
  const { wMm, hMm } = PAPERS[paper];
  if (perPage === 1) {
    return {
      ok: true,
      pageWMm: wMm,
      pageHMm: hMm,
      slots: [fit(MARGIN_MM, MARGIN_MM, wMm - 2 * MARGIN_MM, hMm - 2 * MARGIN_MM)],
    };
  }

  if (items > MAX_ITEMS_TWO_UP) {
    return {
      ok: false,
      error: `2 sheets per page is only available for up to ${MAX_ITEMS_TWO_UP} items (this exam has ${items}).`,
    };
  }
  // Landscape: the long side runs across, split into two halves.
  const pageW = hMm;
  const pageH = wMm;
  const halfW = (pageW - 3 * MARGIN_MM) / 2;
  const innerH = pageH - 2 * MARGIN_MM;
  return {
    ok: true,
    pageWMm: pageW,
    pageHMm: pageH,
    slots: [
      fit(MARGIN_MM, MARGIN_MM, halfW, innerH),
      fit(2 * MARGIN_MM + halfW, MARGIN_MM, halfW, innerH),
    ],
  };
}
