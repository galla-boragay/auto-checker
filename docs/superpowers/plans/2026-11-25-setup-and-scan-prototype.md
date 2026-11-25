# Setup + Scanning Prototype Implementation Plan (Steps 0–1)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a working Expo app that generates a printable answer sheet for a configurable exam. It photographs a shaded sheet on a real Android phone and shows the detected student ID, set and answers, with unclear rows flagged.

**Architecture:**
- **Pure TypeScript core, fully unit-tested:**
  - sheet layout geometry
  - QR payload
  - sheet HTML
  - mark decision rules
  - sheet reading over a darkness sampler
  - scoring
- **Thin native layer (`src/omr/vision.ts`), verified on a device with real photos:** react-native-fast-opencv finds the corner markers, straightens the photo, and exposes a darkness sampler for the core.
- **Prototype screens (expo-router):** configure → print → photograph → show result.

**Tech Stack:**
- Expo SDK (latest) + expo-router, TypeScript strict
- Jest (jest-expo)
- react-native-vision-camera, react-native-fast-opencv
- expo-print, expo-sharing, `qrcode`
- EAS Build (development profile)

**Spec:** `docs/superpowers/specs/2026-11-25-auto-checker-design.md`

## Global Constraints
- Works fully offline; no network calls anywhere in the app.
- Per exam: items 1–100, choices 2–6 (labels A–F), student ID 3–4 digit columns (digits 0–9), Set A/B optional.
- The layout module is the single source of truth for bubble positions. The PDF and the scanner both read from it.
- Never silently guess. Blank, multiple-mark and unreadable rows, and unreadable IDs/sets, must set `needsReview = true`.
- TypeScript `strict: true`; ESLint + Prettier clean; CI runs typecheck, lint and tests.
- Layout version constant `LAYOUT_VERSION = 1`, embedded in the QR payload.

## Review Focus
1. **Faint or partly erased marks:** an erased bubble next to the real answer must not cause a "multiple" flag when the difference is clear (Task 4 test `erasure smudge`).
2. **Photo taken upside down or rotated:** the marker ordering must still map TL/TR/BR/BL correctly. Otherwise every answer shifts. The QR's position fixes the orientation (Task 6, checked on device with a rotated photo).
3. **QR unreadable but markers found:** show "Couldn't read sheet code, rescan". Never fall back to a default layout (Task 5 test `rejects garbage payload`, Task 7 UI branch).
4. **Student ID with a blank or doubled digit column:** the ID must become `null` and be flagged, never a partial number like "0_5" (Task 5 test).
5. **100 items × 6 choices:** the bubbles must still fit on one page without overlapping (Task 2 test `max config fits page`).

---

## File Structure
```
app/_layout.tsx            Stack navigator
app/index.tsx              Prototype home: exam config form + Print + Scan buttons
app/scan.tsx               Camera, take photo, run pipeline
app/result.tsx             Shows SheetReading + overlay image
src/sheet/layout.ts        SheetConfig → SheetLayout (geometry)
src/sheet/qrPayload.ts     encode/decode QR string
src/sheet/sheetHtml.ts     SheetLayout → printable HTML (SVG)
src/omr/markDecision.ts    fills[] → RowDecision
src/omr/readSheet.ts       sampler + layout → SheetReading
src/omr/vision.ts          native: photo → markers → warp → sampler (+ QR text)
src/grading/score.ts       RowDecision[] + key → score
__tests__/...              mirrors src/
fixtures/photos/           real test photos collected in Task 8
.github/workflows/ci.yml
```

---

### Task 1: Project scaffold, tooling, CI

**Files:**
- Create: Expo project at the repo root, `jest.config.js`, `.prettierrc`, `.github/workflows/ci.yml`, `eas.json`, `__tests__/smoke.test.ts`

- [ ] **Step 1: Set Git identity.** The user supplies their name and email. Run `git config user.name "<name>"` and `git config user.email "<email>"` (repo-local), then commit the already-staged spec.
- [ ] **Step 2: Scaffold the app.** Run `npx create-expo-app@latest tmp-app --template default`. Move its contents (including dotfiles) into the repo root and delete `tmp-app`. Then run `npm run reset-project` and delete the `app-example` folder it creates.
- [ ] **Step 3: Strict TS + lint + format.**
  - Set `"strict": true` in `tsconfig.json`.
  - Run `npx expo lint` (creates the ESLint config).
  - `npm i -D prettier eslint-config-prettier`, then add `prettier` to the ESLint extends.
  - `.prettierrc`: `{ "singleQuote": true, "printWidth": 100 }`
