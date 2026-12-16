# Layout polish, round 1: audit

Date 2026-12-16. Audit only, no code changed. Scope: `apps/console`, `apps/browser-extension` (new tab first; popup, side panel second).
Inputs: owner screenshots (console dashboard dark, new tab dark), `brand-screens/{console,extension,targets}`, brand repo
(`foundations/principles.md`, `desktop/README.md`, `desktop/screenshots/*`), commit `45c5994` diff.
"Before" look read from source at `45c5994^` (not shot).

Short paths: `UI` = `packages/ui/src/LifeOS`, `W` = `UI/Organisms/Widgets`, `EXT` = `apps/browser-extension/src`.

## Root cause

Brand switch = token swap + global CSS overrides (`.uppercase {text-transform:none}`, pill radius on every `button`, transparent borders).
Markup still old terminal layout: 8-10 px labels, hairline boxes, square controls, literal CAPS strings, hard-coded hues.
Old skin and old markup matched. New skin on old markup does not. Target look needs markup changes, not more overrides.

## Findings, ranked

Severity: P0 = breaks the look everywhere. P1 = clearly unfinished. P2 = polish.

### P0

| # | Screen | Wrong | Brand / target says | Where |
|---|---|---|---|---|
| 1 | Console, all | Inter never loaded. No `@font-face`, no font link in `apps/console` or `packages/ui`. Owner screenshot renders Arial-like fallback. Kills "calm type" at once. | Inter only, 400/500/600. | `apps/console/index.html`, `apps/console/src/index.css`, `packages/ui/src/brand-tokens.css` (`--k-font-sans` names Inter, nothing ships it). Extension bundles it (`EXT/brand.css`); verify it loads in the built new tab, owner shot looks fallback too. |
| 2 | Console dashboard | Elevation inverted and flat. Shell sheet = `--k-card` #232323, tiles on it = `--k-pane` #1f1f1f (darker than their ground) + `lift-1` shadow, which is invisible on dark. No 1 px edge. Tiles do not read as cards. | Dark: no card shadow, 1 px `--k-edge` instead. Card lighter than ground. | `apps/console/src/App.tsx:95` (`.kh-shell`), `UI/Layouts/MainApp.tsx:1753,3600` (tile `bg-[var(--los-pane)]`), `UI/styles.css:93-108` (`.glass-tile`). |
| 3 | Console dashboard | Tile header = raw file path (`Areas/Habits/quit-smoking.habit.csv`) at 50 % opacity, truncated, plus expand + kebab + empty 8 px circle. Reads like debug chrome. No real card title. | Card title = headline 17/23 600. Meta 13 px `--k-mut`. Target shows plain names only. | `UI/Layouts/MainApp.tsx:3454-3510` (`TileContentStructure`), same pattern `UI/Molecules/Tile.tsx:38-71`. Fix: title = file base name, path in tooltip or menu, actions on hover, drop the circle. |
| 4 | Console widgets | Type scale collapsed. Labels 8, 9, 10 px (`text-[8px]`, `text-[9px]`, `text-[10px]`) next to 30 px numbers. Each widget invents its own heading size (`text-lg`, `text-sm`, `text-xs`). No shared rhythm between cards. | Smallest brand size 11 (chip), meta 13, headline 17. One scale. | `W/HabitTrackerWidget.tsx:151,158,175,187,321`, `W/TimeTrackingWidget.tsx:81,137,161,213,229`, `W/TimezoneWidget.tsx:75,79,84,100,111`, `W/EventsWidget.tsx` (10 px meta), `W/ActionLogWidget.tsx:147-182`. |
| 5 | Console, all | All caps survives. CSS override only catches the `uppercase` class. Literal strings stay: UPCOMING, TASKS, ACTION LOG, BOARD OVERVIEW, STOP/START, CHECK IN TODAY, IN 9 DAYS, KANBAN BOARD, STREAMS, TODO ANALYTICS, BACK, NEWEST, 2W, ZEN MODE. | "Don't: all caps." | `W/EventsWidget.tsx:46,51`, `W/ActionLogWidget.tsx:139-182,339-403`, `W/BoardOverviewWidget.tsx:173`, `W/TimeTrackingWidget.tsx:131,137,141,195`, `W/BookmarksWidget.tsx:145-147`, `W/ConsumptionWidget.tsx:334-339`, `W/CommandsWidget.tsx:153,163`, `W/RssWidget.tsx:168`, `UI/Layouts/MainApp.tsx:2598-2626`, `UI/Templates/{KanbanBoard,StreamsBoard,TodoAnalytics}.tsx`, plus `.toUpperCase()` in `W/VacationWidget.tsx`, `W/ConsumptionWidget.tsx`, `UI/Templates/KanbanBoard.tsx`, `UI/Organisms/LogView.tsx`. |
| 6 | Console dashboard | Square tiles (`pb-[100%]`) in a 4-col grid. Content does not fit a square: habit card has a dead band between stats and buttons, timezone card floats centred, time table clips with a fade, travel tile half empty. Last row leaves 3 empty cells. Looks unplanned. | Target: content-sized sheets, generous but even padding (24 / 40 gutters). | `UI/Layouts/MainApp.tsx:1330` (grid cols), `:1699` (gap), `:1753,3601` (`pb-[100%]`). Fix: fixed row height or content height with min, per-widget layout that fills top-down. |

