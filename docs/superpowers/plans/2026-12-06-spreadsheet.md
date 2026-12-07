# Spreadsheet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `*.sheet.csv` files open in the console as a fast spreadsheet with basic formulas, saved as plain CSV.

**Architecture:** Pure-TS engine in `packages/formats/src/sheet/` (parser, evaluator, dependency graph, model, locale, mergers) behind the `SheetModel` contract in `packages/formats/src/sheet/types.ts`. Console `SheetView` (Preact + signals, virtualized DOM grid) consumes only that contract. Three parts run in separate sessions/branches: A engine, B UI (parallel, against a fake model), C integration.

**Tech Stack:** TypeScript strict, Preact, @preact/signals, Tailwind, Vitest, Biome. No new runtime dependency.

**Spec:** `docs/superpowers/specs/2026-12-06-spreadsheet-design.md`

## Global Constraints
- No new runtime dependency; no HyperFormula.
- File: RFC 4180, `,` delimiter, `.` decimal, ISO dates, formulas with `,` arg separators; literal text starting with `=` stored as `'=`. Never store computed values.
- Locale only affects display and user input; `toCsv()` output is locale-independent.
- `.sheet.csv.enc` supported; encrypted sheets never write a sidecar.
- Perf: parse + full compute 10k×26 (~10% formulas) < 200 ms; single edit recalc+repaint < 16 ms; sheet chunk < 40 KB gzip, lazy-loaded.
- Repo rules (`CLAUDE.md`): ESM `.js` relative imports, zero Biome warnings, zero type errors, tests for all behaviour, never skip tests. Commit messages end with the session's attribution lines.

## Review Focus
1. Round-trip: open → save with no edit must produce a byte-identical file (quoted cells with commas/newlines/quotes, CRLF, trailing empty cells). Test in A5.
2. Pasting from Google Sheets/Excel in a `de-DE` browser: `1.234,56` → 1234.56, `12,5%` → 0.125, `05.01.2026` → date. Test in A6 + B4.
3. Deleting a row/column referenced by formulas → `#REF!`, not a crash or silent wrong value; ranges shrink. Test in A5.
4. Formula typed with errors (`=SUM(A1:`, `=FOO(1)`, `=1/0`) shows an error value, input preserved, editing continues. Test in A2/A4.
5. Encrypted sheet saves only through `onSave`, no sidecar write, no plaintext in `githubFileStore`. Test in B7.

---

## Part A — Engine (`packages/formats`, branch `claude/sheet-engine`)

### Task A1: Addresses and value coercion
**Files:** Create `packages/formats/src/sheet/addr.ts`, `values.ts`; tests alongside (`*.test.ts`).
**Interfaces — Produces:**
- `colToLetters(col: number): string` (0→"A", 26→"AA"), `lettersToCol(s: string): number`, `parseA1(s: string): CellAddr | null`, `toA1(a: CellAddr): string`.
- `toNumber(v: CellValue): number | SheetErrorCode` (empty→0, bool→0/1, numeric string→number else `#VALUE!`), `toText(v)`, `toBool(v)`, `compareValues(a, b): -1|0|1` (number < string < boolean; strings case-insensitive).
- `parseLiteral(input: string): CellValue` for canonical non-formula input (`"12.5"`→number, `"TRUE"`→boolean, `"2026-01-05"`→number serial 46027 (days since 1899-12-30), `"'=x"`→string `=x`, `""`→empty).
- [ ] Tests: `colToLetters(0)==='A'`, `(25)==='Z'`, `(26)==='AA'`, `(701)==='ZZ'`; round-trip 0..2000; `parseA1('$B$3')` → `{row:2,col:1}`; `parseLiteral('2026-01-05')` → `{kind:'number',value:46027}`; `compareValues(num 5, str 'a') === -1`. Run `pnpm --filter @kaihuman/formats test sheet` → FAIL, implement, → PASS, commit.

### Task A2: Tokenizer and parser
**Files:** Create `sheet/parse.ts`, `parse.test.ts`.
**Interfaces — Produces:** `type Expr` (discriminated union: `num`, `str`, `bool`, `ref {addr, absRow, absCol}`, `range {from, to}` (whole column = rows 0..∞ marked `wholeCol`), `unary`, `binary {op}`, `percent`, `call {name, args}`, `error {code}`); `parseFormula(src: string): Expr` (src without leading `=`; never throws — syntax error → `{type:'error', code:'#NAME?'}` for unknown idents, `#VALUE!` otherwise); `formulaRefs(e: Expr): Array<CellAddr | RangeRef>`.
- Pratt precedence (low→high): comparison `= <> < <= > >=`, `&`, `+ -`, `* /`, `^` (right-assoc), unary `-`, postfix `%`.
- [ ] Tests: `=1+2*3^2` AST shape; `=-2^2` → 4 (Sheets: unary binds tighter); `=SUM(A1:B2, 3)`; `=B:B`; `="a""b"` string with quote; `=SUM(A1:` → error node; function names case-insensitive. FAIL → implement → PASS → commit.

