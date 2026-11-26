import { decodeQr, encodeQr, isOtherVersionSheet } from '../../src/sheet/qrPayload';
import { LAYOUT_VERSION, type SheetConfig } from '../../src/sheet/layout';

test('round trip', () => {
  const c: SheetConfig = { examId: 'ex42', items: 50, choices: 5, idDigits: 4, setsEnabled: true };
  expect(decodeQr(encodeQr(c))).toEqual({ version: LAYOUT_VERSION, ...c });
});

test.each([
  '',
  'hello',
  'AC2|e|0|4|3|0',
  'AC2|e|10|9|3|0',
  'AC1|e|10|4|3|0', // v1 sheet: old layout, must be reprinted
  'AC3|e|10|4|3|0', // unknown future version
  'AC2|e|10|4|5|0',
  'AC2||10|4|3|0',
  'AC2|e|10|4|3|2',
  'AC2|e|10.5|4|3|0',
  'AC2|e|10|4|3|0|extra',
])('rejects garbage payload %j', (s) => {
  expect(decodeQr(s)).toBeNull();
});

test('encode rejects examId containing the separator', () => {
  expect(() =>
    encodeQr({ examId: 'a|b', items: 10, choices: 4, idDigits: 3, setsEnabled: false }),
  ).toThrow();
});

test('recognises a sheet printed by another version of this app', () => {
  expect(isOtherVersionSheet('AC1|e|10|4|3|0')).toBe(true);
  expect(isOtherVersionSheet('AC9|e|10|4|3|0')).toBe(true);
  expect(
    isOtherVersionSheet(
      encodeQr({ examId: 'e', items: 10, choices: 4, idDigits: 3, setsEnabled: false }),
    ),
  ).toBe(false);
  expect(isOtherVersionSheet('https://example.com')).toBe(false);
});
