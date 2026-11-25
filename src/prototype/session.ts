/**
 * In-memory state shared by the prototype screens (configure → scan → result).
 * Replaced by the SQLite data layer in the next plan.
 */
import type { SheetReading } from '../omr/readSheet';
import type { SheetConfig } from '../sheet/layout';
import type { ScoreResult } from '../grading/score';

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
  key: number[] | null;
  lastScan: ScanOutcome | null;
} = {
  config: { examId: 'proto1', items: 20, choices: 4, idDigits: 3, setsEnabled: false },
  title: 'Prototype Quiz',
  key: null,
  lastScan: null,
};
