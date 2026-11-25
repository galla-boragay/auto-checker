/** Darkness (0..1) at which a bubble counts as marked. Tuned against real photos in Task 8. */
export const MIN_FILL = 0.45;
/** The darkest bubble must beat the second darkest by this much to win over a second mark. */
export const MARGIN = 0.2;

export type RowDecision =
  { kind: 'single'; index: number } | { kind: 'blank' } | { kind: 'multiple'; indices: number[] };

/**
 * Decides what a student marked in one row of bubbles.
 * Never guesses: anything that isn't one clear mark comes back as blank or multiple.
 */
export function decideRow(
  fills: number[],
  opts: { minFill?: number; margin?: number } = {},
): RowDecision {
  const minFill = opts.minFill ?? MIN_FILL;
  const margin = opts.margin ?? MARGIN;

  const marked = fills.flatMap((f, i) => (f >= minFill ? [i] : []));
  if (marked.length === 0) return { kind: 'blank' };
  if (marked.length === 1) return { kind: 'single', index: marked[0] };

  const byDarkness = [...marked].sort((a, b) => fills[b] - fills[a]);
  const [top, second] = byDarkness;
  if (fills[top] - fills[second] >= margin) return { kind: 'single', index: top };
  return { kind: 'multiple', indices: marked };
}