### Task A3: Function library
**Files:** Create `sheet/functions.ts`, `functions.test.ts`.
**Interfaces — Produces:** `type SheetFn = (args: FnArg[], ctx: EvalCtx) => CellValue` where `FnArg = { kind: 'value'; value: CellValue } | { kind: 'range'; values: CellValue[][] }`; `EvalCtx = { today(): number }`; `FUNCTIONS: Record<string, SheetFn>`; `matchesCriterion(v: CellValue, criterion: CellValue): boolean` (`">5"`, `"<>x"`, `"=a"`, plain value equality, `*`/`?` wildcards on text).
- Functions: SUM, AVERAGE, MIN, MAX, COUNT, COUNTA, ROUND, ABS, IF, IFERROR, AND, OR, NOT, SUMIF, COUNTIF, AVERAGEIF, VLOOKUP (exact match when 4th arg FALSE, sorted approximate otherwise), CONCAT, LEN, UPPER, LOWER, TRIM, TODAY, DATE.
- Range aggregation ignores text/booleans/empty (Sheets); direct value args coerce. Errors in args propagate (except IFERROR).
- [ ] Tests (one `describe` per function, ≥2 cases each incl. error propagation): `SUM(range[1,'x',TRUE])`→1; `AVERAGE` of empty range → `#DIV/0!`; `COUNTIF(range,">5")`; `VLOOKUP(3,tbl,2,FALSE)` miss → `#N/A`; `DATE(2026,1,5)`→46027; `ROUND(2.345,2)`→2.35. FAIL → implement → PASS → commit.

### Task A4: Evaluator and dependency graph
**Files:** Create `sheet/graph.ts`, `eval.ts`, tests.
**Interfaces — Consumes:** A1–A3. **Produces (internal):** `class DepGraph { setDeps(cell: number, refs: Array<CellAddr|RangeRef>): void; dependentsOf(cells: number[]): number[] /* topo order, transitive */; cyclic(cell: number): boolean }` with cell key `row * 16384 + col`; `evaluate(e: Expr, read: (a: CellAddr) => CellValue, readRange: (r: RangeRef) => CellValue[][], ctx: EvalCtx): CellValue`.
- Ranges are single graph nodes indexed by column interval + row interval; a cell change looks up ranges covering it (interval index per column). Whole-column ranges clamp to used rows at evaluation time.
- Cells in a cycle → `#CYCLE!`; cells depending on them → `#CYCLE!` too.
- [ ] Tests: chain A1←A2←A3 update recomputes in order; diamond deps computed once; `A1=B1, B1=A1` both `#CYCLE!` and breaking the cycle recovers; `SUM(A:A)` updates when A500 set; `=1/0` → `#DIV/0!`. Commit.

### Task A5: SheetModel
**Files:** Create `sheet/model.ts`, `sheet/csv-io.ts`, `sheet/shift.ts`, `sheet/index.ts`; tests. Modify `packages/formats/package.json` exports: add `"./sheet": "./src/sheet/index.ts"`.
**Interfaces — Produces:** `createSheet(csv: string, opts?: CreateSheetOptions): SheetModel` (types.ts); `shiftFormula(input: string, dRow: number, dCol: number): string` (relative refs move, `$` refs fixed, out of bounds → `#REF!`); `rewriteForStructure(input, op: {axis:'row'|'col', at, count, kind:'insert'|'delete'}): string`. `index.ts` re-exports types, `createSheet`, `shiftFormula`, `parseSheetMeta`, `toLocalInput`, `fromLocalInput`, `formatValue`, mergers.
- `csv-io.ts` keeps per-row original line text and line ending; `toCsv()` re-emits untouched rows verbatim and serializes changed rows minimally quoted, preserving the file's dominant line ending and trailing newline.
- [ ] Tests: byte-identical round-trip for fixtures with quoted commas, embedded newlines, `""`, CRLF, no trailing newline; `set` returns changed dependents; `deleteRows` over a referenced row → `#REF!`, range `A1:A10` with row 5 deleted → `A1:A9`; `insertCols(1,1)` shifts `=C1` → `=D1` and sidecar column keys; `shiftFormula('=A1+$B$1',1,1)==='=B2+$B$1'`; `setMany` triggers one recalc (spy). Commit.

