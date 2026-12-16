# Layout polish, round 2: verified audit + target system

Date 2026-12-16. No code changed. Builds: `pnpm -r --filter "@kaihuman/app-console..." run build`, same for `browser-extension...`.
Shots: Playwright chromium, 1440x900, light + dark, in `/tmp/lp/now/` (scratch, 32 files; scripts `/tmp/lp/scripts/`).
Console = demo mode (`/demo`), views: dashboard, files, menu, settings, stream, board, tasks, analytics, ideas, shortcuts, business, knowledge, clients.
New tab = built `dist/newtab.html` with stubbed `chrome.*`. Read with round 1 (`round-1.md`); numbers `#n` point there.

Short paths: `UI` = `packages/ui/src/LifeOS`, `W` = `UI/Organisms/Widgets`, `EXT` = `apps/browser-extension/src`, `CON` = `apps/console/src`.

Caveats: shot machine has Inter installed as system font, so shots look right where owner sees fallback. Light console shots forced
(`<html data-theme=light>` set by script) because demo config pins dark (N3).

## 1. Font check (round-1 gap)

| App | Result | Evidence |
|---|---|---|
| Console | Inter NOT shipped. | `document.fonts` = 0 faces. No `@font-face` in `CON/index.css`, `packages/ui/src/*.css`, `index.html`. Renders only if OS has Inter. |
| Ext popup (`index.html`) | Loads. | `dist/assets/index-*.css` has hashed `url(/assets/inter-latin-400-normal-*.woff2)`. |
| Ext new tab + side panel | BROKEN. 404. | `dist/assets/newtab-*.css`, `sidepanel-*.css` keep raw `url(./fonts/inter-latin-*.woff2)`; request `assets/fonts/inter-latin-400-normal.woff2` = 404; `document.fonts` status `error`. Cause: `newtab.css -> @import "../index.css" -> @import "./brand.css"`; URL not rebased through the second `@import` level. Popup imports one level, works. |

Fix rule for both apps: `@font-face` lives in a file imported directly by the entry (CSS entry or `import './fonts.css'` in `main.tsx`).
Then grep `dist/**/*.css` for `./fonts/` in a test. Console: copy the 6 woff2 + `OFL.txt` to `packages/ui/src/fonts/` (no new package),
add `woff2` to PWA precache globs (`apps/console/vite.config.ts` has none today).

## 2. Round-1 findings, verified

C = confirmed, P = partly, R = refuted.

