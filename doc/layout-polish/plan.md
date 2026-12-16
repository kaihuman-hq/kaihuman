# Layout polish implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development or superpowers:executing-plans, task by task. Steps use `- [ ]`.
> Read this shared header + your own track only. Track A = console. Track B = extension.

**Goal:** Console and extension markup match the kaihuman brand (Inter, type scale, surface ladder, neutral data, one lime), light and dark.

**Architecture:** Fix fonts and theme first. Then tokens, then atoms, then sweep screens onto atoms. Blanket CSS overrides go last. Two tracks, no shared file edits.

**Tech stack:** Preact, Tailwind 4 (+ JS preset), Biome, Vitest (jsdom), Playwright for shots.

**Spec:** `doc/layout-polish/round-2.md` (section 4 = target values, section 5 = risks). `round-1.md` = finding numbers `#n`; round 2 = `N n`. Brand repo: `/home/claude/brand` (`foundations/principles.md`, `desktop/mockups/settings.html`). Values not repeated here: take them from round-2 section 4, exact.

Short paths: `UI` = `packages/ui/src/LifeOS`, `W` = `UI/Organisms/Widgets`, `CON` = `apps/console/src`, `EXT` = `apps/browser-extension/src`, `S` = `doc/layout-polish/scripts`.

## Global constraints

- Base branch `claude/project-thread-mijd6k`. A works on `claude/layout-polish-console`, B on `claude/layout-polish-extension`.
- A edits only `packages/ui`, `packages/config`, `apps/console` (+ one line in `packages/core`, task A2). B edits only `apps/browser-extension/**`. Neither edits `doc/layout-polish/scripts`.
- Owner decisions, final: (1) no lime inside widget cards; timer Start / Stop = secondary; lime only for compose, true primary CTA, unread dot. (2) Dashboard 3 wide columns at 1440. (3) Shell = flat `--k-bg` page, cards on it, no big card sheet. (4) Stored `nexus` / `amethyst` still accepted, both mean Dark; picker shows Light / Dark / System only.
- Light theme must work. Never pin dark.
- Inter 400 / 500 / 600 only. Text floor 12 px (kbd 11.5). Sentence case in source strings. No `uppercase`, no `tracking-*`, no `.toUpperCase()` for display.
- Done per task = zero Biome warnings, zero type errors, tests pass. Never skip or delete a test. A test tied to a class or caps string changes with it (same commit).
- New tests assert roles, text, `aria-*`, `data-*`. Not class names.
- No new packages. `devDependencies` only in root `package.json`. ESM, `.js` in relative Node imports.
- Touch only what the task names. No drive-by refactor.
- No console version bump in tracks. Main session bumps once at final merge.
- Commits end with the attribution lines of your session. One commit per task.

## Commands (turbo broken here; use these)

| What | Track A | Track B |
|---|---|---|
| Build | `pnpm -r --filter "@kaihuman/app-console..." run build` | `pnpm -r --filter "browser-extension..." run build` (runs `tsc -b` = type check) |
| Lint | `pnpm -r --filter @kaihuman/ui --filter @kaihuman/config --filter @kaihuman/app-console run lint` | `pnpm exec biome check apps/browser-extension` (package has no lint script) |
| Types | `pnpm --filter @kaihuman/app-console run check-types` and `pnpm --filter @kaihuman/ui exec tsc --noEmit` | in build |
| Test | `pnpm -r --filter @kaihuman/ui --filter @kaihuman/app-console run test` (+ `@kaihuman/core` in A2) | `pnpm --filter browser-extension run test` |
| Format fix | `pnpm exec biome check --write <paths>` | same |

## Shots

- A: `node S/shoot-console.mjs <label> [view ...]`. Views: `dashboard dashboard-full files menu settings stream ideas shortcuts business board tasks analytics knowledge clients`. Demo mode, 1440x900, light + dark.
- B: `node S/shoot-ext.mjs <label>`. Pages: new tab, popup, side panel, `chrome.*` stubbed.
- Needs a build first. Output `$TMPDIR/lp/<label>/` (or `LP_OUT=<dir>`). Not committed.
- If Chromium missing: `pnpm exec playwright install chromium`, or `LP_CHROMIUM=<binary path>`.
- Each script prints JSON metrics (fonts, text under 12 px, caps strings, grid columns, failed requests). Tasks name the value to reach.
- First step of each track: shoot label `before`. Keep it.

## Task close (every task, in this order)

1. Build, lint, types, test (table above). All clean.
2. Shoot `after-<task id>` with the views the task names. Open before + after PNG, both themes. Check: nothing clipped, nothing overlapping, light readable, metric reached.
3. Commit. Message given in task.

## Review focus (cases no single task owns; test named in the owning task)

1. Stored theme `amethyst` or unknown string: app shows Dark / System, value on disk not rewritten until user picks. A2.
2. System theme flips while app open: app follows without reload. A2.
3. Tile with odd path (`notes.md` in root, no kind suffix, dots in name): title not empty. A5.
4. Stored expanded tile: still bigger than its default after grid change. A5.
5. Long title / long text in new card header and rows: ellipsis, no layout push. A4, B2.

---

# Track A: console (`claude/layout-polish-console`)

Order: A0 to A5 strict. A6 to A12 any order after A5. A13, A14 last. Shared-file edits (`packages/ui/src/styles.css`, `UI/styles.css`, `packages/config/tailwind-preset.js`) change extension output too: fine, B re-shoots after merge. Do not test or fix the extension here.

### A0: Baseline (haiku)

- [ ] Cut branch from `claude/project-thread-mijd6k`. Build. `LP_FORCE_THEME=1 node S/shoot-console.mjs before`. Save the metrics output in the task notes.