- [ ] **Step 4: Jest.**
  - `npx expo install jest-expo jest @types/jest -- --save-dev`
  - `jest.config.js`: `module.exports = { preset: 'jest-expo' };`
  - package.json scripts: `"test": "jest"`, `"typecheck": "tsc --noEmit"`, `"lint": "expo lint"`
  - Smoke test: `expect(1 + 1).toBe(2)`
- [ ] **Step 5: Verify.**
  - Run `npm run typecheck; npm run lint; npm test`. Expected: all pass, 1 test.
  - Run `npx expo start` and confirm the blank app opens on the web or Android emulator.
- [ ] **Step 6: CI.** `.github/workflows/ci.yml` runs on push and pull requests, on ubuntu-latest with Node 22: `npm ci` → `npm run typecheck` → `npm run lint` → `npm test`.
- [ ] **Step 7: Commit:** `chore: scaffold Expo app with strict TS, lint, jest, CI`

### Task 2: Sheet layout module

**Files:** Create `src/sheet/layout.ts`. Test: `__tests__/sheet/layout.test.ts`

**Interfaces — Produces:**
```ts
export const LAYOUT_VERSION = 1;
export const PAGE = { width: 1000, height: 1414 }; // A4 ratio, abstract units
export interface SheetConfig { examId: string; items: number; choices: number; idDigits: 3 | 4; setsEnabled: boolean; }
export interface Bubble { cx: number; cy: number; r: number; }
export interface Rect { x: number; y: number; w: number; h: number; }
export interface SheetLayout {
  config: SheetConfig;
  markers: [Rect, Rect, Rect, Rect];   // TL, TR, BR, BL
  qr: Rect;                            // top-right area, inside the markers
  idBubbles: Bubble[][];               // [digitColumn][digit 0..9]
  setBubbles: Bubble[];                // [A, B] or [] when disabled
  answerBubbles: Bubble[][];           // [item][choice]
}
export function computeLayout(config: SheetConfig): SheetLayout; // throws RangeError on invalid config
```
Layout rules:
- Markers are 40×40 squares at a 30-unit margin.
- A header band holds the title area, ID block and set block, with the QR at the top right.
- The answer grid fills the rest in 1–4 columns of up to 25 items each.
- Bubble r = 11, with ≥ 6 units of spacing between bubbles.

- [ ] **Step 1: Write the failing tests**
```ts
test('answer grid shape matches config', () => {
  const l = computeLayout({ examId: 'e1', items: 40, choices: 4, idDigits: 3, setsEnabled: true });
  expect(l.answerBubbles).toHaveLength(40);
  expect(l.answerBubbles.every(r => r.length === 4)).toBe(true);
  expect(l.idBubbles).toHaveLength(3);
  expect(l.idBubbles.every(c => c.length === 10)).toBe(true);
  expect(l.setBubbles).toHaveLength(2);
});
test('no set bubbles when sets disabled', () => {
  expect(computeLayout({ examId: 'e', items: 10, choices: 4, idDigits: 3, setsEnabled: false }).setBubbles).toEqual([]);
});
test('max config fits page without overlap', () => {
  const l = computeLayout({ examId: 'e', items: 100, choices: 6, idDigits: 4, setsEnabled: true });
  const all = [...l.idBubbles.flat(), ...l.setBubbles, ...l.answerBubbles.flat()];
  for (const b of all) {
    expect(b.cx - b.r).toBeGreaterThan(l.markers[0].x + l.markers[0].w);
    expect(b.cx + b.r).toBeLessThan(l.markers[1].x);
    expect(b.cy - b.r).toBeGreaterThan(l.markers[0].y + l.markers[0].h);
    expect(b.cy + b.r).toBeLessThan(l.markers[3].y);
    const q = l.qr; // bubble must not overlap the QR box
    const overlapsQr = b.cx + b.r > q.x && b.cx - b.r < q.x + q.w && b.cy + b.r > q.y && b.cy - b.r < q.y + q.h;
    expect(overlapsQr).toBe(false);
  }
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++)
    expect(Math.hypot(all[i].cx - all[j].cx, all[i].cy - all[j].cy)).toBeGreaterThanOrEqual(all[i].r + all[j].r + 6);
});
test.each([[0, 4], [101, 4], [10, 1], [10, 7]])('rejects items=%i choices=%i', (items, choices) => {
  expect(() => computeLayout({ examId: 'e', items, choices, idDigits: 3, setsEnabled: false })).toThrow(RangeError);
});
test('deterministic', () => {
  const c = { examId: 'e', items: 50, choices: 5, idDigits: 4 as const, setsEnabled: true };
  expect(computeLayout(c)).toEqual(computeLayout(c));
});
```
- [ ] **Step 2: Run** `npx jest __tests__/sheet/layout.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement `computeLayout`** following the rules above.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(sheet): layout geometry for configurable answer sheets`

