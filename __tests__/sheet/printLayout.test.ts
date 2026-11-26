import { PAGE } from '../../src/sheet/layout';
import { MAX_ITEMS_TWO_UP, PAPERS, planPrint, type PaperId } from '../../src/sheet/printLayout';

const SHEET_ASPECT = PAGE.width / PAGE.height;
const MARGIN = 6;

test('offers A4, short bond, long bond and legal', () => {
  expect(Object.keys(PAPERS).sort()).toEqual(['a4', 'legal', 'long', 'short']);
  expect(PAPERS.long).toMatchObject({ wMm: 215.9, hMm: 330.2 });
  expect(PAPERS.short).toMatchObject({ wMm: 215.9, hMm: 279.4 });
});

describe.each(Object.keys(PAPERS) as PaperId[])('%s', (paper) => {
  test('1 per page: portrait page, one sheet inside the margins, true aspect', () => {
    const p = planPrint(paper, 1, 100);
    if (!p.ok) throw new Error(p.error);
    expect(p.pageWMm).toBeLessThan(p.pageHMm);
    expect(p.slots).toHaveLength(1);
    const s = p.slots[0];
    expect(s.wMm / s.hMm).toBeCloseTo(SHEET_ASPECT, 3);
    expect(s.xMm).toBeGreaterThanOrEqual(MARGIN - 1e-9);
    expect(s.yMm).toBeGreaterThanOrEqual(MARGIN - 1e-9);
    expect(s.xMm + s.wMm).toBeLessThanOrEqual(p.pageWMm - MARGIN + 1e-9);
    expect(s.yMm + s.hMm).toBeLessThanOrEqual(p.pageHMm - MARGIN + 1e-9);
  });

  test('2 per page: landscape page, two non-overlapping sheets inside the margins', () => {
    const p = planPrint(paper, 2, 50);
    if (!p.ok) throw new Error(p.error);
    expect(p.pageWMm).toBeGreaterThan(p.pageHMm);
    expect(p.slots).toHaveLength(2);
    const [a, b] = p.slots;
    for (const s of p.slots) {
      expect(s.wMm / s.hMm).toBeCloseTo(SHEET_ASPECT, 3);
      expect(s.xMm).toBeGreaterThanOrEqual(MARGIN - 1e-9);
      expect(s.yMm + s.hMm).toBeLessThanOrEqual(p.pageHMm - MARGIN + 1e-9);
      expect(s.xMm + s.wMm).toBeLessThanOrEqual(p.pageWMm - MARGIN + 1e-9);
    }
    expect(a.xMm + a.wMm).toBeLessThanOrEqual(b.xMm);
  });
});

test(`2 per page is refused above ${MAX_ITEMS_TWO_UP} items`, () => {
  expect(MAX_ITEMS_TWO_UP).toBe(50);
  const p = planPrint('long', 2, 51);
  expect(p.ok).toBe(false);
  if (!p.ok) expect(p.error).toMatch(/50/);
});