### A1: Ship Inter (sonnet). Closes #1.

**Files:** create `packages/ui/src/fonts/` (copy 6 `inter-*.woff2` + `OFL.txt` from `EXT/fonts/`), `packages/ui/src/fonts.css`, `packages/ui/src/fonts.test.ts`, `CON/fonts-entry.test.ts`. Modify `packages/ui/package.json` (export `"./fonts.css": "./src/fonts.css"`), `CON/main.tsx`, `packages/ui/.storybook/preview.ts`, `apps/console/vite.config.ts`.

- [ ] Tests first. `fonts.test.ts` (`// @vitest-environment node`): `fonts.css` has exactly 6 `@font-face`; weights are only 400, 500, 600; every `url("./fonts/x")` file exists. `fonts-entry.test.ts`: `CON/main.tsx` source imports `@kaihuman/ui/fonts.css`; no other `.css` under `CON` or `packages/ui/src` contains `/fonts/inter`. Run: fail.
- [ ] `fonts.css`: the 6 `@font-face` rules from `EXT/brand.css:5-51`, verbatim. Rule: font CSS is imported by a JS entry, never through a nested CSS `@import` (URL not rebased, that is the extension bug).
- [ ] `CON/main.tsx`: `import '@kaihuman/ui/fonts.css';` right after `./index.css`. Storybook preview: `import '../src/fonts.css';`.
- [ ] `vite.config.ts` workbox: `globPatterns: ['**/*.{js,css,html,woff2}']`.
- [ ] Verify: `ls apps/console/dist/assets/*.woff2 | wc -l` = 6. Shot `dashboard`: metric `interFaces` >= 2, `failed` empty.
- [ ] Commit `fix(console): ship Inter`.

### A2: Theme = Light / Dark / System (sonnet). Closes #22, N3. Decision 4.

**Files:** create `UI/theme.ts`, `UI/theme.test.ts`, `UI/Organisms/SettingsView.theme.test.tsx`. Modify `UI/Layouts/MainApp.tsx:293-333`, `UI/Organisms/SettingsView.tsx:184-201`, `CON/App.tsx:87-89`, `CON/main.tsx`, `packages/core/src/demo/seed.ts:455` (delete `theme: 'nexus'`; only allowed `packages/core` edit), comments in `packages/ui/src/brand-tokens.css:2` and `cascivo.css:5`. Export `theme.ts` from `packages/ui/src/index.ts`.

**Produces:**

```ts
export type ThemeChoice = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';
export function choiceOf(stored: string | null | undefined): ThemeChoice; // light -> light; nexus, amethyst, dark -> dark; else system
export function storedOf(choice: ThemeChoice): 'light' | 'nexus' | undefined; // dark -> 'nexus', system -> undefined
export function resolveTheme(choice: ThemeChoice, systemDark: boolean): ResolvedTheme;
export const resolvedTheme: Signal<ResolvedTheme>; // initial: localStorage 'lifeos-theme' + matchMedia
export function applyTheme(stored: string | null | undefined): void;
```

Config type stays `'nexus' | 'light' | 'amethyst'`; System = key absent. No migration.

- [ ] Tests first. `theme.test.ts`: `choiceOf` for `'nexus'`, `'amethyst'`, `'dark'` = `'dark'`; `'light'` = `'light'`; `undefined`, `null`, `'bogus'` = `'system'`. `storedOf` as above. `resolveTheme('system', true)` = `'dark'`. `applyTheme('amethyst')`: `<html data-theme>` = `'dark'`, `resolvedTheme.value` = `'dark'`, localStorage `lifeos-theme` = `'amethyst'` (not rewritten). `applyTheme(undefined)` with matchMedia light: attribute `'light'`, localStorage key removed. matchMedia `change` event after `applyTheme(undefined)`: attribute follows. Settings test: exactly 3 theme buttons, text `Light`, `Dark`, `System`; with `config.theme = 'amethyst'` the `Dark` button has `aria-pressed="true"`; click `System` calls update with `theme` undefined; click `Dark` with `'nexus'`.
- [ ] Implement `theme.ts`. `applyTheme` sets `<html data-theme>` to the resolved value (`light` / `dark`), never the legacy name.
- [ ] `MainApp.tsx`: replace the effect body. Config loaded: `applyTheme(config.theme)`. Config not loaded: `applyTheme(localStorage 'lifeos-theme')`.
- [ ] `App.tsx` root: `data-theme={resolvedTheme.value}`; `font-mono` to `font-sans`.
- [ ] `main.tsx`: add `import '@cascivo/themes/light.css';` before `dark.css`. Check `node_modules/@cascivo/themes/src/light.css` is scoped to `[data-theme='light']`; if it targets `:root`, keep it first so dark wins.
- [ ] Verify: shoot all views, no `LP_FORCE_THEME`. Light metric: `htmlTheme` and `rootTheme` = `light`. Open `knowledge-light` and a file view: editor readable (`--cascivo-editor-*`). Dark unchanged vs `before`.
- [ ] Commit `fix(console): light, dark, system theme; legacy names map to dark`.

### A3: Tokens, surface ladder, scrollbars (sonnet). Closes #2, #13, N2. Decision 3.

**Files:** modify `packages/ui/src/brand-tokens.css` (new block, marked `/* derived: not in brand repo */`, after the copied block), `packages/config/tailwind-preset.js`, `UI/styles.css:93-108`, `packages/ui/src/styles.css:8-34`, `CON/index.css:44-72`, `CON/App.tsx:89,95`, `UI/Organisms/StatusBar.tsx:672`, `UI/Layouts/MainApp.tsx:1433`, page roots in `UI/Templates/*.tsx` and `CON/pages/*.tsx`, `CON/components/DemoBanner.tsx:15`. Create `packages/ui/src/tokens.test.ts`.

