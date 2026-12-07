# Spreadsheet in the console — design

Date: 2026-12-06 · Status: approved

## Intent
Replace the owner's everyday Google Sheets use with a native kaihuman sheet: one grid per file, basic formulas, fast and pleasant on desktop. Saved to GitHub as readable text like every other kaihuman file. Anything complex stays in another tool.

## Goals
- Open, edit, compute and autosave `*.sheet.csv` files in `apps/console`.
- Basic formulas with Sheets-like syntax and live recalculation.
- Sheets-like keyboard and clipboard behaviour (paste from/to Google Sheets and Excel works).
- Smooth with 10k rows × 26 cols; typing never lags.
- Lightweight: no new runtime dependency; sheet code lazy-loaded.

## Non-goals (v1)
Multiple tabs, xlsx import/export, collaboration/sharing, charts, cell styling (bold, colours, borders), merged cells, mobile editing, named ranges, array formulas.

## Anti-goals
Binary or opaque format; a heavy engine (HyperFormula: ~1 MB, GPL/commercial); input lag; data loss on sync conflicts.

## Constraints
- Monorepo rules in `CLAUDE.md`: TS strict, Biome clean, ESM, tests for all new behaviour, console version bump, docs (`doc/progress.md`, `doc/features.md`, `doc/roadmap.md`).
- Single user, but two devices may edit the same file before sync.

## Approaches
- **A (chosen):** CSV storing raw input + in-repo formula engine + virtualized DOM grid. Portable, row-level diffs, reuses CSV parsing and existing views.
- B: Markdown-table `.sheet.md`. Rejected: escaping, noisy diffs on column realignment, not portable.
- C: A with canvas-rendered grid. Rejected: ~3× UI code, worse editing/accessibility, no gain at expected sizes.

## Design

