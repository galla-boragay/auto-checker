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
  test('sets off → key A', () => expect(keyForScan(keys, false, null, 3, 4)).toEqual([0, 1, 2]));
  test('sets on → key for the shaded set', () =>
    expect(keyForScan(keys, true, 'B', 3, 4)).toEqual([2, 1, 0]));
  test('sets on but set unreadable → no key (never guess)', () =>
    expect(keyForScan(keys, true, null, 3, 4)).toBeNull());
  test('incomplete key → no key', () =>
    expect(keyForScan({ A: [0, null, 2], B: [] }, false, null, 3, 4)).toBeNull());
  test('key fitted to the scanned sheet size', () =>
    expect(keyForScan({ A: [0, 1, 2, 3], B: [] }, false, null, 3, 4)).toEqual([0, 1, 2]));
});