### Task 3: QR payload + printable sheet HTML

**Files:** Create `src/sheet/qrPayload.ts`, `src/sheet/sheetHtml.ts`. Tests: `__tests__/sheet/qrPayload.test.ts`, `__tests__/sheet/sheetHtml.test.ts`

**Interfaces:**
- Consumes: `SheetConfig`, `SheetLayout`, `computeLayout`, `LAYOUT_VERSION` (Task 2)
- Produces:
```ts
export interface QrData { version: number; examId: string; items: number; choices: number; idDigits: 3 | 4; setsEnabled: boolean; }
export function encodeQr(c: SheetConfig): string;      // format: `AC1|<examId>|<items>|<choices>|<idDigits>|<0|1>`
export function decodeQr(s: string): QrData | null;    // null on any malformed/out-of-range input
export function renderSheetHtml(layout: SheetLayout, meta: { title: string; subject: string; qrSvg: string }): string;
```
- `examId` must not contain `|`. `encodeQr` throws if it does.
- The HTML is one page of `@page { size: A4; margin: 0 }`, containing one `<svg viewBox="0 0 1000 1414">`. It draws:
  - black marker rects
  - the QR SVG nested at `layout.qr`
  - an empty circle for every bubble, with its label (item numbers; choice letters A–F; digits 0–9)
  - "Name: ____" and "Section: ____" lines, plus the title and subject
- Generate `qrSvg` with `QRCode.toString(payload, { type: 'svg', margin: 0 })` from `qrcode` (`npm i qrcode @types/qrcode`).

- [ ] **Step 1: Write failing tests**
```ts
test('round trip', () => {
  const c = { examId: 'ex42', items: 50, choices: 5, idDigits: 4 as const, setsEnabled: true };
  expect(decodeQr(encodeQr(c))).toEqual({ version: 1, ...c });
});
test.each(['', 'hello', 'AC1|e|0|4|3|0', 'AC1|e|10|9|3|0', 'AC2|e|10|4|3|0', 'AC1|e|10|4|5|0'])('rejects garbage payload %s', s => {
  expect(decodeQr(s)).toBeNull();
});
test('sheet html draws every bubble once', () => {
  const l = computeLayout({ examId: 'e', items: 20, choices: 4, idDigits: 3, setsEnabled: true });
  const html = renderSheetHtml(l, { title: 'Quiz 1', subject: 'Math', qrSvg: '<svg></svg>' });
  expect(html.match(/<circle/g)).toHaveLength(20 * 4 + 3 * 10 + 2);
  expect(html).toContain('Quiz 1');
});
```
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** both modules.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(sheet): QR payload and printable sheet HTML`

### Task 4: Mark decision rules

**Files:** Create `src/omr/markDecision.ts`. Test: `__tests__/omr/markDecision.test.ts`

**Interfaces — Produces:**
```ts
export const MIN_FILL = 0.45;   // darkness 0..1 at which a bubble counts as marked
export const MARGIN = 0.2;      // darkest must beat 2nd darkest by this to override a second mark
export type RowDecision = { kind: 'single'; index: number } | { kind: 'blank' } | { kind: 'multiple'; indices: number[] };
export function decideRow(fills: number[], opts?: { minFill?: number; margin?: number }): RowDecision;
```
Rule:
- marked = indices with fill ≥ minFill
- 0 marked → blank
- 1 marked → single
- ≥ 2 marked → single(top) if top − second ≥ margin, else multiple (with all marked indices, ascending)

The constants are starting values. Task 8 adjusts them against real photos.

- [ ] **Step 1: Failing tests**
```ts
test('single clear mark', () => expect(decideRow([0.05, 0.8, 0.07, 0.04])).toEqual({ kind: 'single', index: 1 }));
test('blank row', () => expect(decideRow([0.05, 0.1, 0.3, 0.04])).toEqual({ kind: 'blank' }));
test('two real marks', () => expect(decideRow([0.75, 0.05, 0.7, 0.04])).toEqual({ kind: 'multiple', indices: [0, 2] }));
test('erasure smudge', () => expect(decideRow([0.5, 0.05, 0.9, 0.04])).toEqual({ kind: 'single', index: 2 }));
test('custom thresholds', () => expect(decideRow([0.35, 0.05], { minFill: 0.3 })).toEqual({ kind: 'single', index: 0 }));
```
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement `decideRow`.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(omr): row mark decision rules`

