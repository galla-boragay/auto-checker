import { parseKey } from '../../src/grading/answerKey';

test('parses letters to choice indices, ignoring case and spaces', () => {
  expect(parseKey('ab c D', 4, 4)).toEqual({ ok: true, key: [0, 1, 2, 3] });
});

test('wrong length is an error naming both counts', () => {
  const r = parseKey('ABC', 4, 4);
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.error).toMatch(/3.*4/);
});

test('letter beyond the number of choices is an error', () => {
  const r = parseKey('ABCE', 4, 4);
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.error).toMatch(/E/);
});

test('non-letter is an error', () => {
  expect(parseKey('AB1D', 4, 4).ok).toBe(false);
});
