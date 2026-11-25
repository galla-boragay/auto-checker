import { decodeQr, encodeQr } from '../../src/sheet/qrPayload';
import type { SheetConfig } from '../../src/sheet/layout';

test('round trip', () => {
  const c: SheetConfig = { examId: 'ex42', items: 50, choices: 5, idDigits: 4, setsEnabled: true };
  expect(decodeQr(encodeQr(c))).toEqual({ version: 1, ...c });
});

test.each([
  '',
  'hello',
  'AC1|e|0|4|3|0',
  'AC1|e|10|9|3|0',
  'AC2|e|10|4|3|0',
  'AC1|e|10|4|5|0',
  'AC1||10|4|3|0',
  'AC1|e|10|4|3|2',
  'AC1|e|10.5|4|3|0',
  'AC1|e|10|4|3|0|extra',
])('rejects garbage payload %j', (s) => {
  expect(decodeQr(s)).toBeNull();
});

test('encode rejects examId containing the separator', () => {
  expect(() =>
    encodeQr({ examId: 'a|b', items: 10, choices: 4, idDigits: 3, setsEnabled: false }),
  ).toThrow();
});