| # | Verdict | Evidence / correction |
|---|---|---|
| 1 | C + worse | See section 1. Extension new tab and side panel also broken, different cause. |
| 2 | P | Tile = `--k-pane`, 0 px border, `lift-1` (measured). But `MainApp.tsx:1433` paints `--los-bg` over `.kh-shell`, so real ground = `--k-bg`, shell card never seen. Dark: tile #1f1f1f on #191919 (lighter, 6 points, no edge = weak). Light: tile #f0f0ef on #f7f7f6 = darker than ground = inverted. Ground differs per page (N2). |
| 3 | C | `MainApp.tsx:3454-3510`. Demo shows `.kh/projects.todos.md` etc. Controls always visible. 8 px circle present. |
| 4 | C | Dashboard text nodes by size: 8px 2, 9px 27, 10px 50, 11px 1, 12px 89, 14px 40 (80 of 214 under 12). `h2` sizes on one screen: 12, 14, 18, 24, 30. Repo count `text-[8..11px]`: 458 in `UI`, 91 in `CON`. |
| 5 | C | Live caps on dashboard: TASKS, ACTIVE, STOP, TODAY DONE, UPCOMING, IN 4 DAYS, BOARD OVERVIEW, ACTION LOG, ITEMS, WEEK, MONTH, TOTAL. More: BACK, STREAMS, KANBAN BOARD, SHORTCUTS, IDEAS, HOW TO ADD, NEW FILE, SETTINGS, APPEARANCE, ADD, RECENT FILES, VERSION. |
| 6 | C | Grid `272px x4`, gap 16, pad 24, tiles 272x272 (`pb-[100%]`). Demo: 7 tiles, row 2 has a hole, 290 px dead area under grid. |
| 7 | C | Heatmap, `7h 22m`, year bar, timestamps, calendar icons all `--k-acc`. `los-accent` refs: 573 in `UI`, 165 in `CON`. |
| 8 | C | 148 Tailwind hue classes + 131 hex in `UI`. Demo: yellow todo rings, orange/red boxed chips, yellow board icons. |
| 9 | C | Lime compose + lime STOP on one screen. Business page: lime "Log time" (radius 6) + lime "Start" (pill). Settings "ADD" = fg-fill pill = third primary style. |
| 10 | C | Light shots show it best: hairline square cards on off-white, square segmented boxes, `> 1 day` rules, `!` glyphs. |
| 11 | C | No page has display title. Titles: caps 20/600 fg (board, streams) or caps 14/600 blue (ideas, shortcuts). Business: sentence case 17 px. |
| 12 | C + more | Sidebar 244 px, items 36 px radius 12, 14/400 inactive, 14/500 active (spec 500 / 600). Sidebar bg transparent (= `--k-bg`, spec `--k-pane`). `~` line, AI pill, version line all present. Two items active at once (Dashboard + Overview). |
| 13 | C | Visible in events and time table tiles. Two rule sets: `packages/ui/src/styles.css:8-34`, `CON/index.css:57-72`. |
| 14 | C | Event rows, time table, timezone tiles = flat slabs. |
| 15 | C | Measured bordered shapes: `DIV r16`, `BUTTON r16` x5, `SECTION r0`, `LI r0` x2, `TEXTAREA r12`, `SPAN r6` x11, `BUTTON r999` x5. |
| 16 | C | 5 blue-bordered spans (pin numbers, DEV), amber INT, red PROD, 4 empty placeholder badges, favourite groups `--k-acc-sub` fill, blue timer, blue `>`. |
| 17 | C | All 8 `h2` = 12 px / 400 / `--k-mut`. Sizes: 12px x46, 11px x32, 13px x18, 10px x8 (86 of 125 nodes at 12 or less). Weight 500 never used. |
| 18 | C | Columns 731 / 405 px. Left ends at y=780, right runs to 1030. Header rule kept. Likely-next grid 2 x 353 px with ring far right. |
| 19 | C | Tile icons 14 px, widget icons 12 px. |
| 20 | C | `text-white`, `bg-white/10` in tile menu trigger (`MainApp.tsx:3497`). Light mode: white-on-white hover. |
| 21 | C | Banner covers content bottom centre in every shot. |
| 22 | C | `CON/App.tsx:87` `data-theme="dark"` + `font-mono`. Needed by Cascivo dark theme; breaks light (N3). |
| 23 | C | 79 `rounded-sm/md` in `UI`. |
| 24, 25 | not re-shot | Post-switch shots in `brand-screens/extension/` unchanged; accept round 1. Side panel shares the font bug. |
| 26 | C | Plus cross-app leak: `EXT/index.css` imports `packages/ui/src/styles.css` + `UI/styles.css` + `packages/config/tailwind-preset.js`. |

## 3. Missed in round 1