### Task 5: Read a sheet from a darkness sampler + scoring

**Files:** Create `src/omr/readSheet.ts`, `src/grading/score.ts`. Tests: `__tests__/omr/readSheet.test.ts`, `__tests__/grading/score.test.ts`

**Interfaces:**
- Consumes: `SheetLayout`, `Bubble` (Task 2); `decideRow`, `RowDecision` (Task 4)
- Produces:
```ts
export type Sampler = (b: Bubble) => number;        // darkness 0..1 of the bubble interior
export interface SheetReading {
  studentId: string | null;    // e.g. "007"; null if any digit column isn't a single mark
  idColumns: RowDecision[];
  set: 'A' | 'B' | null;       // null when sets disabled, or when set row isn't single
  setRow: RowDecision | null;  // null when sets disabled
  answers: RowDecision[];
  needsReview: boolean;        // any answer not single, studentId null, or (sets enabled and set null)
}
export function readSheet(layout: SheetLayout, sample: Sampler): SheetReading;

export interface ScoreResult { score: number; maxScore: number; correct: boolean[]; }
export function scoreSheet(answers: RowDecision[], key: number[], pointsPerItem = 1): ScoreResult; // throws if lengths differ; blank/multiple = wrong
```
Test helper: `fakeSampler(layout, marks: Set<Bubble>)` returns 0.9 for bubbles in the set and 0.05 otherwise.

