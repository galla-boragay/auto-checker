import { LAYOUT_VERSION, MAX_CHOICES, MAX_ITEMS, MIN_CHOICES, type SheetConfig } from './layout';

/** What the QR code on a printed sheet tells the scanner. */
export interface QrData extends SheetConfig {
  version: number;
}

const PREFIX = 'AC';
const SEP = '|';

/** Format: `AC<version>|<examId>|<items>|<choices>|<idDigits>|<0|1>` */
export function encodeQr(c: SheetConfig): string {
  if (c.examId.length === 0 || c.examId.includes(SEP)) {
    throw new Error(`examId must be non-empty and must not contain "${SEP}"`);
  }
  return [
    `${PREFIX}${LAYOUT_VERSION}`,
    c.examId,
    c.items,
    c.choices,
    c.idDigits,
    c.setsEnabled ? 1 : 0,
  ].join(SEP);
}

const INT = /^\d+$/;

/** Returns null for anything that is not a valid payload for this app version. */
export function decodeQr(s: string): QrData | null {
  const parts = s.split(SEP);
  if (parts.length !== 6) return null;
  const [head, examId, itemsS, choicesS, idDigitsS, setsS] = parts;

  if (head !== `${PREFIX}${LAYOUT_VERSION}`) return null;
  if (examId.length === 0) return null;
  if (![itemsS, choicesS, idDigitsS, setsS].every((p) => INT.test(p))) return null;

  const items = Number(itemsS);
  const choices = Number(choicesS);
  const idDigits = Number(idDigitsS);
  if (items < 1 || items > MAX_ITEMS) return null;
  if (choices < MIN_CHOICES || choices > MAX_CHOICES) return null;
  if (idDigits !== 3 && idDigits !== 4) return null;
  if (setsS !== '0' && setsS !== '1') return null;

  return {
    version: LAYOUT_VERSION,
    examId,
    items,
    choices,
    idDigits,
    setsEnabled: setsS === '1',
  };
}

/** True for a QR from an older/newer version of this app's sheet (reprint needed, not rescan). */
export function isOtherVersionSheet(s: string): boolean {
  const m = /^AC(\d+)\|/.exec(s);
  return m !== null && Number(m[1]) !== LAYOUT_VERSION;
}