| N | Screen | Wrong | Where |
|---|---|---|---|
| N1 | Ext new tab, side panel | Inter 404 in built pages (section 1). P0. | `EXT/brand.css:5-51`, `EXT/newtab/newtab.css:1` |
| N2 | Console, all | No stable ground. Dashboard, stream, board paint `--k-bg` over shell; business, ideas show shell `--k-card`. Same app, two grounds. | `UI/Layouts/MainApp.tsx:1433`, page roots in `UI/Templates/*`, `CON/App.tsx:95` |
| N3 | Console | Light theme half-dead. Demo seed pins `theme: 'nexus'`; `App.tsx` root pins `data-theme="dark"`. Settings lists `nexus / light / amethyst`: two identical darks, legacy names. | `packages/core/src/demo/seed.ts:455,1115`, `CON/App.tsx:87`, `UI/Organisms/SettingsView.tsx` |
| N4 | Console sidebar | Sidebar changes per page: off-dashboard it loses Business, Dashboards, account row. Menu then shows placeholder items (New File, Search, Settings, Git, Terminal, Zen Mode). | `UI/Organisms/StatusBar.tsx:586-600,744` (default props when page passes none) |
| N5 | Files | Old terminal wall: 300x300 square tiles edge to edge, hairlines, blue-tinted folder fill, dashed NEW FILE tile. Flush to shell top, starts at x=385. No title. | `UI/Molecules/MillerColumn.tsx:378`, `UI/Molecules/Tile.tsx` |
| N6 | Menu overlay | 760 px sheet from shell corner, hairline grid of text-only boxes, caps heads. Should be menu / palette pattern. | `UI/Organisms/StatusBar.tsx` (menu sub views) |
| N7 | Settings | Modal with 1 px blue outline (focus colour as chrome), caps heads, square theme swatches with blue selected fill, rows show `ID: overview`, fg-fill ADD pill. Brand has `desktop/mockups/settings.html`: use it. | `UI/Organisms/SettingsView.tsx` |
| N8 | Ideas | 6 status hues + orange activity ramp, coloured left bars, square boxed chips, dashed chip, hex in CSS, blue caps title. | `CON/pages/ideas.css:5-20`, `CON/pages/IdeasPage.tsx` |
| N9 | Shortcuts, stream, board | Content column (x=524) not aligned with header (x=268). Caps title in link blue. Hairline row boxes. | `CON/pages/ShortcutsPage.tsx`, `UI/Templates/*` |
| N10 | Business | Nearest to target, still: 2 limes, 4 blue outline square buttons, amber text as heading, blue underline tab, radius 6 buttons, hairline panels, own `Card`. | `CON/pages/BusinessPage.tsx`, `CON/components/business/Card.tsx` |
| N11 | Console | Old atoms still terminal: `TileFrame` (scanline overlay, accent glow), `MonoHeader/MonoText/MonoLabel`. Every widget builds on them. | `UI/Atoms/TileFrame.tsx`, `UI/Atoms/Typography.tsx` |

Debt size says: fix atoms and tokens, then codemod. Hand-patching 458 tiny sizes + 573 accent refs per widget will not converge.

## 4. Target system

### 4.1 Type

Inter 400 / 500 / 600 only. Floor 12 px (kbd 11.5). Tabular nums on every number column, timer, clock.

| Role | Size / line | Weight | Colour | Use | Replaces |
|---|---|---|---|---|---|
| display | 34 / 40, -0.6 | 600 | fg | page title | caps toolbar titles |
| title | 24 / 30, -0.3 | 600 | fg | dialog title, empty state, hero number (clock, timer) | `text-2xl/3xl` numbers |
| headline | 17 / 23 | 600 | fg | card title, section head, new-tab section head | `MonoHeader`, `text-lg`, 12 px muted heads |
| row | 15 / 20, -0.1 | 500 | fg | list row first line, stat value small | `text-sm font-bold` |
| body | 14 / 20 | 400 | fg2 | text, inputs, table cells | `text-sm`, `text-xs` body |
| ui | 14 / 20 | 500 (active nav 600) | fg | buttons, nav, tabs | caps button labels |
| meta | 13 / 18 | 400 | mut | subtitle, eyebrow, counts, table head | `text-[9..11px]`, `MonoLabel` |
| time | 12.5 / 16 tnum | 400 | mut | dates, durations in rows | `text-[10px]` dates |
| chip | 12 / 16 | 500 | fg2 | chips, tags, axis labels | 8-10 px labels |
| kbd | 11.5 / 16, +0.2 | 500 | fg2 | key caps only | |

Ship as Tailwind `fontSize` keys in `packages/config/tailwind-preset.js`: `text-k-display ... text-k-kbd` (size, line, tracking, weight in one key).
Sentence case in source strings. No `uppercase`, no `tracking-*`, no `.toUpperCase()`.

### 4.2 Space, shape, page grid

Space: 4 8 12 16 24 32 40. Radius: card 20, row / inner well 14, field 12, menu 14, chip + button 999, kbd 6. Nested radius never under 12.