### P1

| # | Screen | Wrong | Brand / target says | Where |
|---|---|---|---|---|
| 7 | Console widgets | Blue used as fill for data and big numbers: heatmap cells, `10h 17m`, year progress bar, outline "check in" buttons, icons. Blue becomes the brand colour by volume. | Blue = selection, links, focus only. "Graphite, not colour." | `--los-accent` uses in `W/HabitTrackerWidget.tsx:253,297,317-333`, `W/TimeTrackingWidget.tsx:85,165`, `W/TimezoneWidget.tsx:78,121`. Fix: data marks in `--k-fg` / `--k-fg2` tints, numbers `--k-fg`. |
| 8 | Console widgets | Stray hues: pink birthdays (`text-pink-500/400`), cyan `#00f0ff` + yellow + old `#0a0a0f` in analytics, orange/yellow status icons, red/yellow boxed chips. | Status only via `--k-ok/bad/warn`. Labels = 8 px hue dot, text stays neutral. | `W/EventsWidget.tsx:74,86`, `UI/Templates/TodoAnalytics.tsx:22-28,102,421-425`, Tailwind palette classes in `W/TodoWidget.tsx` (10), `W/StocksWidget.tsx` (10), `W/BudgetWidget.tsx` (7), `UI/Layouts/MainApp.tsx` (8), `UI/Templates/StreamsBoard.tsx` (5), `W/BoardOverviewWidget.tsx` (5). |
| 9 | Console widgets | Two lime CTAs fight: sidebar compose + big STOP pill. Check-in buttons are thin square blue outlines, 9 px text. "Yesterday done" is a grey slab. Button styles differ per widget. | One lime CTA per region. Secondary = `--k-card` pill, 1 px `--k-line2`. Ghost = no border. 40 px tall. | `W/TimeTrackingWidget.tsx:119-131,183-213`, `W/HabitTrackerWidget.tsx:175,187,228`. Needs one shared button atom in `UI/Atoms`. |
| 10 | Kanban, streams, analytics | Still the old boxed terminal layout: square hairline cards and panels, square segmented controls, tiny caps toolbar, `!` priority marks. Sits inside a 22 px rounded sheet, so two shape languages on one screen. | Radius card 20, row 14, field 12, pill 999. Chips 22 px pills. | `UI/Templates/KanbanBoard.tsx` (`border border-[var(--los-border)]` at 182, 202, 405, 447, 486 and cards), `UI/Templates/StreamsBoard.tsx`, `UI/Templates/TodoAnalytics.tsx`. Global pill rule `UI/styles.css:69-84` skips anything with `rounded-*`, `w-full`, `flex-col`, so results are random. |
| 11 | Console, all pages | No page title. Dashboard starts with cards at the top edge; other views use a small caps title in a crowded toolbar row with BACK. | Display 34/40 600 title + meta eyebrow, then content. | `UI/Layouts/MainApp.tsx:1699` (grid starts at `p-6`), headers in `UI/Templates/*.tsx`. Sidebar already lists dashboards, so the header can be just name + actions. |
| 12 | Console sidebar | Close to target but loose: 244 px (spec 248), items `text-sm` 400 with 15 px feel in shots vs spec `ui` 14/500, active not 600. Stray `~` breadcrumb line under "More". Floating "AI" pill overlaps the account row. Account shows repo + version with clipped second line. Dashboards use the same grid icon 4 times. | Item 36 px, radius 12, active `--k-card` + lift 1 + 600. Account: avatar 28 + name + host. | `UI/Organisms/StatusBar.tsx:271,906,930` (items), `:562` (`['~']` default breadcrumb), `:672` (width), `:793-817,1001` (version), `:257` (group head), AI pill in same file / `UI/Templates/AIPanel.tsx`; `apps/console/src/App.tsx:88` (`md:pl-[244px]`). |
| 13 | Console, all | Scrollbars: visible track (`--k-pane`) and bright thumbs inside cards (events list, time table show arrows and tracks). Two competing rule sets. | Overlay, 8 px thumb `--k-line2`, no track. | `apps/console/src/index.css:57-72`, `packages/ui/src/styles.css:8-34` (thumb `--los-muted`, hover accent, Firefox `scrollbar-color`). |
| 14 | Console widgets | Rows are tinted slabs (`bg-white/5` remapped to 3 % fg) with rules made transparent, so lists look like grey blocks with no rhythm. Table header + rows at 12 px. | Rows by space, 12 x 16 padding, radius 14, hover `--k-paper2`. | `UI/styles.css:124-127,151-159`, `W/EventsWidget.tsx` row class, `W/TimeTrackingWidget.tsx:226-243`, `W/TimezoneWidget.tsx:97`. |
| 15 | New tab | Three shape languages in one column: rounded cards (Pinned, Work), square hairline boxes (Doing, Read later, Braindumps), bare lists. Blanket rule `div.border {radius:16}` misses `section.border` and `li.border`. | Card radius 20/22, one card style. | `EXT/brand.css:118-135`, `EXT/newtab/Today.tsx:158,421,584` (`border border-nt-control`), `EXT/newtab/WorkCard.tsx`. |
| 16 | New tab | Blue everywhere: pinned number boxes, dots, favourite tab groups filled `--k-acc-sub`, `>` prompt glyphs, timer value, focus bar. Env badges DEV/INT/PROD boxed in blue/amber/red, empty badge placeholders (`—` boxes) on rows without env. Green status dots with rings. | Colour carries meaning only. Chips neutral `--k-pane`. Lime = the one CTA. | `EXT/newtab/newtab.css` (`--color-nt-accent`, `-pin-hover`, `-dev/int/prod`), `EXT/newtab/Today.tsx:137,196,219`, `EXT/newtab/StartPage.tsx:840,957` regions, `EXT/newtab/ServiceStatus.tsx`. |
| 17 | New tab | Weak hierarchy. Section heads 12 px muted, same weight as meta; body 13-16 px mixed (`text-[11..20px]` ad hoc). Terminal leftovers: `>` in search, `!` / `>` list bullets, underlined `sync`, text-button `open` / `delete`, tiny `stop` pill. | Headline 17/600 section heads, meta 13. Glass search pill with magnifier + kbd. Ghost / secondary buttons. | `EXT/newtab/Today.tsx:20-21` (section head), `:95-110,175-229,454-465`, search in `EXT/newtab/StartPage.tsx`. |
| 18 | New tab | Grid unbalanced: left column ends early (Read later "Nothing saved."), right column runs long; left column max 1240 px leaves "Likely next" rows very wide with a lone ring far right. Header: logo, date, clocks, repo on different baselines; hairline rule under header kept. | 24 px gutters, even columns, no rules. | `EXT/newtab/StartPage.tsx:761` (`max-w-[1240px] px-8 gap-7`), `:957` (`minmax(300px,1fr)`), header ~`:765-800`; `EXT/brand.css:98-105` keeps `header` border. |