**Produces:** CSS vars `--k-shadow-card`, `--k-data-0` .. `--k-data-4`. Tailwind keys `text-k-display`, `text-k-title`, `text-k-headline`, `text-k-row`, `text-k-body`, `text-k-ui`, `text-k-meta`, `text-k-time`, `text-k-chip`, `text-k-kbd`.

- [ ] Test first (`tokens.test.ts`, node env): `brand-tokens.css` defines `--k-shadow-card` and `--k-data-0..4`; the dark selectors (`[data-theme="dark"]` and the `prefers-color-scheme: dark` block) set `--k-shadow-card: none`. Preset `theme.extend.fontSize` has the 10 keys; `['k-meta']` equals `['13px', { lineHeight: '18px', fontWeight: '400' }]`; `['k-display']` equals `['34px', { lineHeight: '40px', letterSpacing: '-0.6px', fontWeight: '600' }]`. Fail.
- [ ] Tokens: `--k-shadow-card` = `var(--k-lift-1)` light, `none` dark. Data ramp: 0 `--k-paper2`, 1 `--k-ring-lo`, 2 `--k-ring-mid`, 3 `--k-ring-hi`, 4 `--k-fg`.
- [ ] Preset `fontSize`: 10 keys, values from round-2 4.1 (size, line, tracking, weight).
- [ ] Ladder: root (`App.tsx:89`) bg `--k-pane`, `md:pl-[248px]`. `.kh-shell` bg `--k-bg`, radius 20, no shadow. `html, body` bg `--k-pane`. Sidebar `md:w-[248px]`. `DemoBanner` `md:left-[248px]`.
- [ ] `.glass-tile` and tile class: bg `--k-card`, 1 px `--k-edge`, `box-shadow: var(--k-shadow-card)`, hover = border `--k-line2` (no shadow jump). `--los-border` maps to `--k-edge`.
- [ ] No page paints its ground: remove `bg-[var(--los-bg)]` / `--los-card` / `--los-pane` from `MainApp.tsx:1433` and from the root element of each template and page (grep `bg-\[var\(--los-(bg|card|pane)\)\]`; root elements only, not cards).
- [ ] Scrollbars: one rule set in `packages/ui/src/styles.css`: 8 px, thumb `--k-line2`, radius 999, track transparent, Firefox `scrollbar-width: thin; scrollbar-color: var(--k-line2) transparent`. Delete the set in `CON/index.css`.
- [ ] Verify: shoot all. Metric `shellBg` = `rgb(25, 25, 25)` dark, `rgb(247, 247, 246)` light, on every page shot the ground is the same. Tiles lighter than ground in both themes, 1 px edge visible in dark.
- [ ] Commit `feat(ui): surface ladder, type scale keys, data ramp, one scrollbar`.

### A4: Atoms (sonnet, two commits). Closes #9 base, N11.

**Files:** create in `UI/Atoms/`: `Button.tsx` (+ `IconButton`), `Chip.tsx`, `Segmented.tsx`, `Field.tsx` (+ `Select`, `Textarea`), `Kbd.tsx`, `Card.tsx` (+ `CardHeader`), `PageHeader.tsx` (+ `SectionHead`), `Row.tsx`, `Stat.tsx`, `EmptyState.tsx`, `controls.test.tsx`, `layout.test.tsx`. Modify `UI/Atoms/Typography.tsx`, `UI/Atoms/Atoms.stories.tsx`, `packages/ui/src/index.ts`.

**Produces** (visual spec: round-2 4.4, 4.6; every atom sets `data-kind` / `data-size` where it has kinds):

```ts
Button(p: JSX.HTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'md' | 'sm'; disabled?: boolean }) // default secondary, md, type="button"
IconButton(p: ... & { label: string; size?: 40 | 32 | 28; kind?: 'ghost' | 'glass' }) // aria-label + title = label
Chip(p: { kind?: 'neutral' | 'selected' | 'warn' | 'label'; hue?: number; children: ComponentChildren })
Segmented<T extends string>(p: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) // role radiogroup / radio, aria-checked
Field | Select | Textarea(p: native props & { label?: string })
Kbd(p: { children: ComponentChildren })
Card(p: { as?: 'div' | 'section' | 'li'; class?: string; children: ComponentChildren } & native props)
CardHeader(p: { title: string; subtitle?: string; tooltip?: string; actions?: ComponentChildren }) // h2; actions shown on hover / focus-within, always on touch
PageHeader(p: { title: string; eyebrow?: string; actions?: ComponentChildren }) // h1
SectionHead(p: { title: string; meta?: ComponentChildren }) // h2
Row(p: { title: ComponentChildren; body?: ComponentChildren; meta?: ComponentChildren; right?: ComponentChildren; onClick?: () => void; href?: string })
Stat(p: { value: string; label: string; hero?: boolean })
EmptyState(p: { icon: ComponentChildren; title: string; text?: string; action?: ComponentChildren })
```

- [ ] `controls.test.tsx` first: Button default `type="button"`, `data-kind="secondary"`; `disabled` blocks click; IconButton has `aria-label`; Segmented renders one `radiogroup` named by `label`, checked option `aria-checked="true"`, click calls `onChange` with the value, arrow keys move; Field label is linked (`getByLabelText`); Chip `kind="label"` with `hue` renders a dot element `data-dot`. Implement. Stories. Commit `feat(ui): control atoms`.
- [ ] `layout.test.tsx` first: CardHeader renders `h2` with title, `title` attribute = `tooltip`; 200-char title keeps one line (`data-truncate` on the heading); PageHeader renders one `h1`; Row with `href` renders a link, with `onClick` a button; EmptyState renders title + action. Typography: `MonoHeader`, `MonoText`, `MonoLabel` keep names, render `text-k-headline`, `text-k-body`, `text-k-meta` (assert via existing usage still rendering text; no class assert). Implement. Stories. Commit `feat(ui): layout atoms, Typography on brand scale`.
- [ ] Verify: shoot `dashboard`, `board`. Text changes size app-wide through Typography: check nothing clips badly; note clipped widgets for A7 to A9.