| Part | Spec |
|---|---|
| Sidebar | 248 px, `--k-pane`, padding 16 12 12. Root `md:pl-[248px]`. Same items on every page. |
| Shell | inset 12 top / right / bottom, radius 20. One scroll container. |
| Page | padding 40 top, 40 sides (24 under 1280), 32 bottom + 56 when demo banner shows. |
| Content width | grids and boards: max 1280, left aligned with page head. Text, forms, settings, shortcuts: max 720, same left edge (not centred away from the title). |
| Page head | eyebrow `meta` (optional) + `display` title left; actions right (one primary max, then secondary, ghost). 24 px to content. No BACK button: sidebar is nav; sub pages use eyebrow breadcrumb. |
| Dashboard grid | `grid-template-columns: repeat(auto-fill, minmax(320px, 1fr))`, gap 16, `grid-auto-rows: 152px`, `grid-auto-flow: dense`. |
| Tile sizes | S = 1 col x 1 row (152). M = 1 x 2 (320), default. L = 2 x 2 (320 tall). XL = 2 x 3 (488). Expand toggle = next size. |
| Defaults | S: board overview, countdown, single stat. M: habit, time tracking, events, todo, action log, timezone, travel. L: charts, tables, budget, stocks. |
| Result at 1440 | shell 1180, content 1100: 3 columns of 356 px (today 4 x 272). 4 columns from about 1700. |

Drop `pb-[100%]` (`MainApp.tsx:1731,1753,3601`). Mobile keeps `h-44`.

### 4.3 Surface ladder

| Layer | What | Light | Dark | Border | Shadow |
|---|---|---|---|---|---|
| L0 chrome | window, sidebar | `--k-pane` #f0f0ef | `--k-pane` #1f1f1f | none | none |
| L1 page | `.kh-shell`, every page ground | `--k-bg` #f7f7f6 | `--k-bg` #191919 | none | none |
| L2 card | widget, kanban card, settings group, active nav item, reading sheet | `--k-card` #ffffff | `--k-card` #232323 | 1 px `--k-edge` (#e6e6e4 / #2e2e2e) | light `--k-lift-1`, dark none |
| L2 inset | row hover, pressed, inner well, stat cell, heatmap empty, bar track | `--k-paper2` #efefed | `--k-paper2` #2a2a2a | none | none |
| Field | input, select, textarea on a card | `--k-bg` | `--k-bg` | 1 px `--k-line2` | none; focus 2 px `--k-acc` ring, offset 2 |
| L3 float | menu, popover, glass button, toast, demo banner, palette | `--k-dock` #ffffff | `--k-dock` #2c2c2c | 1 px `--k-edge` | `--k-lift-2` both themes |
| Scrim | dialog backdrop | `--k-scrim` | `--k-scrim` | | |

Rules: a page never paints its own ground. Max two layers above the page (card, then inset). No card inside a card: use inset or space.
One new derived token: `--k-shadow-card` = `var(--k-lift-1)` light, `none` dark (put in the derived block, not in the copied brand block).
Remap: `--los-glass-tile-bg` stays card; tile class uses it (not `--los-pane`); `--los-border` to `--k-edge` for card edges, `--k-line2` only for fields.

### 4.4 Widget card anatomy

- Card: L2, radius 20, padding 20, `overflow: hidden`, column flex. No hover shadow jump (hover = edge to `--k-line2`).
- Header, 44 px: title `headline` = file base name without extensions (`quit-smoking`); subtitle `meta` = kind + folder (`Habit · Areas/Habits`), one line, ellipsis. Full path in `title` tooltip and menu.
- Controls: ghost icon buttons 28 px, icon 16 / stroke 1.7, shown on card hover or `:focus-within` only (always shown on touch). Order: expand, more. Status circle and folder diamond removed.
- Body: fills from top, gap 12. Scrolls inside only for lists; fade removed, show "+ n more" `meta` row.
- Hero block (one per card max): `title` 24 number + `meta` label. Stat row: `row` 15/500 value + `meta` unit, left aligned, gap 24.
- Footer (optional): pinned bottom, buttons size sm (32). No rule above it.
- One widget title only: drop inner `TASKS`, `UPCOMING`, `ACTION LOG` heads; counts move to the subtitle or a right-side `meta`.

### 4.5 Colour rules

