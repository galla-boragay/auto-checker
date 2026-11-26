/**
 * Darkness (0..1) at which a bubble counts as marked. From phone test #10: unshaded 0.06–0.13,
 * erased 0.21, real pencil 0.34–0.51. Kept on the high side: a light mark becomes "blank" and is
 * flagged for review, whereas too low a value could silently count a smudge.
 */
export const MIN_FILL = 0.35;
/** The darkest bubble must beat the second darkest by this much to win over a second mark. */
export const MARGIN = 0.2;
/**
 * Below the threshold but dark enough to be a light second mark (erased marks measured 0.21).
 * A bubble this dark that is close to the darkest one makes the row "multiple", for review.
 */
export const SUSPICIOUS_FILL = 0.25;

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

  const floor = Math.min(SUSPICIOUS_FILL, minFill);

  const marked = fills.flatMap((f, i) => (f >= minFill ? [i] : []));
  if (marked.length === 0) return { kind: 'blank' };

  // Compare the darkest mark with every bubble that is dark enough to be a light second mark,
  // not just those past the threshold, so 0.36 vs 0.34 isn't read as one confident answer.
  const suspects = fills.flatMap((f, i) => (f >= floor ? [i] : []));
  const [top, second] = [...suspects].sort((a, b) => fills[b] - fills[a]);
  if (second === undefined || fills[top] - fills[second] >= margin) {
    return { kind: 'single', index: top };
  }
  return { kind: 'multiple', indices: suspects };
}
