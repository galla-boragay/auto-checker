# Answer-Key Editor + Paper Sizes / 2-per-page — Plan

**User decisions:**
- **Key entry: tap grid.** One row per item, with A–F buttons, a "N of M set" counter, Set A/B tabs when sets are on, and paste-a-string kept.
- **Print presets:**
  - Paper: A4, Short bond (8.5×11 in), Long bond (8.5×13 in), Legal (8.5×14 in).
  - Sheets per page: 1 (portrait) or 2 (landscape, side by side).
  - 2-per-page is **limited to ≤ 50 items**: disabled above that, not just a warning.

**Why it works:** the scanner only uses the printed markers in page units, so any uniform scale of the sheet scans the same. The sheet's aspect ratio (1000 : 1414) is preserved in every slot.

## Tasks (TDD)

### 1. `src/sheet/printLayout.ts`
- **Exports:**
  - `PAPERS` (sizes in mm)
  - `MAX_ITEMS_TWO_UP = 50`
  - `planPrint(paper, perPage, items)` returns the page size and the sheet slots, or an error.
- **Rules:**
  - 6 mm margin.
  - 1-up: a portrait page, with the sheet fitted and centred.
  - 2-up: a landscape page split into halves, with a sheet fitted and centred in each.
- **Tests:**
  - slot aspect = sheet aspect
  - slots inside the margins
  - 2-up slots don't overlap
  - the 2-up page is landscape
  - 51 items with 2-up → error
  - 50 items with 2-up → ok

### 2. `src/sheet/sheetHtml.ts`
- `renderSheetHtml(layout, meta, plan?)`: one SVG copy per slot, `@page` set to the plan's size; defaults to A4 1-up.
- **Tests:**
  - 2-up has 2 SVG copies (12 edge markers)
  - `@page` carries the landscape size
  - the existing tests still pass

### 3. `src/grading/keyEditor.ts`
- **Exports:**
  - `DraftKey = (number | null)[]`
  - `emptyKey(items)`
  - `setAnswer(key, item, choice)`, which toggles off if the same choice is tapped again
  - `resizeKey(key, items, choices)`, which keeps entries and drops choices out of range
  - `keyProgress(key)`
  - `completeKey(key)`, which returns `number[] | null`
- Tests for each.

### 4. UI
- **`src/components/AnswerKeyEditor.tsx`:** the grid, the Set tabs, progress, paste + apply (reusing `parseKey`) and Clear.
- **`src/app/index.tsx`:**
  - replace the key text box with the editor
  - add paper and per-page pickers (2-up disabled above 50 items, with the reason shown)
  - print using the plan
- **`src/prototype/session.ts`:** replace `key` with `keys: { A: DraftKey; B: DraftKey }`.
- **`src/app/scan.tsx`:** score with the key for the detected set (or A when sets are off), only when that key is complete.

### 5. Verify
- `npm test`, typecheck and lint.
- Render the 2-up long-bond sheet with headless Edge and check it.
- Print and scan on the phone.