| Colour | Allowed | Not allowed |
|---|---|---|
| Lime `--k-lime` on `--k-ink` | sidebar compose; one primary per page head, dialog or form; unread dot | inside dashboard widget cards (timer Start / Stop = secondary), two per region, text, tabs |
| Blue `--k-acc*` | focus ring, text links, selected filter chip (`--k-acc-sub` + `--k-acc-text`), multi-select, editor selection | numbers, icons, bars, heatmaps, button outlines, titles, env badges, card borders |
| Status `--k-ok / bad / warn` | 6-8 px dot, warn chip (`--k-warn-bg`), error text, overdue chip | headings, row titles, borders, left bars |
| Data | neutral ramp: 0 `--k-paper2`, 1 `--k-ring-lo`, 2 `--k-ring-mid`, 3 `--k-ring-hi`, 4 `--k-fg`. Bars: track paper2, fill fg2. Running timer: 8 px `--k-ok` dot. | blue fills, per-widget hex |
| Categories (idea status, labels, env) | hue dot only: `hsl(h 55% 52%)` light, `hsl(h 50% 62%)` dark; text neutral | coloured text, coloured boxes |

Expose ramp as `--k-data-0..4` in the derived block. Charts (Cascivo): series 1 `--k-fg`, 2 `--k-ring-mid`, 3 `--k-ring-lo`; a 4th series may use `--k-acc`.

### 4.6 Atoms (new, `UI/Atoms`)

| Atom | Spec |
|---|---|
| `Button` | kinds primary (lime, 600), secondary (`--k-card`, 1 px `--k-line2`), ghost (no border, fg2, hover paper2), danger (bad text). Sizes md 40 / sm 32, padding 0 18 / 0 12, pill. `IconButton`: round 40 / 32 / 28, glass or ghost. Disabled 40 %. |
| `Chip` | 22 px pill, padding 0 8, `chip` type. Kinds neutral (`--k-pane`, fg2), selected (acc-sub / acc-text), warn, label (hue dot, 1 px line2 inset). Never square. |
| `Segmented` | pill group 36 px on `--k-pane`; active = `--k-fg` fill, `--k-bg` text. Replaces square KANBAN / STREAMS, ACTIVE / CLOSED, NEWEST / DUE boxes and tab underlines. |
| `Field`, `Select`, `Textarea` | 40 px, radius 12, `body` type, spec in ladder. Label above in `meta`. |
| `Card`, `CardHeader` | section 4.4. Replaces `TileFrame`, `glass-tile`, `CON/components/business/Card.tsx`. |
| `PageHeader`, `SectionHead` | section 4.2. `SectionHead` = `headline` + right `meta`. |
| `Row` | padding 12 16, radius 14, 2 px gap, hover paper2, lines `row` / `body` / `meta`, right slot `time` or chips. |
| `Stat`, `Kbd`, `EmptyState` | stat as 4.4. Kbd per brand. Empty: 72 px `--k-pane` circle + 32 glyph, `title`, one `body` line mut, one secondary button. |
| Text | `Typography.tsx`: keep export names, map `MonoHeader` to headline, `MonoText` to body, `MonoLabel` to meta. Cheap global win. |

Scrollbars: one rule set, overlay 8 px thumb `--k-line2`, no track; delete the second set.

### 4.7 New tab