### Task A6: Locale input/display and sidecar
**Files:** Create `sheet/locale.ts`, `sheet/meta.ts`; tests.
**Interfaces — Produces:** `fromLocalInput(text: string, locale: string): { input: string; format?: ColumnFormat }` (user/paste text → canonical; `de-DE`: `1.234,56`→`1234.56`, `12,5%`→`0.125` + percent, `05.01.2026`→`2026-01-05` + date; formulas: `;` arg separators and `,` decimals converted when locale decimal is `,`); `toLocalInput(input: string, locale: string): string` (inverse, for the edit box); `formatValue(v: CellValue, meta: ColumnMeta | undefined, locale: string): string` (Intl, cached formatters; numbers without format: up to 10 significant digits); `parseSheetMeta(json: string | null): SheetMeta` (invalid → defaults, unknown keys → `extra`); `serializeSheetMeta(m: SheetMeta): string | null` (null when defaults).
- [ ] Tests: the de-DE cases above both directions; `en-US` `1,234.56`→`1234.56`; function names stay English in every locale; `=SUM(A1;2,5)` in de-DE → `=SUM(A1,2.5)`; currency EUR de-DE display `1.234,56 €`; meta round-trip keeps unknown keys. Commit.

### Task A7: Mergers and performance
**Files:** Create `sheet/merge.ts`, `sheet/perf.test.ts`; Modify `packages/formats/src/merge.ts:267` add `'.sheet.csv'` and `'.sheet.json'` entries.
**Interfaces — Produces:** `mergeSheetCsv(base, local, remote): StructuralMergeResult | null` (cell-wise; same cell changed differently → `{clean:false}`; row/col count changed on both sides → `null`); `mergeSheetMeta(base, local, remote)` (key-level per column; same key differs → `{clean:false}`).
- [ ] Tests: disjoint cell edits merge; same-cell conflict; both sides added rows → null; meta merges widths on different columns. Perf test: generate 10k×26 with 10% `=SUM(Ax:Cx)`-style formulas, assert `createSheet` < 200 ms and single `set` < 5 ms (engine share of 16 ms budget); mark with generous CI multiplier env `SHEET_PERF_FACTOR` (default 1, CI 3). Commit, push branch.

## Part B — UI (`apps/console`, branch `claude/sheet-ui`)

Build against `SheetModel` from `packages/formats/src/sheet/types.ts`. Until Part A merges, tests use `apps/console/src/components/sheet/fake-sheet.ts` (`createFakeSheet(rows: string[][]): SheetModel`, value = parsed literal, display = input); after merge, the integration part swaps to `createSheet`.

### Task B1: Virtualized grid
**Files:** Create `apps/console/src/components/sheet/{SheetView.tsx,Grid.tsx,viewport.ts,fake-sheet.ts}` + tests.
**Interfaces — Produces:** `SheetView(props: { content: string; meta?: string | null; locale?: string; readOnly?: boolean; onSave: (csv: string, metaJson: string | null) => void; createModel?: (csv: string, opts: CreateSheetOptions) => SheetModel })`; `visibleRange(scrollTop, scrollLeft, viewportH, viewportW, rowH, colWidths: number[], overscan = 4): {r0,r1,c0,c1}` (binary search over cumulative col widths).
- Fixed row height 24 px, default col width 100 px; sticky row/col headers; frozen rows from meta; at least 50 rows/26 cols beyond the used range for growth. Render cells absolutely positioned inside a sized spacer; only visible range in DOM. Colours from `--los-*` vars.
- [ ] Tests: `visibleRange` math (unit); rendering 10k-row fake model puts < 1500 cell nodes in DOM; scroll updates rows. Commit.

### Task B2: Selection and keyboard navigation
**Files:** Create `sheet/selection.ts` (pure reducer) + test; Modify `Grid.tsx`.
**Interfaces — Produces:** `type Selection = { anchor: CellAddr; focus: CellAddr }`; `reduceKey(sel: Selection, key: KeyInput, bounds): Selection` covering arrows, Shift+arrows, Tab/Shift+Tab, Enter/Shift+Enter, Ctrl/Cmd+arrows (jump to data edge), Ctrl+Home/End, Ctrl+A. Mouse: click, shift-click, drag, header click selects row/column.
- [ ] Tests: table-driven reducer cases for each key; jump-to-edge over gaps. Commit.

