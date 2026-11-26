import { decideRow } from '../../src/omr/markDecision';

test('single clear mark', () =>
  expect(decideRow([0.05, 0.8, 0.07, 0.04])).toEqual({ kind: 'single', index: 1 }));

test('blank row', () => expect(decideRow([0.05, 0.1, 0.3, 0.04])).toEqual({ kind: 'blank' }));

test('two real marks', () =>
  expect(decideRow([0.75, 0.05, 0.7, 0.04])).toEqual({ kind: 'multiple', indices: [0, 2] }));

test('erasure smudge', () =>
  expect(decideRow([0.5, 0.05, 0.9, 0.04])).toEqual({ kind: 'single', index: 2 }));

test('three marks lists all, ascending', () =>
  expect(decideRow([0.8, 0.7, 0.75, 0.04])).toEqual({ kind: 'multiple', indices: [0, 1, 2] }));

test('custom thresholds', () =>
  expect(decideRow([0.35, 0.05], { minFill: 0.3 })).toEqual({ kind: 'single', index: 0 }));

describe('threshold from real pencil marks (phone test #10)', () => {
  // Measured: unshaded 0.06–0.13, erased 0.21, real pencil marks 0.34–0.51.
  test('typical real pencil mark (0.40) counts', () =>
    expect(decideRow([0.06, 0.4, 0.09, 0.09])).toEqual({ kind: 'single', index: 1 }));
  test('light real mark (0.37) counts', () =>
    expect(decideRow([0.37, 0.08, 0.08, 0.08])).toEqual({ kind: 'single', index: 0 }));
  test('erased mark (0.21) next to a real one is ignored', () =>
    expect(decideRow([0.13, 0.12, 0.42, 0.21])).toEqual({ kind: 'single', index: 2 }));
  test('below 0.35 is not trusted: flagged as blank for review', () =>
    expect(decideRow([0.34, 0.08, 0.07, 0.08])).toEqual({ kind: 'blank' }));
});

describe('near-threshold second mark (review finding 1)', () => {
  test('two light marks just either side of the threshold → multiple, not a confident single', () =>
    expect(decideRow([0.36, 0.34, 0.05, 0.05])).toEqual({ kind: 'multiple', indices: [0, 1] }));
  test('a real mark with a clearly lighter erased one is still a single', () =>
    expect(decideRow([0.5, 0.26, 0.05, 0.05])).toEqual({ kind: 'single', index: 0 }));
  test('erased mark below the suspicious floor (0.21) never counts', () =>
    expect(decideRow([0.13, 0.12, 0.42, 0.21])).toEqual({ kind: 'single', index: 2 }));
});
