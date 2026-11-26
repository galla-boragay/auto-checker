/** An answer key being edited: a choice index per item, or null if not set yet. */
export type DraftKey = (number | null)[];

export const emptyKey = (items: number): DraftKey => Array.from({ length: items }, () => null);

/** Sets item's answer; tapping the already-selected choice clears it. */
export function setAnswer(key: DraftKey, item: number, choice: number): DraftKey {
  const next = [...key];
  next[item] = key[item] === choice ? null : choice;
  return next;
}

export function keyProgress(key: DraftKey): { set: number; total: number } {
  return { set: key.filter((k) => k !== null).length, total: key.length };
}

/** The finished key, or null while any item is still unset. */
export function completeKey(key: DraftKey): number[] | null {
  return key.every((k): k is number => k !== null) ? key : null;
}

/** Fits a key to new exam settings, keeping answers that still make sense. */
export function resizeKey(key: DraftKey, items: number, choices: number): DraftKey {
  return Array.from({ length: items }, (_, i) => {
    const k = key[i] ?? null;
    return k !== null && k < choices ? k : null;
  });
}

/**
 * The complete key to score a scanned sheet with, or null (answers shown without a score).
 * With sets on, the sheet's shaded set picks the key; an unreadable set never falls back to A.
 */
export function keyForScan(
  keys: { A: DraftKey; B: DraftKey },
  setsEnabled: boolean,
  readSet: 'A' | 'B' | null,
  items: number,
  choices: number,
): number[] | null {
  const set = setsEnabled ? readSet : 'A';
  if (set === null) return null;
  return completeKey(resizeKey(keys[set], items, choices));
}