### Task B3: Editing, formula bar, undo
**Files:** Create `sheet/FormulaBar.tsx`, `sheet/history.ts` + tests; Modify `Grid.tsx`, `SheetView.tsx`.
**Interfaces — Produces:** `History` with `push(change: Array<{addr, before, after}>)`, `undo()`, `redo()` (cap 200).
- Type-to-edit replaces, F2/double-click/Enter edits with caret at end, Esc cancels, Enter commits and moves down, Tab right. Edit box shows `toLocalInput`, commit applies `fromLocalInput` (if it returns a format and the column has none, set it). Delete/Backspace clears selection. Cell edit and formula bar stay in sync. Ctrl/Cmd+Z / Ctrl+Y / Cmd+Shift+Z.
- Autosave: `onSave(model.toCsv(), model.toMetaJson())` debounced 800 ms after last change and on unmount/blur.
- [ ] Tests (Testing Library): type `5` Enter → cell shows 5, focus moves down; Esc restores; undo/redo restores input; onSave called once after burst of edits (fake timers). Commit.

### Task B4: Clipboard and fill
**Files:** Create `sheet/clipboard.ts` + test; Modify `Grid.tsx`.
**Interfaces — Produces:** `selectionToTsv(model, sel, locale): string` (display text for values, raw localized input for formulas only when copying internally — store an internal clipboard of canonical inputs + origin to shift on paste); `parseTsv(text: string): string[][]` (handles quoted cells from Sheets/Excel).
- Paste: from internal clipboard → `shiftFormula` by offset; external → `fromLocalInput` per cell; uses `setMany`. Single value pasted into multi-cell selection fills it. Ctrl+D fills down from the top row of the selection (shifted formulas), Ctrl+R fills right.
- [ ] Tests: `parseTsv` with quoted multiline cell; de-DE external paste `1.234,56\t12,5%` → inputs `1234.56`, `0.125`; internal copy of `=A1` pasted one row down → `=A2`; Ctrl+D. Commit.

### Task B5: Structure and column formats
**Files:** Create `sheet/ContextMenu.tsx`; Modify `Grid.tsx`.
- Column resize by dragging header border (min 40 px) → `setColumnMeta`. Context menu on cells/headers: insert row above/below, delete rows, insert col left/right, delete cols, column format submenu (Automatic, Number, Integer, Currency, Percent, Date, Text).
- [ ] Tests: delete row via menu calls `deleteRows` and pushes undoable change; set format updates display; resize writes width. Commit.

### Task B6: Status bar
**Files:** Create `sheet/StatusBar.tsx` + test; Modify `SheetView.tsx`.
- Shows Sum, Average, Count of numeric values in selection (formatted with first selected column's format, locale) when ≥2 cells selected; otherwise active cell address.
- [ ] Test: selecting 1,2,3 shows Sum 6, Average 2, Count 3. Commit, push branch.

## Part C — Integration (branch `claude/jolly-ptolemy-9b2hh2`, after A and B are merged into it)

### Task C1: Wire into console
**Files:** Modify `apps/console/src/components/FileViewer.tsx`, `apps/console/src/pages/Dashboard.tsx:449-470` (add `.sheet.csv` to widget suffixes; `.enc` already covered), the place that maps `.stocks.csv` etc. to their widget renderers (locate with `grep -rn "stocks.csv" packages/ui/src apps/console/src`), `packages/ui/src/LifeOS/Organisms/NewFileWizard.tsx` (entry `{id:'sheet', name:'Spreadsheet', description:'Grid with formulas', icon: Table, extension:'.sheet.csv', defaultContent:''}`).
- `SheetView` loaded with `lazy(() => import(...))` + `Suspense`; plain files read content and sidecar via `githubFileStore` (sidecar path = csv path with `.csv`→`.json`; missing → null), save CSV then sidecar (best-effort, log on failure). Encrypted: use `contentOverride`/`onSaveOverride`/`EncryptedTileWrapper` path, ignore sidecar. "View source" toggle opens `CodeMirrorEditor`. Locale = `navigator.language`. Replace `fake-sheet` default with `createSheet`.
- [ ] Tests: FileViewer renders SheetView for `x.sheet.csv` and for decrypted `x.sheet.csv.enc` with no sidecar write; NewFileWizard lists Spreadsheet. Build: `pnpm --filter @kaihuman/app-console build`, check sheet chunk gzip < 40 KB. Commit.

### Task C2: Release hygiene
- [ ] `pnpm --filter @kaihuman/app-console version:bump`; commit `version.json`, `src/version.ts`.
- [ ] Docs: `doc/progress.md` dated entry; `doc/features.md` console row (Spreadsheet `.sheet.csv`, formulas list, locale, encryption); `doc/roadmap.md` add+tick item.
- [ ] `pnpm run check` and `pnpm -r test` green; whole-branch review (`superpowers:requesting-code-review`); open one PR.
