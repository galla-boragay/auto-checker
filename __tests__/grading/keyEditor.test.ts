import {
  completeKey,
  emptyKey,
  keyProgress,
  resizeKey,
  setAnswer,
  keyForScan,
} from '../../src/grading/keyEditor';

test('emptyKey has one unset entry per item', () => {
  expect(emptyKey(3)).toEqual([null, null, null]);
});

test('setAnswer sets a choice without mutating the original', () => {
  const k = emptyKey(3);
  const k2 = setAnswer(k, 1, 2);
  expect(k2).toEqual([null, 2, null]);
  expect(k).toEqual([null, null, null]);
});

test('tapping the same choice again clears it', () => {
  expect(setAnswer([null, 2, null], 1, 2)).toEqual([null, null, null]);
});

test('tapping a different choice replaces it', () => {
  expect(setAnswer([null, 2, null], 1, 0)).toEqual([null, 0, null]);
});

test('keyProgress counts set answers', () => {
  expect(keyProgress([0, null, 3, null])).toEqual({ set: 2, total: 4 });
});

test('completeKey returns the key only when every item is set', () => {
  expect(completeKey([0, 1, 3])).toEqual([0, 1, 3]);
  expect(completeKey([0, null, 3])).toBeNull();
});

test('resizeKey keeps existing answers when items grow or shrink', () => {
  expect(resizeKey([0, 1], 4, 4)).toEqual([0, 1, null, null]);
  expect(resizeKey([0, 1, 2, 3], 2, 4)).toEqual([0, 1]);
});

test('resizeKey clears answers beyond the new number of choices', () => {
  expect(resizeKey([0, 4, 5, 2], 4, 4)).toEqual([0, null, null, 2]);
});

describe('keyForScan: which key scores a scanned sheet', () => {
  const keys = { A: [0, 1, 2], B: [2, 1, 0] };
  const keyFor = { examId: 'quiz1', items: 3, choices: 4 };
  const sheet = (
    over: Partial<{ examId: string; items: number; choices: number; setsEnabled: boolean }> = {},
  ) => ({
    examId: 'quiz1',
    items: 3,
    choices: 4,
    setsEnabled: false,
    ...over,
  });

  test('sets off → key A', () =>
    expect(keyForScan(keys, keyFor, sheet(), null)).toEqual([0, 1, 2]));
  test('sets on → key for the shaded set', () =>
    expect(keyForScan(keys, keyFor, sheet({ setsEnabled: true }), 'B')).toEqual([2, 1, 0]));
  test('sets on but set unreadable → no key (never guess)', () =>
    expect(keyForScan(keys, keyFor, sheet({ setsEnabled: true }), null)).toBeNull());
  test('incomplete key → no key', () =>
    expect(keyForScan({ A: [0, null, 2], B: [] }, keyFor, sheet(), null)).toBeNull());
  test('sheet has a different number of items than the key → no key (review finding 4)', () =>
    expect(keyForScan(keys, keyFor, sheet({ items: 20 }), null)).toBeNull());
  test('sheet has a different number of choices than the key → no key', () =>
    expect(keyForScan(keys, keyFor, sheet({ choices: 6 }), null)).toBeNull());
  test('sheet from a different exam → no key', () =>
    expect(keyForScan(keys, keyFor, sheet({ examId: 'other' }), null)).toBeNull());
  test('key array longer than the exam (stale) → no key', () =>
    expect(keyForScan({ A: [0, 1, 2, 3], B: [] }, keyFor, sheet(), null)).toBeNull());
});
