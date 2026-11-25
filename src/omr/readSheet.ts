import type { Bubble, SheetLayout } from '../sheet/layout';
import { decideRow, type RowDecision } from './markDecision';

/** Darkness 0..1 of a bubble's interior in the straightened sheet image. */
export type Sampler = (b: Bubble) => number;

export interface SheetReading {
  /** e.g. "007"; null unless every digit column has exactly one clear mark. */
  studentId: string | null;
  idColumns: RowDecision[];
  /** null when sets are disabled, or when the set row isn't one clear mark. */
  set: 'A' | 'B' | null;
  /** null when sets are disabled. */
  setRow: RowDecision | null;
  answers: RowDecision[];
  needsReview: boolean;
}

const decide = (row: Bubble[], sample: Sampler) => decideRow(row.map(sample));

export function readSheet(layout: SheetLayout, sample: Sampler): SheetReading {
  const idColumns = layout.idBubbles.map((col) => decide(col, sample));
  const studentId = idColumns.every((c) => c.kind === 'single')
    ? idColumns.map((c) => (c.kind === 'single' ? String(c.index) : '')).join('')
    : null;

  const setRow = layout.config.setsEnabled ? decide(layout.setBubbles, sample) : null;
  const set = setRow?.kind === 'single' ? (setRow.index === 0 ? 'A' : 'B') : null;

  const answers = layout.answerBubbles.map((row) => decide(row, sample));

  const needsReview =
    studentId === null ||
    (layout.config.setsEnabled && set === null) ||
    answers.some((a) => a.kind !== 'single');

  return { studentId, idColumns, set, setRow, answers, needsReview };
}