### File format (`packages/formats`)
- `name.sheet.csv`: RFC 4180 CSV, one row per line, cell = raw input. Formulas start with `=`. A literal text starting with `=` is stored with a leading `'` (Sheets convention). Trailing empty cells/rows trimmed on save. Values are never stored — always computed.
- `name.sheet.json` (optional sidecar, written only once something is set): `{ "version": 1, "columns": { "B": { "width": 120, "format": "currency" } }, "cells": { "C3": { "format": "percent" } }, "freeze": { "rows": 1 } }`. Formats: `number`, `integer`, `currency` (with `currency` code, default EUR), `percent`, `date`, `text`. Unknown fields preserved. Best-effort: saved after the CSV in a separate write; on failure or conflict the sheet still works with defaults. Gets its own JSON key-level merger. Column insert/delete rewrites its keys. `cells` (keyed by A1 address, `{ format?, currency? }`) holds per-cell formats: display uses the cell format, else the column format, else automatic; row/column insert/delete moves or drops them, and the merger treats them key-level like columns. *(builder's call)*
- **Owner decision: formats are per cell, like Google Sheets.** A format detected in typed or pasted text (`12%`, `05.01.2026`) is set on that cell only and never on the column meta; the column format (context menu) stays an explicit choice. Internal copy/paste and fill carry cell formats; clearing content keeps them; the change is undone together with the cell edit.
- Cell-level 3-way structural merger for `.sheet.csv`, registered through `structuralMergers` (`packages/formats/src/merge.ts`). Policy follows existing mergers (`StructuralMergeFn(base, local, remote)`, no core API change): different cells merge cleanly; same cell changed differently on both sides → conflict (return `null`, diff3 fallback). Row/column insert or delete on both sides → `null` (diff3). Serializer must round-trip the file byte-exactly (quoting, line endings) so the merger is not skipped. *(builder's call)*

### Formula engine (`packages/formats/src/sheet/`, pure TS, no DOM)
- Tokenizer + Pratt parser → AST. Operators: `+ - * / ^ &`, unary `-`, `%` postfix, comparisons `= <> < <= > >=`. Literals: numbers, strings, `TRUE/FALSE`.
- References: `A1`, `$A$1`, mixed, ranges `A1:B9`, whole columns `B:B`.
- Functions (v1): SUM, AVERAGE, MIN, MAX, COUNT, COUNTA, ROUND, ABS, IF, IFERROR, AND, OR, NOT, SUMIF, COUNTIF, AVERAGEIF, VLOOKUP, CONCAT, LEN, UPPER, LOWER, TRIM, TODAY, DATE. Registry is a plain map so adding one is one entry + test.
- Values follow Google Sheets semantics *(builder's call)*: types number | string | boolean | error | empty; dates are serial numbers (days since 1899-12-30) shown via format; typed input `2026-01-05` → date serial with date format, `12%` → 0.12 with percent format; `COUNT` counts numbers only; criteria strings like `">5"` parsed Sheets-style; mixed-type comparison numbers < text < booleans.
- Errors: `#REF!`, `#DIV/0!`, `#VALUE!`, `#NAME?`, `#N/A`, `#CYCLE!`.
- Dependency graph with range-level nodes (a range is one dependency, not one edge per cell; whole columns clamp to the used range) and incremental recalculation (only dirty dependents, topological order); cycle detection.
- Reference rewriting for row/column insert/delete and for copy/fill (relative refs shift, `$` refs don't).
- Number/date display formatting for the sidecar formats (`Intl.NumberFormat`).
- API boundary (contract between engine and UI): `createSheet(csv, meta?)` → object with `get(addr) → { input, value, display }`, `set(addr, input)` → changed addrs, `insertRows/deleteRows/insertCols/deleteCols`, `toCsv()`, `size()`.

### Locale (owner decision)
File always stores canonical values: `,` delimiter, `.` decimal, ISO dates, formulas with `,` argument separators. The grid displays and accepts the browser locale (e.g. `1.234,56`); pasted TSV is parsed in the browser locale.

### Encryption (owner decision)
`.sheet.csv.enc` is supported: `SheetView` takes plaintext content + an `onSave` callback (like `contentOverride`/`onSaveOverride` in `FileViewer.tsx`), so encrypted and plain sheets share one code path. Sidecar of an encrypted sheet is not written (defaults only) to avoid leaking structure. *(builder's call)*

### Console UI (`apps/console`)
- `.sheet.csv` files open in a `SheetView` instead of CodeMirror (dispatch in `FileViewer.tsx`); "View source" toggles to the raw editor. Lazy-loaded chunk.
- Grid: row/column headers, virtualized rows and columns (only visible cells in DOM), sticky headers + frozen rows, resizable columns (writes sidecar).
- Formula bar showing raw input of the active cell; editing in cell or bar.
- Keyboard: arrows, Tab/Shift+Tab, Enter/Shift+Enter, type-to-edit, F2, Esc, Delete, Shift+arrows range select, Ctrl/Cmd+A, Ctrl+D fill down, Ctrl+Z/Y undo/redo, Ctrl+Home/End.
- Mouse: click, drag-select, header click selects row/column, context menu for insert/delete row/col and column format.
- Clipboard: copy/paste as TSV (interop with Sheets/Excel), paste shifts relative refs.
- Status bar: Sum / Average / Count of the selection.
- Autosave through `githubFileStore` with the same debounce as the editor; undo stack in memory.
- "New spreadsheet" entry wherever new files are created (`NewFileWizard`), starter: empty `.sheet.csv`.
- Theming via existing `--los-*` CSS variables, works in zen mode.

### Performance targets
- Parse + full compute of 10k × 26 (≈10% formulas) < 200 ms.
- Single edit recalc + repaint (engine + UI) < 16 ms for typical dependency fan-out.
- Sheet chunk < 40 KB gzipped.

## Left to the builder
Internal module layout, virtualization technique, debounce values, exact context-menu wording, test structure.
