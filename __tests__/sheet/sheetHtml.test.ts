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

test('draws six edge markers (4 corners + 2 mid-edge) and embeds the QR', () => {
  const html = renderSheetHtml(layout, {
    title: 'Q',
    subject: 'S',
    qrSvg: '<svg id="qr-test"></svg>',
  });
  expect(html.match(/class="marker"/g)).toHaveLength(6);
  expect(html).toContain('qr-test');
});

test('escapes HTML in title and subject', () => {
  const html = renderSheetHtml(layout, { title: '<b>x</b>', subject: 'A&B', qrSvg: '' });
  expect(html).not.toContain('<b>x</b>');
  expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
  expect(html).toContain('A&amp;B');
});

describe('v2 sheet', () => {
  const html = renderSheetHtml(layout, { title: 'Q', subject: 'S', qrSvg: '' });

  test('one small column marker per used answer column', () => {
    expect(html.match(/class="colmark"/g)).toHaveLength(layout.columnMarkers.length);
  });

  test('bubbles are empty: no letters printed inside them', () => {
    expect(html).not.toContain('class="in"');
  });

  test('choice letters printed once above each used column', () => {
    expect(html.match(/class="colhdr"/g)).toHaveLength(layout.columnMarkers.length * 4);
  });

  test('boxed header with Name, Section, Subject and Date', () => {
    expect(html).toContain('class="hdrbox"');
    for (const label of ['Name', 'Section', 'Subject', 'Date']) expect(html).toContain(label);
  });

  test('one write-in box above each Student ID digit column', () => {
    expect(html.match(/class="idbox"/g)).toHaveLength(layout.idBubbles.length);
  });

  test('digit labels 0-9 beside the ID columns, A/B beside the set bubbles', () => {
    expect(html.match(/class="digit"/g)).toHaveLength(10);
    expect(html.match(/class="setlbl"/g)).toHaveLength(2);
  });
});