| Part | Spec |
|---|---|
| Container | max 1200, padding 32 sides, 32 top, 64 bottom. Vertical rhythm 32 between sections, 12 under a section head. |
| Header | one 40 px row, one baseline: logo + wordmark, date `meta`; right: clocks (`meta` label + `body` tnum), repo `meta`, sync as ghost sm button. No rule under it. |
| Status lights | neutral chips with a 6 px status dot, no ring. Or fold into header right when all ok. |
| Search | glass pill 48 px, radius 999, magnifier 18, placeholder 15, kbd right. No `>` glyph. Focus = blue ring. |
| Columns | CSS grid 12 cols, gap 24: main 7, side 5 (686 / 490 at 1200). One column under 1024. |
| Main | Pinned, Tab groups, Likely next, Read later, Braindumps. |
| Side | Focus, Doing + timer, Work, Coming up, Trackers, Note composer. |
| Section head | `headline` 17/600 fg + right `meta`. Replaces 12 px muted `SectionHead` (`EXT/newtab/Today.tsx:17-24`). |
| Card (one shape) | `--k-card`, 1 px `--k-edge`, radius 20, padding 16-20, light `--k-lift-1`. Used by: Doing, Work, Braindumps (one card, rows inside, not a box per item), Note composer. Pinned tiles: same surface, radius 16. |
| Bare lists | Likely next, Coming up, Trackers, Read later: `Row` (radius 14, hover paper2), no box. |
| Pinned tile | `Kbd` for the number (not a blue box), title `row`, host `meta`. No blue dot. |
| Tab group | pill 32 px `--k-pane`; favourite = filled star in fg; active group = acc-sub (real selection). |
| Likely next | env = neutral chip with hue dot, only when set (no placeholder box). Pin ring hover-only. Keep 2 columns inside main. |
| Doing | rows with 6 px `--k-ring-mid` dot, no `>`. Timer value `title` 24 fg tnum, 8 px ok dot when running, Stop = secondary sm. |
| Focus | eyebrow `meta` "Focus" + `headline` line. No blue bar. |
| Braindump row | title `row`, text `meta`, age `time`; open / delete = ghost icon buttons on hover. |
| Composer | Segmented (Note / Todo / Log), textarea field, hint `meta`, lime "Add note" = the only lime on the page. |
| Empty | `meta` line with icon ("Nothing saved yet"), not bare text. |

## 5. Risks

- Tests tied to classes: `EXT/newtab/StartPage.test.tsx:426` (`bg-nt-pin-hover`), `:881` (`bg-nt-prod`), `:706` (`.whitespace-pre-wrap`); `EXT/sidepanel/SidePanel.test.tsx:409` (`line-clamp-2`); `EXT/components/PinnedTabsPanel.test.tsx:129,131` (`div.truncate`, `font-bold`); `CON/pages/TasksBoardPage.test.tsx:213,262` (`fixed`, `li span.truncate`). No snapshot files in repo.
- Tests tied to caps text: `CON/travel-widget.test.tsx:245` (`clickText('BACK')`); about 76 text assertions in `packages/ui` + `CON` tests. Grep each string before changing case. Tests change with the string, never deleted.
- Cascivo: its layers sit after Tailwind `utilities` (`CON/index.css`, `index.html`), so Cascivo component CSS beats utilities; restyle Cascivo parts through `packages/ui/src/cascivo.css` tokens only. Root `data-theme="dark"` selects Cascivo's dark structural theme: removing it for light needs a Cascivo light theme import and a check of the editor (`--cascivo-editor-*` block).
- Blanket overrides (`UI/styles.css:61-91,124-159`, `EXT/brand.css:84-145`) mask bugs. Remove per selector after its markup is migrated, last.
- Shared CSS: extension imports `packages/ui/src/styles.css`, `UI/styles.css`, `packages/config/tailwind-preset.js`. Any A edit there changes the extension build.
- Grid change moves every tile; stored layouts keep order only, so no data migration, but expanded state (2x2) must map to L.
- Version bump: each Track A pull request runs `pnpm --filter @kaihuman/app-console version:bump`.
- `--k-*` block is a copy of the brand repo. New tokens go in a marked derived block, or upstream first.

## 6. Work packages

Tracks are independent if rule B0 holds. Each package: tests for new atoms, `doc/progress.md` entry.

### Track A: `packages/ui` + `packages/config` + `apps/console`