### A5: Dashboard frame (sonnet). Closes #3, #6, #11, #19, #20, #21. Decision 2.

**Files:** create `UI/Layouts/tile-layout.ts`, `UI/Layouts/tile-layout.test.ts`. Modify `UI/Layouts/MainApp.tsx` (`:1329-1331` grid class, `:1699` grid, `:1731,1753` tile wrappers, `:3454-3510` header in `TileContentStructure`, `:3600-3607` sizes, `:3497` `text-white` / `bg-white/10`), `UI/Molecules/Tile.tsx:38-71`, `CON/components/DemoBanner.tsx`.

**Produces:**

```ts
export function tileTitle(path: string): { title: string; subtitle: string; kind: string }; // kind '' when none
export type TileSpan = { cols: 1 | 2; rows: 1 | 2 | 3 };
export function tileSpan(kind: string, expanded: boolean): TileSpan;
```

- [ ] Tests first. `tileTitle('Areas/Habits/quit-smoking.habit.csv')` = `{ title: 'quit-smoking', subtitle: 'Habit · Areas/Habits', kind: 'habit' }`. `'.kh/projects.todos.md'` = `projects`, `Todos · .kh`, `todos`. `'notes.md'` = `notes`, `''`, `''`. `'a/v1.2.plan.md'` title `v1.2`. `'a/.hidden'` title `.hidden` (never empty). `tileSpan`: S (1x1) for `boardoverview`, countdown, single stat; L (2x2) for charts, tables, `budget`, `stocks`; M (1x2) for all else and for `''`. Expanded = next size: S to M, M to L, L to XL (2x3), XL stays. Use the real kind suffixes found in the tile renderer switch.
- [ ] Grid: `grid-template-columns: repeat(auto-fill, minmax(320px, 1fr))`, gap 16, `grid-auto-rows: 152px`, `grid-auto-flow: dense`, max width 1280, left aligned. Tile gets `grid-column: span cols; grid-row: span rows`. Drop `pb-[100%]` (3 sites). Mobile keeps `h-44` and current expanded rule.
- [ ] Tile = `Card` + `CardHeader` (title, subtitle from `tileTitle`, `tooltip` = full path). Controls = `IconButton` 28, icon 16 stroke 1.7, order expand then more. Remove the 8 px circle and folder diamond. Path also in the tile menu. Same in `Molecules/Tile.tsx`.
- [ ] Page: `PageHeader` with dashboard name above the grid. Page padding 40 / 40 (24 under 1280) / 32 bottom.
- [ ] Demo banner: when shown, root gets `--kh-banner-h: 56px`; page bottom padding `calc(32px + var(--kh-banner-h, 0px))`.
- [ ] Verify: shoot `dashboard`, `dashboard-full`, `files`. Metric `gridColumns` has 3 values at 1440. No hole in rows, banner covers nothing, no raw path as title.
- [ ] Commit `feat(console): dashboard grid, card header, page title`.

### A6: Mechanical sweep (haiku). Part of #4, #5.

**Files:** create `UI/style-guard.test.ts`, `CON/style-guard.test.ts`. Modify every `.tsx` under `UI` and `CON` that matches.

- [ ] Guard test (both files, same shape): scans listed paths for `/text-\[(8|9|10|11)px\]/`, `/\buppercase\b/`, `/\btracking-/`, `/\.toUpperCase\(\)/`, `/\b(k-lime|bg-lime)/`; a line with `// guard-ok: <why>` is skipped. Constant `CLEAN: string[]` = paths that must be clean. This task: `CLEAN` holds the first three patterns for all of `UI` and `CON` (split the pattern list so later tasks add the last two per path). Fail.
- [ ] Replace in `UI` + `CON` sources: `text-[8px]`, `text-[9px]`, `text-[10px]` to `text-k-chip`; `text-[11px]` to `text-k-meta`; delete `uppercase` and `tracking-*` classes. Stories and tests included when they carry the class.
- [ ] Verify: shoot all. Metric `under12px` = 0 on dashboard. List clipped spots in task notes for A7 to A12 (do not hand-fix here).
- [ ] Commit `refactor(ui): tiny sizes onto type scale, drop caps and tracking classes`.

### A7 to A9: Widget hand pass (sonnet, one commit each). Closes #4, #5, #7, #8, #9, #14, #23. Decision 1.

Same recipe per widget file; groups:

- **A7:** `W/HabitTrackerWidget.tsx`, `W/TimeTrackingWidget.tsx`, `W/TimeTrackingCharts.tsx`.
- **A8:** `W/EventsWidget.tsx`, `W/TodoWidget.tsx`, `W/ActionLogWidget.tsx`, `W/TimezoneWidget.tsx`, `W/BoardOverviewWidget.tsx`.
- **A9:** `W/TravelWidget.tsx`, `W/VacationWidget.tsx`, `W/BookmarksWidget.tsx`, `W/ConsumptionWidget.tsx`, `W/CommandsWidget.tsx`, `W/RssWidget.tsx`, `W/StocksWidget.tsx`, `W/BudgetWidget.tsx`, `W/DataCollectionWidget.tsx`, `W/DataCollectionChart.tsx`, `W/PromptsWidget.tsx`, `W/ReadItLaterWidget.tsx`, `W/CsvTableView.tsx`, `W/CompactWidgetLayout.tsx`, `UI/Organisms/LogView.tsx`.