- [ ] **Step 1: Failing tests**
  - `reads id, set, answers`: mark ID digits 0, 0, 7, set B, and answers [2, 0, 3]. Expect `studentId === '007'`, `set === 'B'`, the answers to be singles [2, 0, 3], and `needsReview === false`.
  - `blank id column → null id + review`: leave ID column 1 empty. Expect `studentId === null` and `needsReview === true`.
  - `doubled answer flags review`: expect `answers[1].kind === 'multiple'` and `needsReview === true`.
  - `sets disabled`: expect `set === null`, `setRow === null`, and `needsReview === false` when everything else is clean.
  - `scoreSheet`: key [2, 0, 3], answers single [2, 1, 3] → `{ score: 2, maxScore: 3, correct: [true, false, true] }`. Blank counts as wrong. With `pointsPerItem = 2`: score 4, max 6. A length mismatch throws.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** both modules.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(omr): read sheet from sampler; feat(grading): scoring`

### Task 6: Native vision pipeline + dev build

**Files:** Create `src/omr/vision.ts`, `eas.json` (development profile). Modify `app.json` (vision-camera plugin + camera permission text).

**Interfaces:**
- Consumes: `SheetLayout`, `PAGE` (Task 2); `Sampler` (Task 5); `decodeQr`, `QrData` (Task 3)
- Produces:
```ts
export interface VisionResult { ok: true; sample: Sampler; qrText: string | null; warpedImageUri: string; } 
export type VisionFailure = { ok: false; reason: 'markers-not-found' | 'image-unreadable' };
export async function processPhoto(photoPath: string, layout?: SheetLayout): Promise<VisionResult | VisionFailure>;
```

Pipeline in react-native-fast-opencv (check the library README for exact call names):
1. Load the image and convert it to grayscale, then apply a Gaussian blur and an adaptive threshold.
2. Find the contours that are filled squares (4 corners, about equal sides, solid). Keep the 4 largest consistent ones and order them TL/TR/BR/BL by position.
3. Perspective-warp the image to `PAGE.width × PAGE.height`.
4. Decode the QR from the warped region at `layout.qr`. If the QR isn't found there, rotate the warp 180° and retry, because the page may be upside down.
5. `sample(b)` = the share of dark pixels inside a circle of radius `0.7 × b.r` at (cx, cy) in the warped, thresholded image.
6. Save the warped image to the cache and return its URI.

Because the QR is needed first to get the layout, `processPhoto` is called without a layout first. It warps and reads the QR, and the caller builds the layout from `decodeQr`. Then the sampler is used.

- [ ] **Step 1:** Run `npx expo install react-native-vision-camera react-native-fast-opencv expo-dev-client expo-print expo-sharing`. Add the vision-camera config plugin to `app.json` with `cameraPermissionText: "Auto Checker uses the camera to scan answer sheets."`
- [ ] **Step 2:** Implement `processPhoto` as described above.
- [ ] **Step 3: Verify:** `npm run typecheck` and `npm test` both pass.
- [ ] **Step 4: Dev build.** The user signs in with `npx eas login`. Run `npx eas build:configure`, then `npx eas build --profile development --platform android`. Expected: a downloadable APK that installs on the phone.
- [ ] **Step 5: Commit:** `feat(omr): on-device marker detection, warp, sampler`

### Task 7: Prototype screens

**Files:** Create `app/_layout.tsx`, `app/index.tsx`, `app/scan.tsx`, `app/result.tsx`

**Interfaces — Consumes:**
- `computeLayout` (Task 2)
- `encodeQr`, `decodeQr`, `renderSheetHtml` (Task 3)
- `processPhoto` (Task 6)
- `readSheet` (Task 5)
- `scoreSheet` (Task 5)

What the screens do:
- **index:**
  - fields: items (default 20), choices (default 4), ID digits (3/4), sets toggle, and a temporary answer key typed as a string like `ABCDA…`
  - **Print sheet:** `Print.printToFileAsync({ html })` → `Sharing.shareAsync(uri)`
  - **Scan:** navigates to scan
- **scan:** a vision-camera `<Camera photo>` with a **Capture** button. It calls `takePhoto()`, then `processPhoto(path)`, then `decodeQr`. On success it builds the layout and runs `readSheet`, then goes to result with the serialized reading.
  - markers not found → message "Couldn't find the sheet corners. Fit all 4 black squares in view."
  - QR null or invalid → "Couldn't read sheet code, rescan."
- **result:**
  - the warped image, with a colored circle drawn over each bubble (green = single, orange = blank, red = multiple)
  - the student ID or "ID unreadable"
  - the set
  - the score against the temporary key
  - a "Needs review" banner when `needsReview` is true

- [ ] **Step 1:** Implement the three screens.
- [ ] **Step 2: Verify:** `npm run typecheck; npm run lint; npm test` all pass. Start `npx expo start --dev-client` and open the app on the phone. Print a 20-item sheet, shade it, scan it, and confirm the ID, answers and score match what was shaded.
- [ ] **Step 3: Commit:** `feat: prototype configure/print/scan/result screens`

### Task 8: Real-photo accuracy check and threshold tuning

**Files:** Create `fixtures/photos/README.md` (what each photo contains), `fixtures/photos/*.jpg`, `fixtures/expected.json`. Modify the `MIN_FILL`/`MARGIN` constants only if the data says to.

- [ ] **Step 1:** Print 6 sheets (20 items/4 choices, 50/5, and 100/6, each with sets on and off). Shade them, including:
  - one light pencil mark
  - one erased-and-changed answer
  - one blank row
  - one doubled row
  - one sheet photographed upside down
  Record what was shaded in `fixtures/expected.json`.
- [ ] **Step 2:** Photograph each sheet 5 times (bright light, dim light, angled ~20°, with a shadow, from far away), for 30+ photos in total.
- [ ] **Step 3:** For each photo, scan it on the device and compare against `expected.json`. Log the fill values the result screen shows (add a debug toggle that lists the raw fills).
- [ ] **Step 4: Pass criteria:**
  - ≥ 99.5% of bubbles decided correctly
  - every blank, doubled or unreadable case flagged (`needsReview`), with no silent wrong answers
  - upside-down photos read correctly
  If not met, adjust `MIN_FILL`/`MARGIN` (and update the Task 4 tests to match the new values) or the sampler radius, then repeat.
- [ ] **Step 5: Commit:** `test: real-photo fixtures and tuned thresholds`

---

## After this plan
Write the next plans in order:
1. Data layer + classes
2. Exams + answer keys
3. Full scan flow with auto-capture
4. Results/filters
5. Item analysis
6. Export
7. Backup
8. Polish/beta/release

Each one reuses `computeLayout`, `readSheet`, `scoreSheet` and `processPhoto` from this plan.