| # | Package | Content | Closes |
|---|---|---|---|
| A1 | Fonts + theme plumbing | Ship Inter (section 1), precache, dist test. Root: drop `font-mono`; theme from `<html>`; demo seed without pinned theme; Settings shows Light / Dark / System. | #1, #22, N3 |
| A2 | Tokens + ladder | Derived tokens (`--k-shadow-card`, `--k-data-0..4`), `text-k-*` keys in preset, `--los-*` remap, sidebar `--k-pane` 248, shell `--k-bg`, pages stop painting ground, one scrollbar rule. | #2, #13, N2 |
| A3 | Atoms | `Button`, `IconButton`, `Chip`, `Segmented`, `Field`, `Card`, `CardHeader`, `PageHeader`, `SectionHead`, `Row`, `Stat`, `Kbd`, `EmptyState`; remap `Typography.tsx`; stories. | #9, N11 |
| A4 | Dashboard frame | Grid 4.2, tile sizes, `Card` + `CardHeader` in `TileContentStructure` and `Molecules/Tile.tsx`, page head, banner padding. | #3, #6, #11, #19, #20, #21 |
| A5 | Widget sweep | Per widget: type roles, sentence case, data ramp, atoms, no inner title. Order by use: habit, time tracking, events, todo, action log, timezone, board overview, travel, vacation, then the rest. Codemod first (`text-[8..11px]` to `text-k-chip` / `text-k-meta`, `uppercase` and `tracking-*` removal), then hand pass. | #4, #5, #7, #8, #14, #23 |
| A6 | Sidebar + menu | One nav on all pages, item weights, single active item, account row, AI pill docked, menu as L3 menu, drop `~`. | #12, N4, N6 |
| A7 | Templates | Kanban, streams, analytics, tasks: page head, `Segmented`, `Card`, `Chip`, neutral priority marks. | #10 |
| A8 | Pages | Files (Row / card grid), Settings (brand mockup), Ideas (hue dots), Shortcuts, Business (atoms, one lime). | N5, N7, N8, N9, N10 |
| A9 | Cleanup | Delete blanket overrides and dead `glass-*`, `cyber-grid`, `TileFrame` scanlines once unused. | #26 |

Order: A1, A2, A3, A4, then A5-A8 in any order (parallel safe per file), A9 last.

### Track B: `apps/browser-extension`

| # | Package | Content | Closes |
|---|---|---|---|
| B0 | Decouple | Rule: B edits only `apps/browser-extension/**`. Type roles as `@theme` keys in `EXT/newtab/newtab.css` (`text-nt-display ... text-nt-kbd`), derived tokens in `EXT/tokens.css`. Do not use A's `text-k-*` keys or A's atoms. | |
| B1 | Fonts | Fix font URLs for new tab and side panel (section 1), dist test for `./fonts/`. | N1 |
| B2 | Local atoms | `EXT/newtab/atoms.tsx`: `Card`, `SectionHead`, `Row`, `Chip`, `Button`, `Kbd`, `EmptyLine`. Same spec as 4.6, no import from `packages/ui`. | #15, #17 |
| B3 | New tab layout | Container, header, search pill, 7 / 5 grid, section order (4.7). | #18 |
| B4 | New tab sections | Pinned, tab groups, likely next, doing + timer, focus, trackers, braindumps, composer on atoms; colour rules. Update the 3 class-coupled assertions in `StartPage.test.tsx`. | #16, #17 |
| B5 | Popup + side panel | Same atoms: neutral wordmark, one lime, chips, rows without rules or colour bars. | #24, #25 |
| B6 | Cleanup | Remove blanket rules in `EXT/brand.css:84-145` as markup lands. | #26 |

Order: B1, B2, B3, B4, B5, B6.

Shared deps (exact): `packages/ui/src/styles.css` (scrollbars), `packages/ui/src/LifeOS/styles.css` (`--los-*`, `.life-os-root` overrides, `.glass-*`),
`packages/config/tailwind-preset.js`, and `@source "../../../packages/ui/src"`, all via `EXT/index.css:2-6`. B does not need A's edits. A's edits to
these three files (A2, A9) change extension output: after each, rebuild the extension and re-shoot new tab, popup, side panel. Clean option, a
later package: extension stops importing the two `packages/ui` style files and owns its `--los-*` map (already in `EXT/brand.css:55-66`).
`EXT/tokens.css` and `packages/ui/src/brand-tokens.css` are two copies of the brand tokens: keep in step by hand.

## 7. Open questions for the owner

1. Lime inside widget cards (timer Start / Stop): spec says no, secondary only. Confirm.
2. Dashboard at 1440 goes from 4 narrow columns to 3 wider ones. Confirm.
3. Shell as flat `--k-bg` page with cards on it, instead of one big card sheet. Reading pages (file viewer, editor) may keep one L2 sheet. Confirm.
4. Legacy theme names `nexus` / `amethyst`: collapse to Dark in Settings?