Recipe:

- [ ] Add the group's files to `CLEAN` in `UI/style-guard.test.ts` with all five patterns, plus a per-file scan for Tailwind hue classes (`/(text|bg|border|ring)-(red|orange|amber|yellow|green|emerald|cyan|sky|blue|indigo|violet|purple|pink|rose)-\d/`) and hex colours. Fail.
- [ ] Before changing a caps string: `grep -rn "<STRING>" packages/ui/src apps/console/src --include=*.test.*`; update each hit in this commit. Known: `CON/travel-widget.test.tsx:245` `clickText('BACK')`.
- [ ] Sentence case all literal strings (`Stop`, `Start`, `Upcoming`, `In 9 days`, `Check in today`). Remove `.toUpperCase()`.
- [ ] One title only: drop inner heads (`TASKS`, `UPCOMING`, `ACTION LOG`, `BOARD OVERVIEW`); count goes right as `text-k-meta`.
- [ ] Type roles: hero number `text-k-title`, stat value `text-k-row` + `Stat`, labels `text-k-meta`, dates `text-k-time tabular-nums`.
- [ ] Colour: numbers and icons `--k-fg` / `--k-fg2`. Heatmap, bars, rings on `--k-data-0..4` (track `--k-paper2`, fill `--k-fg2`). Status only `--k-ok / bad / warn` as 6-8 px dot or warn chip. Categories = `Chip kind="label" hue`. No `--los-accent` on data.
- [ ] Buttons = `Button`. Inside a widget: `secondary` or `ghost`, size `sm`, pinned footer. A7: timer Start / Stop = `secondary`; running state = 8 px `--k-ok` dot; habit check-in = `secondary`, done state = `ghost` + check icon.
- [ ] Lists = `Row`. Inner wells radius 14, nothing under 12. Scroll fade out; show `+ n more` meta row. Icons 16, stroke 1.7.
- [ ] Verify: shoot `dashboard`, `dashboard-full` (+ `business` for A7). Metric `caps` holds none of the group's strings. One lime on screen (compose). No blue numbers or fills.
- [ ] Commit `refactor(ui): <group> widgets on brand atoms`.

### A10: Sidebar and menu (sonnet). Closes #12, N4, N6.

**Files:** modify `UI/Organisms/StatusBar.tsx` (`:257` group head, `:271,906,930` items, `:562` breadcrumb default, `:586-600,744` default props, `:793-817,1001` version / account, menu sub views), `UI/Templates/AIPanel.tsx` (pill position), `UI/navbar-items.ts`, `UI/Organisms/DashboardsNav.test.tsx` if strings change. Create `UI/Organisms/StatusBar.nav.test.tsx`.

- [ ] Test first: StatusBar rendered with no navbar props and with dashboard props shows the same destination labels (Business, Dashboards group, account row included); exactly one element has `aria-current="page"` for route `/` and for `/board`; no text node equals `~`.
- [ ] One nav source: the full destination list (incl. Business, Dashboards, account) built inside StatusBar from `navbar-items.ts` + shared stores, so pages that pass nothing get the same sidebar. Delete the placeholder defaults (New File, Search, Settings, Git, Terminal, Zen Mode).
- [ ] Item: 36 px, radius 12, `text-k-ui` 500; active 600 + `--k-card` + `--k-shadow-card`, `aria-current="page"`. Dashboards: distinct icon per entry or no icon. Group head `text-k-meta`.
- [ ] Account row: avatar 28 + name + host, one line each, ellipsis; version moves to Settings. AI pill docked above the account row, no overlap. Drop `['~']` default.
- [ ] Menu overlay = L3 float (`--k-dock`, 1 px `--k-edge`, `--k-lift-2`, radius 14), `Row` items, sentence case, max width 360.
- [ ] Add `StatusBar.tsx` to `CLEAN`. Verify: shoot `dashboard`, `menu`, `board`, `ideas`: same sidebar in all. Commit `feat(ui): one sidebar on every page, menu as float`.

### A11: Templates (sonnet). Closes #10, N9 part.

**Files:** modify `UI/Templates/KanbanBoard.tsx`, `StreamsBoard.tsx`, `TodoAnalytics.tsx`, `TodoMarks.tsx`, `ActionLogView.tsx`, `CON/pages/TasksBoardPage.tsx`, their tests.

- [ ] Add files to `CLEAN` (+ hue / hex scan). Fail.
- [ ] Class-coupled tests: `CON/pages/TasksBoardPage.test.tsx:213` (`menu.className` contains `fixed`) to `getComputedStyle`-free check `menu.style.position === 'fixed'` or `data-floating` attribute set by the menu; `:262` (`li span.truncate`) to `li [data-row-title]`. Change markup hook and test together. `CON/travel-widget.test.tsx:245` follows the BACK decision below.
- [ ] Each template: `PageHeader` (title sentence case, eyebrow breadcrumb, no BACK button; where a back control stays for a sub view, label `Back`, `ghost`). Content left edge = header left edge, max 1280. Square toggles to `Segmented`. Cards to `Card` radius 20, chips to `Chip`, priority `!` to neutral `Chip` with warn dot. Analytics chart colours: series 1 `--k-fg`, 2 `--k-ring-mid`, 3 `--k-ring-lo`; drop `#00f0ff`, yellow, `#0a0a0f`.
- [ ] Verify: shoot `board`, `stream`, `tasks`, `analytics`. One shape language, no hairline square boxes. Commit `refactor(ui): boards and analytics on brand atoms`.

### A12: Pages (sonnet, one commit per bullet). Closes N5, N7, N8, N9, N10.

