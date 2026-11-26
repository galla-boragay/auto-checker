/**
 * In-memory state shared by the prototype screens (configure → scan → result).
 * Replaced by the SQLite data layer in the next plan.
 */
import type { SheetReading } from '../omr/readSheet';
import type { SheetConfig } from '../sheet/layout';
import type { ScoreResult } from '../grading/score';
import { emptyKey, type DraftKey } from '../grading/keyEditor';
import type { PaperId, PerPage } from '../sheet/printLayout';

export interface ScanOutcome {
  config: SheetConfig;
  reading: SheetReading;
  score: ScoreResult | null;
  warpedImageUri: string;
  /** Raw darkness per answer bubble, for threshold tuning (Task 8). */
  fills: number[][];
}

export const session: {
  config: SheetConfig;
  title: string;
  /** Answer key per set (only A is used when sets are off). */
  keys: { A: DraftKey; B: DraftKey };
  paper: PaperId;
  perPage: PerPage;
  lastScan: ScanOutcome | null;
} = {
  config: { examId: 'proto1', items: 20, choices: 4, idDigits: 3, setsEnabled: false },
  title: 'Prototype Quiz',
  keys: { A: emptyKey(20), B: emptyKey(20) },
  paper: 'a4',
  perPage: 1,
  lastScan: null,
};