### P2

| # | Screen | Wrong | Where |
|---|---|---|---|
| 19 | Console | Icons 12-14 px, mixed stroke. Brand: 14-22 px, stroke 1.5-1.9, 18 px in nav. | `UI/Layouts/MainApp.tsx:3488,3501`, `W/HabitTrackerWidget.tsx:317-333`, `W/TimeTrackingWidget.tsx` skip icons. |
| 20 | Console | Hard-coded `text-white`, `text-black`, `bg-white/10`, `rounded-sm` in menus and tabs; light mode and tone drift. | `UI/Layouts/MainApp.tsx:3497,2664-2909` (focus-mode tab strip, 10 px `rounded-sm`), `:1936`. |
| 21 | Console | Demo banner floats over content bottom centre, covers chart and task rows. | `apps/console/src/components/DemoBanner.tsx:15`. Reserve bottom padding or dock it in the sidebar foot. |
| 22 | Console | `App.tsx` root still `font-mono` + forced `data-theme="dark"`; relies on preset mapping mono to Inter. Fragile. | `apps/console/src/App.tsx:87-88`, `packages/config/tailwind-preset.js:31-33`. |
| 23 | Console | Timezone tiles, skip buttons, chips use `rounded-md` / `rounded-sm` (4-6 px) inside 22 px cards. Nested radius should be 12-14. | `W/TimezoneWidget.tsx:97`, `W/TimeTrackingWidget.tsx:206`, `W/TodoWidget.tsx` chips. |
| 24 | Popup | Wordmark blue (link colour). Two lime buttons (Update, Add note). "Load" is a black slab. File path chips (`.kh/browser.pinnedtabs.json`) as header clutter. Heads 600 muted, larger than content. | `EXT/app.tsx`, `EXT/components/PinnedTabsPanel.tsx`, `EXT/brand.css:137-140`. |
| 25 | Side panel | Rules between PR rows kept; coloured left bars + boxed colour chips per state (red, amber, green, blue). Todos are cards, PRs are ruled rows: two list styles. | `EXT/sidepanel/StatusChips.tsx`, `EXT/sidepanel/InboxSection.tsx`, `EXT/brand.css:98-110`. |
| 26 | Both | Override layers hide intent: `.uppercase {none}`, `[class*="tracking-"]`, transparent `.border-b/t/l/r` in `.kh-shell`, `.text-black` recolour. Hard to reason about, breaks real borders (fields, tables). Remove as markup gets fixed. | `UI/styles.css:61-91,134-159`, `EXT/brand.css:84-145`. |