Each: add files to `CON/style-guard.test.ts` `CLEAN` (all patterns + hue / hex) first; `PageHeader`; content max 720 for text / forms, 1280 for grids, same left edge as title.

- [ ] **Files:** `UI/Molecules/MillerColumn.tsx:378`, `UI/Molecules/Tile.tsx`, `UI/Organisms/FileBrowser.tsx`. Folder / file tiles = `Card` grid (same grid as dashboard, row 152) or `Row` list; no blue folder fill; New file = `secondary` button in page head, not a dashed tile. Shot `files`. Commit `refactor(ui): files view`.
- [ ] **Settings:** `UI/Organisms/SettingsView.tsx`. Layout from `/home/claude/brand/desktop/mockups/settings.html`. Dialog = L3, no blue outline. Groups = `Card` + `SectionHead`. Theme picker = `Segmented` (A2 test must still pass: keep `aria-pressed` or update test to `aria-checked` in this commit). Hide `ID: overview`. `Add` = `secondary`. Version line here. Shot `settings`. Commit `refactor(ui): settings on brand mockup`.
- [ ] **Ideas + Shortcuts:** `CON/pages/IdeasPage.tsx`, `ideas.css`, `ShortcutsPage.tsx`, `CheatsheetPage.tsx`. Status = `Chip kind="label" hue` (hue per status, text neutral), no left bars, activity ramp on `--k-data-*`, no hex in `ideas.css`. Shortcuts: `Row` + `Kbd`. Shot `ideas`, `shortcuts`. Commit `refactor(console): ideas and shortcuts`.
- [ ] **Business:** `CON/pages/BusinessPage.tsx` + sub pages using `CON/components/business/Card.tsx`. `Card.tsx` becomes a re-export of the `Card` atom (keep its props working; `BusinessPage.test.tsx` and siblings stay green). One lime per page (`Log time` primary; `Start` secondary). Blue outline buttons to `secondary`. Tabs to `Segmented`. Amber heading to `SectionHead`. Shot `business`, `clients`. Commit `refactor(console): business pages`.

### A13: Remove blanket overrides (sonnet). Closes #26.

**Files:** `UI/styles.css:61-91,124-159`, `UI/Atoms/TileFrame.tsx`.

- [ ] Shoot `pre-a13` (all views). Delete one selector group at a time (`.uppercase`, `[class*="tracking-"]`, global `button` pill rule, transparent `.border-*` in `.kh-shell`, `.text-black` recolour, `bg-white/5` remap, dead `.glass-*`, `cyber-grid`, `TileFrame` scanline + glow). After each: build, shoot, compare with `pre-a13`. A visible change = markup still depends on it: fix the markup, not the override.
- [ ] `grep -rn "glass-\|cyber-grid\|TileFrame" packages/ui/src apps/console/src` = only live uses.
- [ ] Commit `chore(ui): remove blanket brand overrides`.

### A14: Docs (haiku)

- [ ] `doc/progress.md`: entry at top, `## 2026-12-16 — Console layout polish`: Inter shipped, Light / Dark / System (legacy names = Dark), surface ladder, type scale keys, atoms list, 3-column dashboard grid with tile sizes, no lime in widgets, one sidebar, overrides removed.
- [ ] `doc/features.md`: theme picker Light / Dark / System; dashboard tile sizes S / M / L / XL. `README.md`: only if it names the old themes.
- [ ] No version bump. Final full run of the Commands table + shoot `after-final` (all views). Commit `docs: console layout polish`.

---

# Track B: extension (`claude/layout-polish-extension`)

Edits only `apps/browser-extension/**`. No import from `UI/Atoms`, no `text-k-*` keys (they do not exist on this branch). The extension imports `packages/ui/src/styles.css`, `UI/styles.css` and `packages/config/tailwind-preset.js` (`EXT/index.css:2-6`): Track A changes those (scrollbars, `--los-*`, `.glass-*`, removed overrides). They flow in on merge. Do not copy or pre-empt them. After merge: rebuild, `node S/shoot-ext.mjs post-merge`, fix only what moved.

Order: B0 to B9 strict.

### B0: Baseline (haiku)

- [ ] Cut branch from `claude/project-thread-mijd6k`. Build. `node S/shoot-ext.mjs before`. Save metrics output.

### B1: Fix Inter 404 (sonnet). Closes N1.

**Files:** create `EXT/fonts.css`, `EXT/fonts.test.ts`. Modify `EXT/brand.css:4-51` (remove the `@font-face` block), `EXT/main.tsx`, `EXT/newtab/main.tsx`, `EXT/sidepanel/main.tsx`.

Cause: `newtab.css` imports `../index.css` imports `./brand.css`; `url("./fonts/...")` is not rebased through the second `@import`, so built CSS asks for `assets/fonts/...` = 404. Rule: font CSS is imported by the JS entry.

- [ ] Test first (`// @vitest-environment node`, like `EXT/manifest.test.ts`): `fonts.css` has exactly 6 `@font-face`, weights only 400 / 500 / 600, every `url("./fonts/x")` file exists; each of the 3 `main.tsx` sources imports `fonts.css`; no other `.css` under `EXT` contains `/fonts/inter`. Fail.
- [ ] Move the 6 rules verbatim to `EXT/fonts.css`. Import: `import './fonts.css';` in `EXT/main.tsx`, `import '../fonts.css';` in the other two, before the page CSS import.
- [ ] Verify: build; `grep -l 'url(./fonts/' apps/browser-extension/dist/assets/*.css` prints nothing; `ls dist/assets/*.woff2 | wc -l` = 6. Shot: `failed` has no `woff2` for all 3 pages; `fonts` shows `Inter 400 loaded`.
- [ ] Commit `fix(extension): Inter loads in new tab and side panel`.

