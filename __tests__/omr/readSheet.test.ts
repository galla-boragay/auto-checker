import { computeLayout, type Bubble, type SheetLayout } from '../../src/sheet/layout';
import { readSheet, type Sampler } from '../../src/omr/readSheet';

function fakeSampler(marks: Set<Bubble>): Sampler {
  return (b) => (marks.has(b) ? 0.9 : 0.05);
}

const withSets = computeLayout({
  examId: 'e',
  items: 3,
  choices: 4,
  idDigits: 3,
  setsEnabled: true,
});
const noSets = computeLayout({
  examId: 'e',
  items: 3,
  choices: 4,
  idDigits: 3,
  setsEnabled: false,
});

function marksFor(
  l: SheetLayout,
  id: (number | null)[],
  answers: number[][],
  set?: number,
): Set<Bubble> {
  const m = new Set<Bubble>();
  id.forEach((d, col) => d !== null && m.add(l.idBubbles[col][d]));
  answers.forEach((chs, item) => chs.forEach((c) => m.add(l.answerBubbles[item][c])));
  if (set !== undefined) m.add(l.setBubbles[set]);
  return m;
}

test('reads id, set, answers', () => {
  const r = readSheet(withSets, fakeSampler(marksFor(withSets, [0, 0, 7], [[2], [0], [3]], 1)));
  expect(r.studentId).toBe('007');
  expect(r.set).toBe('B');
  expect(r.answers).toEqual([
    { kind: 'single', index: 2 },
    { kind: 'single', index: 0 },
    { kind: 'single', index: 3 },
  ]);
  expect(r.needsReview).toBe(false);
});

test('blank id column → null id + review', () => {
  const r = readSheet(withSets, fakeSampler(marksFor(withSets, [0, null, 7], [[2], [0], [3]], 0)));
  expect(r.studentId).toBeNull();
  expect(r.idColumns[1]).toEqual({ kind: 'blank' });
  expect(r.needsReview).toBe(true);
});

test('doubled id digit → null id, never a partial number', () => {
  const m = marksFor(withSets, [0, 5, 7], [[2], [0], [3]], 0);
  m.add(withSets.idBubbles[1][6]);
  const r = readSheet(withSets, fakeSampler(m));
  expect(r.studentId).toBeNull();
  expect(r.needsReview).toBe(true);
});

test('doubled answer flags review', () => {
  const r = readSheet(withSets, fakeSampler(marksFor(withSets, [0, 0, 7], [[2], [0, 1], [3]], 0)));
  expect(r.answers[1].kind).toBe('multiple');
  expect(r.needsReview).toBe(true);
});

test('blank answer flags review', () => {
  const r = readSheet(withSets, fakeSampler(marksFor(withSets, [0, 0, 7], [[2], [], [3]], 0)));
  expect(r.answers[1]).toEqual({ kind: 'blank' });
  expect(r.needsReview).toBe(true);
});

test('sets enabled but set unshaded → set null + review', () => {
  const r = readSheet(withSets, fakeSampler(marksFor(withSets, [0, 0, 7], [[2], [0], [3]])));
  expect(r.set).toBeNull();
  expect(r.setRow).toEqual({ kind: 'blank' });
  expect(r.needsReview).toBe(true);
});

test('sets disabled', () => {
  const r = readSheet(noSets, fakeSampler(marksFor(noSets, [1, 2, 3], [[0], [1], [2]])));
  expect(r.set).toBeNull();
  expect(r.setRow).toBeNull();
  expect(r.studentId).toBe('123');
  expect(r.needsReview).toBe(false);
});
