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