### B2: Type roles, tokens, atoms (sonnet). Closes #15, #17 base.

**Files:** create `EXT/type.css`, `EXT/components/atoms.tsx`, `EXT/components/atoms.test.tsx`. Modify `EXT/index.css` (import `./type.css` after `./brand.css`), `EXT/tokens.css` (block marked `/* derived: not in brand repo */`).

**Produces:**

- Tailwind 4 `@theme` keys in `type.css`: `--text-nt-display`, `-title`, `-headline`, `-row`, `-body`, `-ui`, `-meta`, `-time`, `-chip`, `-kbd`, each with `--line-height`, `--letter-spacing`, `--font-weight` companions. Values = round-2 4.1. Classes: `text-nt-display` .. `text-nt-kbd`.
- Tokens: `--k-shadow-card` (`var(--k-lift-1)` light, `none` dark, incl. the system-dark block), `--k-data-0..4` (paper2, ring-lo, ring-mid, ring-hi, fg). Same names as Track A on purpose.
- Atoms (spec round-2 4.6, 4.7; `data-kind` on each):

```ts
Card(p: { as?: 'div' | 'section' | 'li'; class?: string; children: ComponentChildren })
SectionHead(p: { title: string; meta?: ComponentChildren }) // h2, text-nt-headline
Row(p: { title: ComponentChildren; body?: ComponentChildren; meta?: ComponentChildren; right?: ComponentChildren; onClick?: () => void; href?: string })
Chip(p: { kind?: 'neutral' | 'selected' | 'warn' | 'label'; hue?: number; children: ComponentChildren })
Button(p: JSX.HTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'md' | 'sm' }) // default secondary, md, type="button"
IconButton(p: ... & { label: string; size?: 32 | 28 })
Segmented<T extends string>(p: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void })
Kbd(p: { children: ComponentChildren })
EmptyLine(p: { icon?: ComponentChildren; children: ComponentChildren }) // text-nt-meta
```

- [ ] Test first: Button default `type="button"` + `data-kind="secondary"`; IconButton `aria-label`; Row with `href` = link, with `onClick` = button; 200-char Row title carries `data-truncate` and a `title` attribute; Segmented = `radiogroup`, `aria-checked`, click calls `onChange`; Chip `kind="label"` renders `[data-dot]`; SectionHead renders `h2`. Fail, implement, pass.
- [ ] Verify: build, tests. Shot unchanged vs `after-b1` (atoms unused yet).
- [ ] Commit `feat(extension): type roles and local atoms`.

### B3: New tab layout (sonnet). Closes #18, #17 part.

**Files:** modify `EXT/newtab/StartPage.tsx` (`:761` container, `:765-800` header, search block, `:957` grid), `EXT/newtab/Today.tsx:17-24` (`SectionHead`), `EXT/newtab/newtab.css`, `EXT/newtab/StartPage.test.tsx` where structure asserts break.

- [ ] Container: max 1200, padding 32 sides / 32 top / 64 bottom; 32 between sections, 12 under a head.
- [ ] Header: one 40 px row, one baseline. Left logo + wordmark + date (`meta`). Right clocks (`meta` label + `body tabular-nums`), repo (`meta`), sync = `Button ghost sm`. No rule under it.
- [ ] Search: 48 px pill, magnifier 18, placeholder 15 px, `Kbd` right, no `>`; focus = 2 px `--k-acc` ring.
- [ ] Grid: 12 cols, gap 24, main span 7, side span 5; one column under 1024. Main order: Pinned, Tab groups, Likely next, Read later, Braindumps. Side order: Focus, Doing + timer, Work, Coming up, Trackers, Note composer.
- [ ] Section heads: local 12 px head replaced by atom `SectionHead` everywhere in `Today.tsx` / `StartPage.tsx`.
- [ ] Verify: shot `newtab`. Metric `heads` all `17px/600`. Columns end within about 150 px of each other in `newtab-full`. Existing tests green (update only assertions tied to moved structure; never delete).
- [ ] Commit `feat(extension): new tab grid, header, search pill`.

### B4: New tab, main column (sonnet). Closes #15, #16 part.

**Files:** modify `EXT/newtab/StartPage.tsx` (pinned `:840` region, tab groups, likely next `:957` region), `EXT/newtab/Today.tsx` (read later, braindumps `:421,584`), `EXT/newtab/newtab.css` (drop `--color-nt-pin-hover`, `-dev`, `-int`, `-prod` when unused), `EXT/newtab/StartPage.test.tsx:426,706`.

- [ ] Tests first (edit, same intent): `:426` chip of a favourite group: replace `className` contains `bg-nt-pin-hover` with `chip.getAttribute('data-favorite') === 'true'`. `:706` `.whitespace-pre-wrap` to `[data-braindump-text]` (both the wait and the assert). New: bookmark without env tag renders no env chip (`[data-env]` absent in its row); with tag `prod` renders `[data-env="prod"]` with text `prod`. Fail.
- [ ] Pinned tile: `--k-card`, 1 px `--k-edge`, radius 16; number in `Kbd`; title `row`, host `meta`; no blue dot.
- [ ] Tab group: pill 32 px `--k-pane`; favourite = filled star in `--k-fg` + `data-favorite`; active group = `--k-acc-sub` / `--k-acc-text` (`aria-pressed`).
- [ ] Likely next: `Row` list, 2 columns; env = `Chip kind="label" hue` only when set (dev 210, int 40, prod 0), `data-env`; pin ring on hover / focus only.
- [ ] Read later: `Row`; empty = `EmptyLine` "Nothing saved yet". Braindumps: one `Card`, `Row` per item (title `row`, text `meta`, age `time`), open / delete = `IconButton` on hover; expanded text keeps line breaks, `data-braindump-text`.
- [ ] Verify: shot `newtab`. Metric `borders` has no `r=0px` entry in main column sections and no `SPAN r=6px` env boxes. No blue except active group and focus ring.
- [ ] Commit `refactor(extension): new tab main column on atoms`.

