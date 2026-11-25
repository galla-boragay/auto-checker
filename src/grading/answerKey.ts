export const CHOICE_LETTERS = 'ABCDEF';

export type ParsedKey = { ok: true; key: number[] } | { ok: false; error: string };

/** Turns a typed key like "ABCDA" into choice indices. Spaces and case are ignored. */
export function parseKey(input: string, items: number, choices: number): ParsedKey {
  const letters = input.replace(/\s+/g, '').toUpperCase();
  if (letters.length !== items) {
    return {
      ok: false,
      error: `Key has ${letters.length} answers but the exam has ${items} items.`,
    };
  }
  const allowed = CHOICE_LETTERS.slice(0, choices);
  const key: number[] = [];
  for (const [i, ch] of [...letters].entries()) {
    const idx = allowed.indexOf(ch);
    if (idx < 0) {
      return {
        ok: false,
        error: `Item ${i + 1}: "${ch}" is not one of ${[...allowed].join(', ')}.`,
      };
    }
    key.push(idx);
  }
  return { ok: true, key };
}
