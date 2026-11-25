import type { RowDecision } from '../omr/markDecision';

export interface ScoreResult {
  score: number;
  maxScore: number;
  correct: boolean[];
}

/** Blank and multiple-mark rows count as wrong. `key[i]` is the correct choice index for item i. */
export function scoreSheet(answers: RowDecision[], key: number[], pointsPerItem = 1): ScoreResult {
  if (answers.length !== key.length) {
    throw new Error(`answers (${answers.length}) and key (${key.length}) differ in length`);
  }
  const correct = answers.map((a, i) => a.kind === 'single' && a.index === key[i]);
  const score = correct.filter(Boolean).length * pointsPerItem;
  return { score, maxScore: key.length * pointsPerItem, correct };
}
