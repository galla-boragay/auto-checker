import { scoreSheet } from '../../src/grading/score';
import type { RowDecision } from '../../src/omr/markDecision';

const single = (index: number): RowDecision => ({ kind: 'single', index });

test('counts correct singles', () => {
  expect(scoreSheet([single(2), single(1), single(3)], [2, 0, 3])).toEqual({
    score: 2,
    maxScore: 3,
    correct: [true, false, true],
  });
});

test('blank and multiple count as wrong', () => {
  const answers: RowDecision[] = [{ kind: 'blank' }, { kind: 'multiple', indices: [0, 1] }];
  expect(scoreSheet(answers, [0, 0])).toEqual({ score: 0, maxScore: 2, correct: [false, false] });
});

test('points per item', () => {
  const r = scoreSheet([single(2), single(1), single(3)], [2, 0, 3], 2);
  expect(r.score).toBe(4);
  expect(r.maxScore).toBe(6);
});

test('length mismatch throws', () => {
  expect(() => scoreSheet([single(0)], [0, 1])).toThrow();
});
