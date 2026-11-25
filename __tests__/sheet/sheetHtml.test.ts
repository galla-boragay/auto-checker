import { computeLayout } from '../../src/sheet/layout';
import { renderSheetHtml } from '../../src/sheet/sheetHtml';

const layout = computeLayout({
  examId: 'e',
  items: 20,
  choices: 4,
  idDigits: 3,
  setsEnabled: true,
});

test('sheet html draws every bubble once', () => {
  const html = renderSheetHtml(layout, { title: 'Quiz 1', subject: 'Math', qrSvg: '<svg></svg>' });
  expect(html.match(/<circle/g)).toHaveLength(20 * 4 + 3 * 10 + 2);
  expect(html).toContain('Quiz 1');
  expect(html).toContain('Math');
});

test('draws four corner markers and embeds the QR', () => {
  const html = renderSheetHtml(layout, {
    title: 'Q',
    subject: 'S',
    qrSvg: '<svg id="qr-test"></svg>',
  });
  expect(html.match(/class="marker"/g)).toHaveLength(4);
  expect(html).toContain('qr-test');
});

test('escapes HTML in title and subject', () => {
  const html = renderSheetHtml(layout, { title: '<b>x</b>', subject: 'A&B', qrSvg: '' });
  expect(html).not.toContain('<b>x</b>');
  expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
  expect(html).toContain('A&amp;B');
});