## What the old look did better

- One consistent system. Mono type, caps + wide tracking, 1 px hairlines, square corners, black ground. Every widget was built for it, so tiny 9-10 px caps labels read as intended instrument labels.
- Tight grid. Tiles tiled edge to edge (`gap-px`, ring hairlines, no padding). Square cells looked deliberate as a panel wall. Now the same squares float with 16 px gaps and show their empty space.
- Clear separation. Hairline borders + neon accent on pure black gave strong contrast. New surfaces sit 4-6 lightness points apart with no edges.
- One accent, used the same way everywhere (green on black). Now blue (data, links, selection), lime (CTA), pink, cyan, yellow, orange all show at once.
- Caps headings were styled caps (class + tracking). Now caps are leftover strings in a sentence-case font: looks like a bug.
- Dense data at a glance: path header fit the "files" idea in mono. In Inter at 50 % opacity it is noise.
- New tab: mono grid with ruled rows aligned columns of text exactly. Proportional type without rules lost the column alignment; nothing replaced it.

## What the target has that the app lacks

- Big title + eyebrow per surface. One headline size for card titles.
- Few surfaces: pane (sidebar), bg (list), one lifted card. Not cards in a card on a page.
- Rows with 2-3 text lines on a fixed scale (15 / 14 / 13), counts right-aligned tabular.
- Neutral chips and pills, 40 px glass buttons, exactly one lime control.
- Empty states designed (icon ring, title 24, one line, one button). App shows blank space or "Nothing saved."

## Suggested order for round 2

1. Ship Inter in the console (#1). Fix surface order + dark edge (#2).
2. Shared atoms: card header (title + hover actions), section head, button (primary / secondary / ghost), chip, stat. Use `--k-*` type scale tokens.
3. Dashboard grid: drop squares, content rows, page title (#3, #6, #11).
4. Sweep widgets: sizes, caps strings, blue-as-data, stray hues (#4, #5, #7, #8, #9, #14).
5. Kanban / streams / analytics shapes (#10). Scrollbars (#13). Sidebar details (#12).
6. New tab: one card style, neutral chips, section heads, column balance (#15-#18). Then popup and side panel.
7. Delete blanket overrides once markup is clean (#26).

Not done here: no "before" screenshots, no light-mode pass beyond the supplied shots, Files / Ideas / Shortcuts / Business / Settings views not opened.