### B5: New tab, side column (sonnet). Closes #16, #17.

**Files:** modify `EXT/newtab/Today.tsx` (`:95-110,137,158,175-229,454-465`), `EXT/newtab/WorkCard.tsx`, `EXT/newtab/ServiceStatus.tsx`, `EXT/newtab/StartPage.tsx` (focus, composer), `EXT/newtab/StartPage.test.tsx:881`, `EXT/newtab/Today.test.ts` if strings change.

- [ ] Tests first: `:881` replace `className` contains `bg-nt-prod` with `lights[0].querySelector('[data-level]')?.getAttribute('data-level') === 'outage'`. New: running timer renders `[data-running="true"]` and a button named `Stop` with `data-kind="secondary"`; the composer submit is the only `[data-kind="primary"]` on the page. Fail.
- [ ] Status lights: `Chip neutral` + 6 px dot (`--k-ok / warn / bad`), `data-level`, no ring.
- [ ] Focus: eyebrow `meta` "Focus" + `headline` line; no blue bar.
- [ ] Doing: `Card`; rows with 6 px `--k-ring-mid` dot, no `>` / `!`. Timer: value `text-nt-title tabular-nums` in `--k-fg`, 8 px `--k-ok` dot when running, Stop / Start = `Button secondary sm`.
- [ ] Work: `WorkCard` on `Card`. Coming up, Trackers: `Row` lists, week marks on `--k-data-*`, at-risk = warn chip.
- [ ] Composer: `Card`; `Segmented` (Note / Todo / Log), textarea field (radius 12, 1 px `--k-line2`), hint `meta`, "Add note" = `Button primary` (only lime).
- [ ] Verify: shot `newtab`, both themes. Metric `under12px` = 0. One lime. Every bordered element radius 12 or more.
- [ ] Commit `refactor(extension): new tab side column on atoms`.

### B6: Popup (sonnet). Closes #24.

**Files:** modify `EXT/app.tsx`, `EXT/app.css`, `EXT/components/PinnedTabsPanel.tsx` and other `EXT/components/*.tsx` shown in the popup, `EXT/components/PinnedTabsPanel.test.tsx:129,131`.

- [ ] Tests first: `:129` `div.truncate` to `[data-group-name]`; `:131` `font-bold` class to `[data-active="true"]` on the active group name. New: popup has exactly one `[data-kind="primary"]`. Fail.
- [ ] Wordmark `--k-fg` (not link blue). One lime: "Add note" primary; Update, Load = secondary. File path chips out of headers (path in `title`). Heads = `SectionHead`. Sizes on `text-nt-*`.
- [ ] Verify: shot `popup`. Metric `under12px` = 0. Commit `refactor(extension): popup on atoms`.

### B7: Side panel (sonnet). Closes #25.

**Files:** modify `EXT/sidepanel/SidePanel.tsx`, `StatusChips.tsx`, `InboxSection.tsx`, `StreamSection.tsx`, `TodoBoard.tsx`, `ThisTabBar.tsx`, `controls.tsx`, `sidepanel.css`, `EXT/sidepanel/SidePanel.test.tsx:409`, `StatusChips.test.ts` if it asserts classes.

- [ ] Test first: `:409` `line-clamp-2` class to `title?.getAttribute('data-clamp') === '2'`. Fail.
- [ ] One list style: PRs and todos both `Row` (no rules between rows, no coloured left bars). State = `Chip neutral` + status dot; warn chip only for overdue / failing. Focus ring `--k-acc` 2 px, offset 2 (replace the 1 px rule in `sidepanel.css`).
- [ ] The stub gives the panel little data: besides the shot, load the unpacked `dist/` in Chrome once if available; else say in the task notes that the side panel was checked by tests + empty-state shot only.
- [ ] Verify: shot `sidepanel`. Commit `refactor(extension): side panel rows and chips`.

### B8: Remove blanket rules (sonnet). Closes #26.

**Files:** `EXT/brand.css:84-145`.

- [ ] Shoot `pre-b8`. Delete one rule group at a time (`.uppercase`, tracking, `div.border` radius, transparent borders, kept `header` border, `.text-black`). After each: build, shoot, compare. Visible change = fix markup, not the rule.
- [ ] Commit `chore(extension): remove blanket brand overrides`.

### B9: Docs (haiku)

- [ ] `doc/progress.md`: entry at top, `## 2026-12-16 — Extension layout polish`: Inter fixed in new tab and side panel, type roles, local atoms, new tab 7 / 5 grid, neutral chips, one lime, popup and side panel on atoms, overrides removed. (Track A adds its own entry at the same spot: on merge keep both.)
- [ ] `doc/features.md`: only if a user-visible feature changed (none planned; skip and say so).
- [ ] Final full run of the Commands table + `node S/shoot-ext.mjs after-final`. Commit `docs: extension layout polish`.

---

## Merge (main session, not the tracks)

1. Merge A, then B, into `claude/project-thread-mijd6k`. Expected conflict: `doc/progress.md` only (keep both entries).
2. Rebuild both apps. Shoot both. Extension changed by A's shared CSS: fix in the extension.
3. `EXT/tokens.css` and `packages/ui/src/brand-tokens.css` derived blocks: same names, check same values.
4. `pnpm --filter @kaihuman/app-console version:bump` once; commit `version.json` + `src/version.ts`.
