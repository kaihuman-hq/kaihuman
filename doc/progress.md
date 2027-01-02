# Progress

## 2027-01-02 — Hosted MCP connector for widgets

- New `apps/mcp-worker` (`https://mcp.kaihuman.com/mcp`): a remote MCP server for Claude and other agents with 39 tools over every widget kind: todos, action log, events, vacations, trips, habits, time, budget, portfolio, meters, data collections, bookmarks, read later, prompts, commands, world clocks, feeds, board overview and palette entries; plus creating widgets and placing them on dashboards.
- Sign-in with OAuth through a GitHub App; the user picks one repository. Each change is one commit, and is applied again to the new text when another device saved first.
- Bookmarks, budget and data-collection edits are small copies in the worker, because their logic lives in `packages/ui`, not in `packages/formats`.
- Not live yet: needs the GitHub App, the KV namespace id and the secrets (`apps/mcp-worker/README.md`). The deploy workflow fails until the id is set.

## 2026-12-31 — Mobile design pass, every view

- Went through all 75 mobile views and states in light and dark, iOS and Android look, and aligned them: one left edge per card, search pills, neutral icons, badges under the title, no rules between rows, sentence case, figures in Inter with tabular digits, short day-first dates and grouped amounts (`src/ui/format.ts`).
- Dashboard: the line under the title says what wants attention ("1 todo overdue and a timer running.") instead of the tile count.
- Fixed: the Board tile always said 0 open, because it only got its own file; it reads every todo file now. More, Settings, Notifications, Command palette and Usage had no back button. Segments cut their labels ("Next 7 D…", "Mont…").
- Tasks use the same round check as Streams; an idea's status is a row of chips; long blocks of equal statistics became short lists; habit history opens at the newest week; metrics show a trend line; palette defaults sit behind one button; inline code in notes and wiki pages is drawn as code.
- `scripts/contrast-audit.cjs` now opens the kanban board (its step clicked the heading before).

## 2026-12-30 — Mobile colours and contrast, every view

- Every text, icon and chart mark on about 75 mobile views and states now meets WCAG AA (4.5:1 text, 3:1 icons and marks), light and dark, in the iOS and the Android look, and every colour comes from the theme. `scripts/contrast-audit.cjs` measures it in the web preview.
- Fixed: Android row icons (More, Settings, Business, Files) were drawn in the tile's faint fill at 1.3:1. Dashboard tiles drew data in lime, 1.6:1 in light mode; data is blue now, as in the detail views, and lime stays with the ＋. The selected segment was 1.1:1 on its track and now looks like a selected chip. Stock and consumption charts used fixed bright hues that washed out in light mode; they take the scheme's `series` and status colours. Page dots, quiet bars, empty meters, overdue badges and disabled rows are stronger.
- One `Switch` (`src/ui/switch.tsx`) replaces four switches in the system colours and one in blue. The date picker and loading spinners take the app's colours.
- The router now gets a navigation theme with the app palette (`useNavigationTheme`). It fell back to the library's light theme before, also in dark mode.
- Home-screen widgets keep their own palette and are not part of this change.

## 2026-12-30 — Mobile Save button contrast in dark mode

- The Save / Add / Cancel buttons in the iOS navigation bar were grey text on light grey glass in dark mode. iOS 26 draws that glass itself, in the bar's own light or dark style. The native stack takes the style from the navigation theme, which the app never set, so every bar was drawn as light.
- `useStackScreenOptions` now passes the app scheme as `headerUserInterfaceStyle`, so all native headers follow light and dark. Regression test in `stack-options.test.tsx`. Needs a device check: the web preview does not draw the glass.

## 2026-12-30 — Mobile Home button

- Home (bottom left) always lands on the top of the first dashboard. Before, it did nothing on a tile's detail or on another dashboard page (the Today tab was already focused), and from pushed screens such as Business it opened a second copy of the tabs on the last dashboard used. `requestHome` in `src/screens/dashboards.ts` resets the pager; both bars pop to `/dashboard` with `dismissTo`.
- Long-press Home opens a card with the More links (Board, Ideas, Business, Settings and so on), on every screen that has the bar. Sign out stays in More only. `src/views/home-menu.tsx` reads the same `WORKSPACE` list as the More screen.
- Settings opened from that menu has More under it, so its back button works.

## 2026-12-29 — Mobile consumption widget redesign

- Recent tab: each day has a heading (`Today`, `Yesterday`, `Sun 27 Dec`) and one line per meter: name, a use bar (one hue, scaled per meter across the shown days) with a tick for the same day last year, the value with its unit, and the change against last year in green or red (judged by `higherIsBetter`). A meter with no use on any shown day (solar in winter) is left out and named under the list. Replaces the run-on `Electricity 12 kWh (last year 0.5) · …` subtitle.
- Meter summary: the year's use as the headline with a smaller unit, `Reading 28376 · Tue 1 Dec`, and on target meters a tick where the calendar year stands plus `on pace` / `over pace` / `under pace`.
- Years tab: per year one line per meter with total, per day and the change in daily use against the year before.
- Pure helpers `recentDays`, `hiddenRecentMeters`, `shortDate`, `yearFraction` in `consumption-tile.ts`; `Meter` takes an optional `mark`.

## 2026-12-29 — Mobile usage report (on device)

- New `apps/mobile/src/usage/`: an in-memory log of views opened (expo-router route patterns such as `board`, `ideas/[slug]`, never titles, file names or ids), time on screen while in the foreground, the time from a navigation to the next drawn frame (median, p90, max over the last 40 samples per view) and app start to first screen.
- The Board hub books its modes as `board › streams`, `board › tasks` and `board › board`; a mode switch is timed too.
- Cost: a few object writes per navigation and one `requestAnimationFrame`; storage is read on the first record and written at most every 20 s and when the app goes to background (`kh:usage:v1` in core storage). Errors are swallowed so tracking never breaks a screen. Nothing is sent anywhere.
- More → Settings → Usage report shows starts, start time and the most opened views, and shares or copies the whole report as text with a Markdown table, written to be pasted into a chat. Reset clears it.

## 2026-12-29 — Mobile stocks widget: period list

- The list of latest periods under the bars now shows each period on three lines: period and value; invested and the change in money against the previous period; profit and the change in percent. Lines 2 and 3 share one size (footnote, mono, tabular figures), and a thin bar on the leading edge is green or red by the direction.
- A header names the list (`Latest months` and so on) and the oldest period reads `first` instead of a change. Row data comes from `periodRows` in `stocks-tile.ts`.

## 2026-12-29 — Mobile Board: Streams view redesign

- Each todo file is one card: colour dot (tap to change), name, open count, a progress bar (done of all non-rejected items) and "x of y done · n in progress". The "List colour" row per card is gone.
- Rows lead with a round check: tap finishes an open item or reopens a closed one; in progress shows as a filled blue dot. Priority shows only when set, next to the due badge (new in Streams) and the tags, on one line under the title.
- Cards preview five rows with "Show all N"; the add field is a quiet row at the card's foot that keeps focus after return.
- Long press opens one sheet for status, priority (cycles in place), due date and order (Top / Up / Down).
- Above the cards: "N open · n in progress · k lists" replaces the "Streams" heading and the file line; the jump field shows from four lists on (the chips cover fewer).
- `ListRow` gains a `lead` slot for a control in the icon's place. Pure counts in `src/screens/stream-summary.ts` (tested).

## 2026-12-29 — Quick todo to a project (console and mobile)

- A project is a `.todos.md` file (the lists behind Board and Streams). Shared rules in `packages/formats/src/project-todos.ts`: projects in a fixed order (last used first, then Inbox, then by name), recent list, and the path for a new project (beside the last project used, else the app folder; a name that is already a project adds to it).
- Console: press `i` anywhere outside a text field (or send the `kh:quick-project-todo` window event). A small box opens over the page: type, Enter. The project is the last one used; chips for the five first projects, or type a name (autocomplete; a new name creates its file). Esc closes. `apps/console/src/components/QuickProjectTodo.tsx`.
- Mobile: ＋ → Todo shows project chips instead of the "Saves to …" file row; the last project used is selected, New project names a new list. The toast says where it went ("Added to Acme").

## 2026-12-29 — Mobile widgets: habit, events, time tracking, world clocks

- Dashboard tiles: the title may take two lines, so "Quit smoking" or "Work birthdays" is no longer cut after a few letters.
- Habit: the streak is the headline (with best run), weeks in a row and check-ins in two tiles, and a new By month list (share of days reached per month as a thin bar, `done/days`, change in points against the month before). Helpers `habitMonths`, `bestStreak` in `habit-tile.ts`.
- Events: grouped by month; the date block shows day and weekday; a right-hand countdown (`in 4 days`, `in 6 months`) that is highlighted within a week (`groupEventsByMonth`, `eventCountdown`).
- Time tracking: days and weeks as lines with a thin bar, a tick at the average of finished days or weeks, the hours and the difference from the average; break buttons `+15m` `+30m` `+1h` on one line; the daily chart no longer drops to 0 h on a day still clocked in.
- World clocks: each zone says how far it is from here (`1 h ahead`, `5 h 30 min ahead · tomorrow`) instead of its UTC offset, with a moon for night hours; the year progress is one line above its meter.

## 2026-12-29 — Mobile: one glass bottom bar

- The two stacked bars (search pill with ＋, then the Today · Board · Ideas dock) are one row, as in iOS 26 Mail: a round Home button, the search pill and the lime ＋, 50 pt high.
- Board joins Ideas in the More menu (round button, top left). The bar, its buttons and the menu button use system Liquid Glass (`expo-glass-effect`) on iOS 26, with the old paper dock fill elsewhere. The search screen draws no bar under its own field.
- Needs a new native build (new native module).
- Mobile build CI: the Android job no longer deletes `/usr/local/lib/node_modules` (same `spawn npm ENOENT` fix the screenshots job got on 2026-12-21).

## 2026-12-21 — Mobile screenshots CI fix

- The Android job no longer deletes `/usr/local/lib/node_modules` while freeing disk space: that removed npm, and `pnpm/action-setup` failed with `spawn npm ENOENT`.

## 2026-12-20 — Mobile colour contrast (WCAG AA tokens)

- `apps/mobile/src/theme/tokens.ts` takes the console's retuned values (light `mut` #666664, `acc` #2563c7, `ok` #107539; dark `mut` #a6a6a6, `acc` #72a7f7, `bad` #ff8580, `ringMid` #7a7a7a) and a brighter dark `edge` (#3a3a3a).
- Palette: `fill` now uses `chip` (dark #3a3a3a instead of #2a2a2a), so fields and chips read on a card; new `control` role (`ringMid`) outlines iOS text fields at 3:1.
- Header icon buttons (file raw/view toggle, Board ＋, tile Open file / ＋, Close) use the new `HeaderIconButton`: a `fill` disc with a `label` glyph, replacing accent glyphs that vanished on iOS 26's light-grey bar glass in dark mode.
- Cards and grouped lists carry the hairline `edge` in dark mode too; dock, search pill and menu button use `edge`; the search glyph uses `label`. Modal scrims use `colors.scrim`; the square tile's check-in pill uses `onDanger` instead of white.
- Regression test `apps/mobile/src/theme/contrast.test.ts`: WCAG ratios for every text (4.5:1) and glyph/control (3:1) pair in light and dark, plus a guard against raw colour literals in `app/`, screens, navigation, ui, views and editor (chart and tile-tone modules allowed).

## 2026-12-20 — Console colour contrast (WCAG AA tokens)

- Brand tokens (`packages/ui/src/brand-tokens.css`) retuned so every text role reaches 4.5:1 on every surface (`bg`, `pane`, `card`, `dock`, `paper2`, `chip`, `tab-on`) in light and dark. Light: `--k-mut` #8a8a88 → #666664, `--k-acc` #2f6fd6 → #2563c7, `--k-ok` #137d41 → #107539. Dark: `--k-mut` #8f8f8f → #a6a6a6, `--k-acc` #4f8ff0 → #72a7f7, `--k-bad` #fd736d → #ff8580, `--k-ring-mid` #666666 → #7a7a7a. `--los-accent-rgb` follows `--k-acc`.
- Cascivo bridge (`packages/ui/src/cascivo.css`) now applies at `:root` as well as `.life-os-root`, so portals into `<body>` (sheets, menus) use the brand palette instead of Cascivo's, and maps `--cascivo-color-secondary*` onto `--k-chip` / `--k-tab-on` / `--k-paper2` / `--k-fg`.
- `WikiView` accent buttons use `--k-on-acc` instead of hard-coded white (3.2:1 in dark).
- No token names added or renamed. Hairline borders (`--k-line`, `--k-line2`) stay decorative and are not held to 3:1.
- Regression test in `packages/ui/src/tokens.test.ts` computes WCAG ratios over the token pairs and checks the system-dark block matches the explicit dark block.
- Not changed: `apps/browser-extension/src/tokens.css` and `apps/mobile/src/theme/tokens.ts` still carry the old values.

## 2026-12-20 — Console page contrast

- Quick capture pages: muted hint text no longer fades with `opacity-50/60`; it uses `--los-muted` at full strength.
- `AuthCli` uses `--los-*`/`--k-bad` tokens instead of `text-white`, `text-red-500` and `nexus-*`; the task-board scrim uses `--los-bg`.
- `style-guard.test.ts` forbids raw neutrals and faded muted text in those pages.

## 2026-12-16 — Slack terminal actions in the browser extension

- Side panel settings → **Slack terminal actions**: named commands that appear in Slack's message menu (app.slack.com, after "Copy link"). Picking one opens a new terminal running the command, with the message in `KH_SLACK_TEXT`, `KH_SLACK_LINK`, `KH_SLACK_AUTHOR`, `KH_SLACK_CHANNEL`, `KH_SLACK_TS`, `KH_SLACK_THREAD_TS`, `KH_SLACK_TEAM` and `KH_SLACK_PAGE_URL`.
- Extension: `src/content/slack.ts` (MutationObserver on Slack's menus, entries cloned from "Copy link"), registered with `chrome.scripting.registerContentScripts` only while actions exist and `https://app.slack.com/*` (optional, asked on Save) is granted; `src/background/terminal-actions.ts` runs only stored commands, a page can only pick one by id.
- Native host (`kh`, `apps/palette-plugin/src/native_host/terminal.rs`): new `RUN_IN_TERMINAL` message. Linux uses `$TERMINAL` or the first of x-terminal-emulator, gnome-terminal, konsole, xfce4-terminal, kitty, alacritty, wezterm, ghostty, foot, xterm; macOS uses Terminal.app. The context is exported as quoted `KH_*` variables (other names are refused) and the terminal runs in its own process group so it outlives the host. Needs a `kh` built from this change.
- Docs: new docspack page `41-slack-terminal-actions.md` (rendered on the landing page at `/docs/slack-terminal-actions/`): setup, usage, variables, terminal choice, security, troubleshooting; three eval queries. The browser extension page now says `kh native-host install` instead of the old `kaihuman-palette` command.
- Checked end to end in Chromium with the built extension, a mock Slack page, the real `kh` host and a stand-in terminal.

## 2026-12-16 — Layout polish post-merge check

- Extension `tokens.css` defines `--k-dot-s` and `--k-dot-l` (light and dark), so the shared `Chip` dot is no longer blank. Other derived tokens already matched `brand-tokens.css`.

## 2026-12-16 — Extension layout polish

- Inter now loads in the new tab and side panel (font CSS is imported from the JS entries).
- Type roles `text-nt-display` to `text-nt-kbd`; 12 px floor, Kbd 11.5 px.
- Local atoms in `apps/browser-extension/src/components`: Card, SectionHead, Row (with a `hint` tooltip), Chip, Button, IconButton, Segmented, Kbd, EmptyLine.
- New tab uses a 12-column grid, 7 / 5 (main column and side column).
- Chips are neutral; one lime per view (compose, the true primary action, the unread dot).
- Popup and side panel render on the atoms.
- Blanket control overrides in `brand.css` removed, so atoms and field classes set their own radius.
## 2026-12-16 — Console layout polish

- Inter only, bundled, weights 400 / 500 / 600. `font-mono` resolves to Inter; `font-code` keeps JetBrains Mono. Text floor 12 px (kbd 11.5 px). Sentence case in source strings; no `uppercase`, no `tracking-*`, no `.toUpperCase()` for display.
- Theme picker: Light / Dark / System. Stored `nexus` and `amethyst` still load and mean Dark; the stored value changes only when the user picks. System follows the OS setting while the app is open.
- Surface ladder (`brand-tokens.css`): L0 `--k-pane` sidebar, L1 `--k-bg` page (pages paint no ground of their own), L2 `--k-card` with a 1 px `--k-edge` and light `--k-lift-1`, L2 inset `--k-paper2`, fields on `--k-line2`, L3 float `--k-dock` with `--k-lift-2`. `--k-shadow-card` is derived.
- Type scale keys in `tailwind-preset.js`: `text-k-display`, `-title`, `-headline`, `-row`, `-body`, `-ui`, `-meta`, `-time`, `-chip`, `-kbd`. Size, line height, tracking and weight live in one key.
- Data ramp `--k-data-0` to `--k-data-4` (paper2, ring-lo, ring-mid, ring-hi, fg) for charts and heatmaps. Analytics lost its cyan, yellow and hex colours.
- Atoms in `packages/ui/src/LifeOS/Atoms`: Button (primary lime, secondary, ghost, danger; 40 / 32 px pills), IconButton, Chip, Segmented, Field / Select / Textarea (40 px, radius 12), Kbd, Card / CardHeader, PageHeader / SectionHead, Row, Stat, EmptyState.
- Lime only on the sidebar compose, one primary CTA per page, dialog or form, and the unread dot. No lime inside widget cards: timer Start / Stop is secondary.
- Dashboard: 3 columns at 1440 px (`repeat(auto-fill, minmax(320px, 1fr))`, 152 px rows, dense, max 1280 px). Tile sizes S (1 × 1), M (1 × 2), L (2 × 2), XL (2 × 3), set by file kind in `Layouts/tile-layout.ts`; expand goes one size up. Tile header is `Card` + `CardHeader`.
- One sidebar on every page, built from `navbar-items.ts` (`StatusBar`). The menu is a 360 px float (`--k-dock`) with `Row` items and sentence-case labels.
- Boards, files, settings, ideas, shortcuts and business pages are on atoms, with `PageHeader` and content capped at 1280 px.
- Style guards (`style-guard.test.ts`) keep tiny text, caps, tracking, `.toUpperCase()`, lime in widgets, hue classes and hex colours out of the cleaned paths.
- Blanket overrides removed from `.life-os-root`: uppercase, tracking, the global pill button, the lime recolour of accent buttons, the `bg-white/N` remap, `.glass-*` and `.cyber-grid-bg`, and the scanline and glow on `TileFrame`. Markup that needed them now uses `--los-cta`, `--k-paper2` or the atoms.

## 2026-12-16 — Desktop palette (Tauri app) removed

- `apps/desktop-palette` is gone: the desktop palette is magic-palette with the kaihuman plugin and `kh` (`doc/palette-guide.md`).
- `release-binaries.yml` ("Release CLI") builds only `cli-v*` tags; the `desktop-v*` job is removed. The root `Cargo.toml` no longer excludes the Tauri crate; the lockfile drops the app.
- Docs: docspack page `51-desktop-palette.md` and its eval queries removed, other pages point at `apps/palette-plugin` instead; `doc/features.md` marks the Tauri section as removed; README, CLAUDE.md and code comments updated.

## 2026-12-16 — Console, extension and mobile take the kaihuman brand

- `packages/ui/src/brand-tokens.css` brings in the `--k-*` tokens (graphite light/dark, lime on ink, blue accent). `--los-*` and the Cascivo brand layer (`cascivo.css`) now map onto them, so every component follows the theme: light, dark (`nexus`/`amethyst` are legacy names for dark), or the system setting on first run.
- Inter only (`font-mono` now resolves to Inter; `font-code` keeps JetBrains Mono), sentence case, no tracking, soft card shadows, hairline borders, pill buttons. Lime on ink is Cascivo `primary` and bg-accent+black CTAs; blue carries focus, selection and links.
- `tailwind-preset.js`: `nexus.*` colours are now brand variables; added `k.*`.
- Browser extension: `src/tokens.css` + `src/brand.css` map `--los-*` and `nt-*` onto `--k-*`; bundled Inter replaces Noto Sans Mono; lime-on-ink CTAs, blue selection, light/dark from the system.
- Layout pass: console gets a borderless sidebar (search pill, lime compose, nav tiles) and one rounded content card with gaps; dashboard widgets are rounded cards. Mobile gets icon-only floating dock, a permanent search pill with lime `+` above it, a round menu button and a big-title header.
- Console sidebar lists the dashboards ("Dashboards" section); picking one returns to the dashboard view.
- Mobile quick menu is a floating card anchored above the search pill; its lime + turns into the close button (drag-to-dismiss dropped, with its tests).
- Review fixes: mobile quick-capture routes no longer crash (React #300: `CloseButton` passed as `headerRight` ran its hooks in the header), Today pager pages get a bounded height so the last tiles scroll above the dock, search Cancel no longer overlapped. Extension: action log form full width, sidepanel PR reason chips deduped against status chips, new-tab "Coming up" sorted by date.
- Mobile: `src/theme/tokens.ts` (brand tokens) drives `Palette` and one Inter type scale; lime `cta` for filled button, FAB and the floating tab-dock `+`; blue accent; 22 radius cards with lift; no row separators.

## 2026-12-15 — Cloudflare deploys build only their target

- `template-deploy-to-cloudflare.yaml` dropped its `pnpm run build` step: it built every app, Rust ones included, and parallel rustup installs raced ("could not rename 'downloaded' file"), so the landing page had not deployed since 2026-11-18 (no `kh-install.sh` on kaihuman.com) and Life OS deploys failed too. The target's own turbo build (`landing-nextgen:build`, `console:build`) already builds its workspace dependencies through `^build`.

## 2026-12-15 — `install.sh` says it installs the kaihuman TUI and points to `kh-install.sh`

- `install.sh` installs the `kaihuman` TUI from `cli-v*` releases (newest: 0.1.0); the `kh-v0.1.1` release is `kh`, which `kh-install.sh` installs. The download line now names the TUI, and the closing text gives the `kh-install.sh` command, so a newer kh release no longer looks like a stale installer. Regression test in `apps/cli/scripts/test-install.sh`.

## 2026-12-15 — Palette guide: magic-palette ships with magic, one-command plugin install

- `doc/palette-guide.md` and `packages/docspack/docs/22-kh-cli.md`: `magic-palette` comes with the magic installer and `magic update` (since magic v0.1.14), the plugin installs with `magic palette plugin add kaihuman-hq/kaihuman` (magic newer than v0.1.14; the three-step way stays for v0.1.14), `>u` is set up with `magic palette usage setup`. Dropped the outdated `--ref` and "no prebuilt release" notes.

## 2026-12-15 — `kh-install.sh` puts kh on PATH

- When the install directory is not on `PATH`, the installer appends `export PATH="<dir>:$PATH" # added by kh-install.sh` to the login shell's config (`~/.zshrc`, `~/.bashrc` or `~/.bash_profile` on macOS, `~/.config/fish/conf.d/kh.fish`, else `~/.profile`), once. `--no-modify-path` / `KH_NO_MODIFY_PATH=1` keep the old hint. `--uninstall` removes the line. Tests in `apps/kh/scripts/test-install.sh`.
- `apps/kh/tests/it/update.rs` retries running the copied kh on `ExecutableFileBusy` (ETXTBSY race with parallel tests' forks; failed CI once).

## 2026-12-15 — Bundle open Dependabot updates

- One branch for Dependabot PRs #179–#243: vite ^7.3.7, vitest/@vitest/coverage-v8 ^4.1.11, postcss ^8.5.23, storybook and addons ^10.6.2, lockfile-only bumps (babel, browserslist, hono, @hono/node-server, MCP SDK, js-yaml, qs, lodash-es, node-forge, and others), the GitHub Actions group, and the `apps/cli` Rust updates (reqwest 0.13, rusqlite 0.41, warp 0.4, base64 0.23, minor/patch group) plus `cookie` 0.18.3 in the Tauri lockfile.
- warp 0.4 dropped `bind_ephemeral`: `apps/cli` login binds a `tokio` listener on port 0 and serves it with `incoming`. reqwest 0.13 needs the `query` and `form` features.
- `service-worker.today.test.ts`: its `beforeEach` (fresh import of the service worker) gets 30 s; under CI load it hit the 10 s hook timeout, on Dependabot runs too.
- Storybook 10.6 types story args strictly: `NewFileWizard.stories.tsx` types its mock file system as `TileDef`.

## 2026-12-14 — Mobile: badge counts only due todos

- The app icon badge now counts open todos due today or overdue (local date in the snapshot's time zone), not every open todo. Undated and future items stay out.

## 2026-12-14 — `kh` releases with release-plz; `kh-install.sh`, `kh update`, `kh doctor`

- Releases follow boringdevtools/magic: `release-plz.toml` (git-only, no crates.io; only `kh` is released, `palette-kaihuman` has `release = false` and its commits go into kh's changelog via `changelog_include`; tag `kh-v<version>`, changelog `apps/kh/CHANGELOG.md`). `.github/workflows/release-plz.yml` on push to main: `release` tags and creates the GitHub release after a release PR merges, then calls `kh-release.yml`; `release-pr` opens/updates the release PR. `kh-release.yml` builds `kh-<version>-<target>.tar.gz` + `.sha256` for `x86_64`/`aarch64-unknown-linux-musl` (aarch64 via `cross`) and `x86_64`/`aarch64-apple-darwin`, and attaches what built (a failed target only warns). Also runs on a manually pushed `kh-v*` tag.
- Removed the hand-made `kh` job and `kh-v*` trigger from `release-binaries.yml` and `.github/scripts/package-kh.sh` (archive names change from `linux-x86_64`-style to target triples; per-archive `.sha256` instead of `SHA256SUMS`).
- `apps/landing-page-nextgen/public/kh-install.sh` (served at `https://kaihuman.com/kh-install.sh`), modelled on magic's `install.sh`: latest `kh-v` release (other apps' tags and prereleases ignored), `KH_VERSION`/`--version`, `KH_INSTALL_DIR`/`--bin-dir`, `--uninstall`, SHA-256 check, atomic replace. `install.sh` with `KAIHUMAN_BIN=kh` now runs it, so the TUI install is unchanged. Tests: `apps/kh/scripts/test-install.sh` (in kh's `test` script; CI runs it when the installer or `release-plz.toml` changes) and the kh part of `apps/cli/scripts/test-install.sh`.
- `kh update [--check] [--version X]` (like `magic update`, without the daily hint): highest `kh-v` release from the release list (`KH_API_URL`), archive + `.sha256` from `KH_DOWNLOAD_BASE`, replaces the running binary; asks unless `--yes`. `kh doctor`: kh/PATH, git (required), gh, token, repository, magic. Tests against a fake release server (`apps/kh/tests/it/update.rs`).
- **Owner TODO:** optional secret `RELEASE_PLZ_TOKEN` (fine-grained PAT or GitHub App token for `kaihuman-hq/kaihuman` with Contents and Pull requests read/write) so CI runs on release PRs; without it release-plz uses `GITHUB_TOKEN` and the release PR's checks do not start. Allow GitHub Actions to create pull requests (Settings → Actions → General → Workflow permissions). Merge the first release PR to publish `kh-v0.1.0` (no `kh-v` tag exists yet).
- Unverified: the workflows have not run (no actionlint here; YAML parses and `lint-workflows` passes); musl and `cross` builds not tried locally; whether `changelog_include` alone makes plugin-only commits trigger a kh release.

## 2026-12-14 — `kh` and the palette work on a local git clone

- New store `GitStore` (`apps/palette-plugin/src/store/git.rs`), the default for `kh` and the palette plugin: reads fetch + fast-forward at most once per freshness window (30 s, `KH_FRESH_SECS` / `palette.json` `fresh_secs`); every write is one commit with the op's message, pushed at once by `kh`, in the background by the palette. Rejected push: rebase and retry; a conflicting rebase re-applies the op on the new content; a conflict that stays keeps the local commit and exits 4. Offline writes are kept and pushed by `kh repo sync`. A lock file shares the clone between the palette and `kh`; git runs with hooks off and gh as credential helper.
- `kh repo clone [--path]`, `kh repo status`, `kh repo sync`; `kh status` shows backend `git` and the clone's state; `--api` / `KH_STORE=api` keeps the GitHub API store.
- Palette: modes read through `Cx::files()` (clone, or the API until the first background clone is done); a failed background push is a notification. Plugin 0.3.0 (`github.com` added to `net`).
- Fix: `LocalStore --commit` skipped modified tracked files (porcelain's leading space was trimmed); regression test.
- Tests: local bare repositories, no network (store, palette, `kh` end to end incl. two processes at once). Plan section 7, guide, `documentation.md`, features updated.

## 2026-12-14 — Landing home: link to kh CLI docs

- `landing-page-nextgen` home page: a `kh` CLI call-out in the docs section and a `kh CLI` footer link, both to `/docs/kh-cli/`.

## 2026-12-14 — Landing page: install `kh` and use it with magic-palette

- New docs page `packages/docspack/docs/22-kh-cli.md` (rendered at `/docs/kh-cli/` by `landing-page-nextgen`, shipped in `@kaihuman/docspack`): prerequisites (git, gh, `gh auth login`), `install.sh` with `KAIHUMAN_BIN=kh` and the `kh-v*` release archives, `kh auth login --repo`, `kh status`, and the magic-palette marketplace and plugin commands, linking `doc/palette-guide.md`. No clone-store commands are documented; they had not landed.

## 2026-12-14 — Palette parity run (lane P)

- `scripts/palette-parity.sh`: the tests' fake GitHub API as a process (`apps/palette-plugin/examples/fake_github.rs`), the plugin installed from this checkout through a `file://` magic marketplace, one query, protocol or CLI check per checklist row (43 checks, all pass).
- `doc/palette-parity-report.md`: every checklist id classified: 33 pass (automated), 4 differ by the gh choice (accepted), 8 differ for the owner to accept, 17 need a real desktop, X10 is magic's gap, no fail.
- Fix: `kh auth logout` no longer fails when no Secret Service is running (regression test).
- Docs: gh login in the guide, `kh auth`, features, READMEs and plan rows A5/A7/X1/X2; the guide's "not run" commands were run and its Verification rewritten; the native-host text corrected; magic's `marketplace add --ref` bug noted in the plan (section 4).

## 2026-12-14 — `kh` and the kaihuman palette plugin live in this repo

- Root Cargo workspace (`apps/kh`, `apps/palette-plugin`; toolchain 1.94.1); `palette-core` pinned to magic `a72493d58a0aa17f8947c605803acf145dd08526`. `apps/cli` and the Tauri app stay outside it.
- `apps/palette-plugin` (crate `palette-kaihuman`) and `apps/kh` are magic's crates moved here. Same test counts as magic at the pinned rev before the auth change (palette-kaihuman 1187 + 1 ignored unit, 90 integration; kh 2 + 213).
- `kh palette serve` runs the plugin over stdio (protocol v1, other `hello` versions refused). `kh chrome-extension://<id>/` is the native host, and `kh native-host install <id>` registers it.
- GitHub auth uses the gh CLI. Token order: `KAIHUMAN_GITHUB_TOKEN`, then `gh auth token`, then the old desktop-palette keyring entry (read only). `kh auth login` runs `gh auth login`. The console loopback login and `--paste` are removed.
- `plugins/kaihuman` (0.2.0) is an exec plugin through `run.sh`, which shows an "install kh" row when `kh` is missing. `palette-index.toml` makes this repo a magic marketplace; a test checks the index against the plugin's sha256.
- CI: `kh` change filter, rust-cache, root `cargo audit`, `kh-v*` release job, `install.sh` with `KAIHUMAN_BIN=kh` (tested).
- Run: magic `plugin lint` ok, plus a local marketplace add, install and enable, and the query returned the "install kh" row. Not run: real GitHub data, the keyring, the workflows on GitHub.

## 2026-12-14 — Docs: desktop palette via magic-palette and `kh`

- `doc/palette-guide.md`: install magic, magic-palette and `kh`, `magic palette marketplace add kaihuman-hq/kaihuman`, plugin install/enable, login, Hyprland and sway bindings, the migration table from the plan, the native host for the browser extension, and what was run and what was not.
- `doc/documentation.md`: `kh` section (output, exit codes, global options, command groups). `doc/features.md`: plugin and `kh` rows, desktop palette marked deprecated. `README.md`, `apps/desktop-palette/README.md` (deprecation note; the app is untouched) and the browser extension README point to the new setup.
- Written before the code lane landed; the commands that need `apps/kh` or the plugin are marked "not run" in the guide.

## 2026-12-14 — Plan: replace desktop-palette with magic-palette

- `doc/palette-plugin-plan.md`: parity checklist of `apps/desktop-palette` against magic-palette (ids, where each item lives, gaps), the recommended layout (`apps/kh` + `apps/palette-plugin` with a pinned `palette-core` git dependency, `plugins/kaihuman` as an exec plugin, this repo as a magic marketplace), migration, what magic itself needs, and lanes with acceptance checks. Plan only; no code changed.

## 2026-12-13 — Consumption: meter reset and blank cells

- A reading lower than the one before counts as a new meter that started at 0: usage is the new reading. All deltas now come from one shared pass, `withDeltas` in `packages/formats/src/consumption.ts`, used by `parseConsumption` and `addConsumptionEntry`.
- Fix: a blank cell no longer zeroes the next usage. The previous reading is the column's last finite one, so a reset behind blanks still counts (100, blank, 130 gives 0, 0, 30).
- Fix: `addConsumptionEntry` recomputes all deltas, so an entry inserted mid-series also corrects the next one.
- Mobile already used the parsed deltas; regression tests added for entering a lower reading, recent usage and year totals after a reset. Console version bumped.
## 2026-12-12 — Mobile: open-todo count as app icon badge

- The iOS app icon badge shows the number of open todos (backlog + in progress, the widget snapshot's counts). It updates with every replan (todo changes, background sync) and clears at 0 or when notifications are turned off. Needs notification permission; the prompt now requests the badge explicitly.
- Pure logic in `src/notifications/badge.ts` (tested); web and Android failures are swallowed.

## 2026-12-11 — Console: `/quick-todo` mail deep link

- `/quick-todo#text=&url=&due=&stream=` prefills the form (text, due, stream) and keeps the mail link on the saved todo as `[subject](url)`. It never saves by itself. The fragment is cleared from the address bar after it is read.
- Validation in `lib/quick-todo-link.ts` (pure, tested): only http(s) urls, text trimmed and capped at 500, due must be a real `YYYY-MM-DD`, `stream` is a path or a name (case-insensitive), unknown means inbox.
- New stream picker: every `*.todos.md`, preselected from `stream`, default inbox. Hidden when a client is chosen. Version bumped to 0.1.118.
- Sign-in keeps the fragment: `lib/login-redirect.ts` (tested) stores path, query and `#…` in `lifeos_redirect`, so a mail link opened while signed out still prefills after login.

## 2026-12-07 — Spreadsheet: formats apply per cell (like Google Sheets)

- Typing or pasting a value with a detectable format (`12%`, `05.01.2026`) now formats only that cell instead of adopting a column format; a neighbour typed as `5` stays plain. Stored in the `.sheet.json` sidecar as `cells` (`{ "C3": { "format": "percent" } }`); display uses cell format, then column format, then automatic. The column-format context menu is unchanged.
- Engine: `SheetModel.setCellFormat`/`cellFormat`, sidecar parse/serialize (still no sidecar when all defaults), cell formats move or drop with row/column insert/delete, `mergeSheetMeta` merges `cells` key-level. UI: undo/redo covers the format, internal copy/paste and fill down/right carry it, Delete keeps it.
- Tests: engine round-trip, structural shift and merge; controller tests for typing, undo, de-DE paste, internal paste and fill. Spec updated.

## 2026-12-07 — Console: spreadsheet files (`.sheet.csv`)

- `*.sheet.csv` (and `*.sheet.csv.enc`) open as a spreadsheet: virtualized grid, formula bar, keyboard navigation, copy/paste (Sheets/Excel TSV, internal paste shifts formulas), fill down/right, insert/delete rows and columns, column resize and formats, status bar (sum/average/count), undo/redo, autosave. Engine in `packages/formats/src/sheet` (`@kaihuman/formats/sheet`): parser, evaluator with dependency graph, 24 functions, `#REF!` on deleted references, cell-wise mergers. UI in `apps/console/src/components/sheet`, lazy chunk `SheetFileView` (16.5 KB gzip).
- Files stay plain RFC 4180 CSV with canonical numbers, ISO dates and English formulas; unedited rows are re-emitted byte for byte. Locale (`navigator.language`) only affects display and input (de-DE `1.234,56`, `12,5%`, `05.01.2026`, `;` separators). Column widths and formats go to a `.sheet.json` sidecar; encrypted sheets never write one.
- Wired into `FileViewer` (with a "View source" toggle), the dashboard tile list, the focus view (which rendered nothing for sheets before this fix) and the New file wizard (Spreadsheet).
- Review fixes: undo also reverts a column format adopted by typing or pasting; the context menu stays inside the viewport; drag-selecting past the edge auto-scrolls. Added round-trip, de-DE paste, `#REF!` and malformed-formula tests, plus UI tests against the real engine.
- Whole-branch review fixes: `mergeSheetCsv` parsed with the legacy CSV reader and could report a clean merge with shifted cells (now `parseCsvDoc` throughout); an open, unedited sheet reloads when newer content arrives (edits in progress are kept); MIN/MAX no longer overflow the stack on huge ranges; clearing all column meta rewrites an existing sidecar; deeply nested formulas give `#VALUE!` instead of throwing; `.ENC` is matched case-insensitively; copying literal `'=` text keeps the apostrophe; the context menu returns focus to the grid so Ctrl+Z works right after a menu action.
- Console bumped to 0.1.117 (main reached 0.1.116 while this PR was open).
- Sheet perf test budgets also scale with a plain CSV parse timed in the same run, so a slow CI runner (≈9× slower: 1171 ms vs 200 ms) no longer fails it while a real regression still does.

## 2026-12-07 — Fix: deploy workflows failed at startup

- The production environment is now set in the job of the reusable deploy workflow, not on the caller jobs (GitHub rejects `environment:` next to `uses:`); `cf_*` secrets are optional so the environment's own take over, and the workflow lint enforces the new shape.

## 2026-12-06 — Security plan implemented (phases 1–3, except owner-gated items)

- Done: A1 (RSS description is text, 2 MB cap), A2 (`SafeUrl` for all outside links; browser-extension callers handle null), B1 (auth-worker PKCE pass-through, `POST /token`, `__Host-` cookie, `PUBLIC_ORIGIN`), B2 (core/console PKCE sign-in; URL tokens never accepted), B3 (mobile PKCE, link-source gate, `+native-intent`, quick-entry allowlist), B4 (`/logout` revokes the token), C1 (`_headers`: CSP, frame-ancestors, Report-Only strict script policy), D1 (CLI hand-off needs a click and a valid `state`), E1–E3 (share-worker: only tokens of our app, atomic quota and non-blocking events, verified-login landing page), E4 code (deploy workflow, `workers_dev` off), F1 (passphrases behind a non-extractable key; mobile keeps them in memory only), F2 (`kh2` readers), G1 (iOS data at rest), G2 (Android release gate), G3 ("Hide todo text in notifications"), H1–H3 (workflow hardening, workflow lint in CI, dependabot + weekly audit, astro/MCP SDK bumps).
- Not done, with reasons: see `doc/security/plan.md` "Implementation status". F3 (`kh2` writers) is held until F2 ships and PBKDF2 cost on a phone is measured; C2 needs the Report-Only review (M-6); B5 needs the owner's go (M-5); B0 and all deploys are owner actions.
- Follow-ups: mobile sign-out now revokes the GitHub token through one `signOut()` helper (best effort, never blocks); zod (core, kb-mcp to ^4.6.6) and lodash-es (override) advisories cleared.
- Console already bumped to 0.1.116 on this branch (main is 0.1.115), so no further bump.

## 2026-12-06 — Security review round 3 (final evaluation and implementation plan)

- New `doc/security/plan.md`: round-2 fix designs challenged against source and deployed state (OAuth App with `repo` scope confirmed; share-worker not deployed; console served on four hostnames; no CSP live). Sign-in fix simplified to stateless PKCE pass-through; N1 lowered; AAD binding and the share session layer dropped. Ordered tasks in three phases with files, failing regression tests, acceptance checks and model per task; 12 manual owner actions; out-of-scope list. No code changed.

## 2026-12-06 — Security review round 2 (verification, deeper pass, fix design)

- New `doc/security/round2.md`: every round-1 finding re-read against source (19 hold, 3 raised, 10 lowered, the maestro-checksum half of L15 was wrong), 21 new findings (8 medium, 11 low, 2 info; the two highs stand), and eight root-cause themes with fix design, regression tests and migration risk. `pnpm audit --prod`: 2 critical, 44 high. Source reading only: no exploit run, no code changed.

## 2026-12-06 — Security review round 1 (study, threat model, findings)

- New `doc/security/round1.md`: threat model and ranked findings for console, mobile, auth-worker, share-worker and the crypto/parsing parts of `core`/`formats`/`ui`, plus CI and the lockfile. 0 critical, 2 high (RSS description XSS; sign-in callback not bound to a login the app started), 11 medium, 15 low, 4 info. No secrets in the repo. Documentation only, no code changes.

## 2026-12-06 — Mobile: search list no longer starts under the large title; recents remove, Cancel, VoiceOver count

- Fix: `Screen`'s `scrollToTopKey` no longer scrolls on mount (it pushed the recents list one large-title height under the bar). It records the native resting offset from `onScroll` before the first drag and scrolls back to it on a key change only if the user has dragged since. New `keyboardInsets` prop; Search turns it off because it already docks its pill above the keyboard.
- Search: remove button per recent (`removeRecentSearch`, `withoutRecentSearch`), "Clear recent searches" label, Cancel button while the field is focused, result count announced to VoiceOver, picking a recent moves it to the top.
- Not verified on a device (jsdom tests only).

## 2026-12-06 — Mobile: perf round 3 implemented (18 of 19 tasks, task 3 partial)

- Save: capture sheet closes after 300 ms; new-file saves return after the disk write (`createFile(path, content, { push: 'defer' }`, console default unchanged); a write pushes before it pulls.
- Sync: `syncRevision` bumps only when screen content changed (no reload wave after an own push); outbox scans the disk once per process and repo (a timed-out scan rejects and is retried); mobile opens a clean cached file without a GET (`revalidateOnOpen: 'when-stale'`, `loadTree` reconciles open files in that mode).
- Render: native-stack screens freeze when covered (tabs: expo-router hard-codes it off, skipped); widget/notification snapshots only on todo content change (750 ms debounce, flushed on background); search warms once per repo; todo parse cache; board, detail, editor, wiki, knowledge, dashboard and analytics paint from memory and skip unchanged reloads; pager window 3; no per-row animation past 30 rows; quick menu reads storage on first use; filter inputs defer the list filter; UI-memory keys persist 250 ms after the gesture; release builds log errors only.
- Touches `packages/core` (tasks 6–8), so the console version is bumped to 0.1.116. Skips and deviations: `apps/mobile/docs/perf/plan.md` section 6.

## 2026-12-06 — Mobile: perf round 3, implementation plan (docs only)

- `apps/mobile/docs/perf/plan.md`: round-2 designs challenged against the code and the installed libraries (`createFile` without the awaited PUT would break the console's ideas rollback, so it becomes opt-in; adopting the PUT commit as last head and omitting `baseContent` dropped; core content channel reduced to a mobile-side filter; `freezeOnBlur` found off; `parseTodos` timed at 1.5 ms per 200 todos on V8). 19 ordered tasks in 3 waves with files, change, tests, acceptance check and model, plus an out-of-scope list. Tasks 6–8 touch `packages/core` (one console version bump). No code changes.

## 2026-12-06 — Mobile: perf analysis round 2 (docs only)

- `apps/mobile/docs/perf/round2.md`: round-1 findings verified against the code (none dropped; #7, #9, #14, #17, #19, #23, #27, #29, #30 overstated, several line references corrected), 22 new findings in core store internals, cold start, storage backend and signal fan-out, grouped into 7 themes with fix design, data-loss risk and a test or proxy for each. Library defaults could not be checked (`node_modules` not installed). No code changes.

## 2026-12-06 — Mobile: perf analysis round 1 (docs only)

- `apps/mobile/docs/perf/round1.md`: static analysis of the save and navigation paths, 32 ranked findings with file:line and fix direction. Top causes: fixed 800 ms dismiss delay after capture, new-file save awaiting the GitHub PUT, undebounced widget snapshot on every `openFiles` change, global `syncRevision` reloading every mounted screen, no cached first paint on most screens, unvirtualized unmemoized lists. No code changes.

## 2026-12-04 — Quick due presets: +2 / +4 / +12 weeks

- Every quick due list (console due chips and tasks-board menu, reschedule menus, mobile quick-due menu) gets `+2 weeks`, `+4 weeks`, `+12 weeks` after the existing choices (today + 14/28/84 local calendar days, DST-safe). One shared `WEEK_OFFSETS` in `packages/formats/src/reschedule.ts`; a recurring or timed todo keeps its time of day as before. Tests cover labels, order and DST-spanning dates.

## 2026-12-04 — Mobile: one-tap copy for prompts and commands, most used first

- Mobile prompts/commands tile: every row has a trailing copy button (`Copy <title>`, hit target ≥ `metrics.hitTarget`) that copies to the clipboard (new runtime dep `expo-clipboard` ~58.0.4) with a success haptic and a brief "Copied", without expanding. Rows with unfilled parameters open instead, with the first field focused; once filled, the same button copies. Tapping the row body still expands the full text and parameters; the expanded view's button now shares (`Share <title>`).
- Each copy/share bumps a per-entry count stored on the device (`kh.mobile.template-usage`, keyed by file path + title); the list sorts by count when the tile opens (not on each copy, so a row never jumps away under the finger), ties in file order. Pure helpers in `src/views/tiles/template-usage.ts` (tested).

## 2026-12-04 — Mobile: search pill sits right on the keyboard

- Mobile search: with the keyboard up, the bottom pill now rests 8pt above the keyboard (iOS Settings style) instead of floating ~120pt above it. The old `KeyboardLift` offset counted the header and ignored the tab bar the keyboard already covers. `SearchView` now measures its container in the window (`measureInWindow`) against the keyboard top (`useKeyboardTop`, iOS `keyboardWillShow`, Android `keyboardDidShow`) and pads by `keyboardDockPadding` (pure, tested); the ＋ clearance is dropped while the keyboard is up. Other `KeyboardLift` screens are unchanged.

## 2026-12-02 — Mobile: bottom search pill, demo tasks, stocks abs change; Console: stable year-end projection

- Mobile search: the Search tab opens with a rounded pill field at the bottom (thumb reach), above the raised ＋, focused on open; results sit above it. The keyboard Search key still saves recents.
- Mobile demo: todos get due dates relative to today, so Tasks mode shows overdue, today and next-7-days items.
- Mobile stocks tile: average week/month/year growth shows the absolute change beside the percent.
- Console stocks: "Projected year-end" no longer depends on the selected period. `projectYearEnd` in `packages/formats/src/stocks.ts` compounds the trailing-6-month market growth (deposits excluded) to Dec 31; profit = projection − invested.

## 2026-12-02 — Mobile: Search tab, Board hub (Streams · Tasks · Board), cleanup after merge

- Merged the Search-tab and Board+Tasks branches. Tab bar: Today · Board · ＋ · Search · More; the bar stays on every screen except login, onboarding, reminders, auth and demo. Board is a hub with a Streams · Tasks · Board switch (default Streams); `/tasks` redirects to `/board?mode=tasks` and is not a tab.
- Removed the no-op `pullSearch` prop from `Screen` and its uses, the header search icon on board/tasks, and `search-button.tsx` with its test (search is the tab only).
- Removed the search icon from the Today (dashboard) header too.
- Fixed the date-dependent `todo-detail` recurring test by pinning `Date` with fake timers.

## 2026-11-27 — Console tasks: due picker on new tasks, picker stays visible, inline text edit

- `/tasks` add form: the bare date input is replaced by the same due menu rows use (quick options, No date, date picker); the chosen date shows on the trigger. `RescheduleMenu` generalised to `DueMenu`.
- The due popover is `position: fixed`, opens rightwards from its trigger and is clamped into the viewport, so scroll containers no longer cut it off.
- Task text is editable in place: click the text (links stay clickable) or Enter/F2 on a focused row; Enter or blur saves, Escape cancels, empty keeps the old text. Uses `updateTodoText`. Tests in `TasksBoardPage.test.tsx`. Console version bumped.

## 2026-11-25 — Consumption: meter reset handling

- A reading lower than the previous one is a meter swap: usage is the new reading (new meter started at 0), not a negative diff and not 0. One shared helper `readingDelta` in `packages/formats/src/consumption.ts`, used by `parseConsumption`, `addConsumptionEntry` and the mobile tile (`lastPeriodUse`). Across an interpolated gap containing a reset the new meter is interpolated 0 → r1, so the gap days sum to r1 (was: hold r0, usage lost). Tests in `consumption.test.ts` and `consumption-tile.test.ts`. Console version bumped.

## 2026-11-21 — Mobile: tab bar on detail views, iOS-style header actions

- The bottom tab bar now stays visible on every pushed detail screen of the root stack (business, wiki, files, knowledge, braindumps, repos, analytics, weekly review, search, scan, quick-entry screens). It sits below the stack, not over the content. A tab tap goes to that tab's root; the ＋ menu works there too. Login, onboarding, reminders, auth, demo and the business time/payment form sheets stay full-screen. Quick-entry routes are now pushed cards instead of modal sheets, so the bar is not covered. Logic: `src/navigation/detail-tab-bar.tsx` (`showsDetailTabBar`), tests in `detail-tab-bar.test.tsx`, `route-files.test.ts`.
- New-entry forms follow the iOS HIG: Cancel top-left, the confirm action (Add / Save / Done) top-right in the navigation bar or sheet header, disabled while the form is invalid; the big bottom button is gone. Applies to the widget add sheets (consumption, bookmarks, stocks, templates, timezones, vacation, action log, budget, todos, travel), new-file sheet, quick capture and quick entry. Shared helper: `src/ui/form-header.tsx` (`HeaderButton`, `formHeaderOptions`). Tests: `add-entry.test.tsx`, `quick-entry-view.test.tsx`, `views-content.test.tsx`. Mobile only, so no console version bump. Needs a device check.

## 2026-11-19 — Console: due-date picker gets Today / No date, stays on screen

- The per-row reschedule popover on `/tasks` now offers Today, Tomorrow, Next Saturday, Next Monday (strictly after today), No date (clears the due) and the date input. A due time is kept when the task has one. "Day after tomorrow" dropped from this menu only.
- The popover is clamped to the viewport after opening: shifted horizontally with an 8px margin, flipped above the trigger when it would overflow the bottom.
- Date math: `today` added to `rescheduleDate`, new `QUICK_DUE_OPTIONS` in `packages/formats/src/reschedule.ts` (tests incl. year-end). Mobile keeps `RESCHEDULE_OPTIONS` unchanged; no other consumer of the picker.

## 2026-11-19 — Mobile: habit tile catches up missed days

- A habit tile that is behind on check-ins turns red-ish (danger tokens, light and dark) with "N days behind" and a row of day chips ("Tue ✓ Wed ✓"); a tap checks that day in with its own date through `toggleHabitDay`, the same write path as the detail screen. 0 days behind: unchanged.
- Habits are daily (no schedule in the file). Days before the first check-in never count, so new habits stay normal. More than 2 days behind: the tile stays red and counts the real gap ("7 days behind"), but only the last 2 days are offered; older days are back-filled in the detail heatmap.
- Pure logic in `glance/habit-behind.ts` (`habitBehind`), tests in `habit-behind.test.ts`, `trackers.test.ts`, `square-tile.test.tsx`. No `packages/core` change, so no console version bump. Needs a device check.

## 2026-11-19 — Mobile: pull-down only opens search; Settings → Sync now

- Pull-down on `Screen` (opt in with `pullSearch`) now only opens search past 36pt, decided on release. Pull-to-sync is gone: no `RefreshControl`, no spinner, `useRefresh` removed. Screens that relied on it now also re-read on `useSyncRevision` and refresh on focus (`useFocusRefresh`): wiki page, idea detail, todo analytics. Existing automatic sync (launch, foreground, tab focus when stale, 60 s poll, write, reconnect, background task) is unchanged.
- Settings has a "Sync now" row (`useSyncNow` → `refreshAll`): disabled with "Syncing…" while running, then "Synced just now" or "Sync failed: …". Tests: `pull-search.test.ts`, `hooks.test.tsx`, `settings-views.test.tsx`, `ui.test.tsx`. Needs a device check.

## 2026-11-18 — Mobile: pull-down always synced, never opened search (fix)

- Root cause: UIKit's refresh control fires `onRefresh` as soon as its own threshold is crossed while still dragging, so sync always won before the release-offset check ran (which also assumed the offset from the header height). `Screen` now decides on release from the deepest pull of the drag, measured from the offset where the drag began (`createPullTracker`): <36pt nothing, 36–80pt search, ≥80pt sync. The native control only shows the spinner. Regression tests in `pull-search.test.ts`. Needs a device check.

## 2026-11-18 — Mobile: Siri add todo (inbox, stream, due date), next birthday

- Root cause of "Neues Todo zu kaihuman" failing: the only German phrase was "Neues Todo in kaihuman", and the intent only opened the app. New phrases "New todo for / Add a todo to kaihuman" (DE "Neues Todo zu … / Todo zu … hinzufügen"); the todo is saved without opening the app, with an optional due date (dated todos are queued and added on next app open).
- "Add a todo to <stream> in kaihuman" (DE "Todo zu <stream> in kaihuman hinzufügen"): the stream is picked from the todo files in the widget snapshot; the todo is queued into that file (`StreamIntents.swift`, `save-capture.ts`).
- "What's the next birthday in kaihuman" (DE "Wann ist der nächste Geburtstag in kaihuman"): answers name, date and days from the birthdays in the widget snapshot (`packages/core/src/widget-birthdays.ts`, `BirthdayIntent.swift`).
- The three "Add to inbox" shortcuts were merged so the app stays at the iOS limit of 10 App Shortcuts. Swift not compiled here; needs a native rebuild and device check.

## 2026-11-18 — Mobile: pull-down search, braindumps, scan crash, live clock

- Pull-down on any `Screen` with refresh: a short pull (36–80pt) opens search, a longer pull still syncs. Threshold logic in `src/ui/pull-search.ts` with tests.
- Braindumps: ＋ menu → Braindump creates one; More → Braindumps lists them (`app/braindumps.tsx`, `src/views/braindumps-view.tsx`).
- Scan document no longer crashes: `app.json` gets `NSCameraUsageDescription`; the native scan call and scan view report errors instead of crashing. Needs a native rebuild.
- Dashboard clock: `DashboardPager` ticks `now` every minute via `useLiveNow` instead of only on reload. Regression test added.
## 2026-11-18 — Vacation research file (`.vacation.json`)

- New file kind for comparing vacation destinations, one file per search. Format and tolerant parser in `packages/formats/src/vacation.ts`; console `VacationWidget` with filter by status and sort by price, rating or name, plus add and edit forms. New File → Vacation research. Standalone: no link to `.travel.json`.
- Mobile: `.vacation.json` tile (window, destinations with status filter, price, rating, Maps link) and an Add destination sheet; never writes over unreadable content.
- Docs: `packages/docspack/docs/70-file-formats.md` and `31-console-widgets.md`; feature row in `doc/features.md`.

## 2026-11-18 — Business documents: print offers in the browser

- Console Business → Documents (`/business/documents`, `/business/documents/:slug`): lists `.kh/business/documents/<slug>.md`, live preview in an iframe, **Print / Save as PDF** (hidden-iframe `window.print()`), problems with field names; "New document" from a sample; print settings form.
- Formats: `BusinessProfile.print` (letterhead, paper, accent, font, website, logo, bank_name, validated), `documents.ts` (frontmatter split, `companyFromProfile` mapper, client slug resolution, `extends`-style merge, `setProfilePrint`), `document` and `asset` path kinds, `repo.documents`. Business tools version 1.5.0 (the check knows the new paths).
- Console `lib/business/print/`: the spike as a module. narro bundled for Preact by `narro.vite.ts`, whose node stubs apply only to narro's own imports; fs-free render with repository images and logo as data URIs, narro's render rules; `offer-whole-product` as a built-in TS template (no repository code runs). The chunk loads by `import()` (≈143 kB); main bundle +3.8 kB gzip for the pages.
- Tests: mapper, client resolution, print settings, ladder (325.000 − 75.000 − 200.000 = 50.000 €), summary wrap, wording overrides, parity with narro `renderHtml` on its example, pages. The spike folder (incl. `reference/`) is removed.

## 2026-11-18 — Spike: `@getnarro/pdf` in the browser

- New runtime dependency `@getnarro/pdf@0.0.0` in `apps/console` (listed in `minimumReleaseAgeExclude`; approved). Spike only, no UI yet: `apps/console/src/spikes/narro/` bundles it with fs/path stubs on Preact, renders an offer to full HTML without fs (parity-tested against `renderHtml`), and the Chromium PDF check shows DIN 5008 pagination and per-page footer work. Findings in `FINDINGS.md`.

## 2026-11-18 — Braindump: save to file (⌃⇧S)

- Desktop palette braindump window: ⌃⇧S (⌘⇧S on macOS) opens a native save dialog and writes the text to a file on disk. The name is suggested from the first line with `.md` as the default; the extension the user types is kept. GitHub autosave is unchanged.

## 2026-11-15 — Tasks: due date on create, search all tasks

- Console `/tasks`: the quick-add form has a date input; the new todo gets that due date (via `addTodoEntry`'s `due` option). Tests cover add with and without a date.
- Console `/tasks`: a "Search all tasks" field filters every task across all lists, case-insensitive; an empty term shows the normal view. Pure logic in `pages/taskSearch.ts` with tests.

## 2026-11-14 — Mobile: search from every screen, board jump-to-list add

- The shared stack header (`useStackScreenOptions`) now carries the search button, so every pushed screen (Business, Analytics, Wiki, Knowledge, Repos, Files, tile and todo/idea details, More sub-pages…) has it. Screens with their own right-hand controls (file mode toggle, tile open/add, iOS board ＋) use `searchHeaderRight` to keep both. Sheets and the search screen itself stay without it.
- Search is pushed, never replaced, so back (or back after opening a result) returns to the origin screen. Tests cover the push, the shared option and a no-`replace` guard on the search flow.
- Fix: the stack default `headerRight` was the `SearchButton` component itself. The navigator calls `headerRight` as a plain function inside its header render, so the button's hooks ran there; a screen that set its own `headerRight` (every dashboard tile) then crashed with "Rendered fewer hooks than expected". The default now returns an element (`searchHeaderRight()`); regression test calls it the way the navigator does.
- Mobile Board → Streams: a "Jump to list…" field narrows the long list view by name; Enter focuses the first match's add field, so jump → type → Enter adds an item. The last list you added to is remembered and leads the view. Pure logic in `src/screens/stream-jump.ts` with tests.

## 2026-11-13 — Due notifications, quick reschedule, mobile Tasks view

- Console: opt-in system notifications for due todos (`lib/due-notifications.ts`, `DueNotifier.tsx`, `public/notification-sw.js`). Checked on load, on visibility change and on an interval; notified ids are persisted so each todo fires once. Without a push server they only fire while the app or service worker is alive.
- Console `/tasks`: per-row reschedule menu (Tomorrow, Day after tomorrow, Next Saturday, Next Monday, date picker). "Next" weekday is strictly after today; an existing time of day is kept.
- Date math and due-bucket grouping moved to `@kaihuman/formats` (`reschedule.ts`, `task-board.ts`) and shared with mobile.
- Mobile: new Tasks view grouped by due bucket, with the same one-tap due options in the due sheet. Tasks replaces Ideas in the bottom bar (Today · Board · ＋ · Tasks · More); Ideas moved to More and `/ideas` links still resolve.
- Investigated per-route favicons: feasible for the browser tab (swap `link[rel=icon]` on route change); the installed PWA icon is fixed by the manifest. Not implemented.
- Mobile: the data-collection tile's ＋ now opens the full add form (`addHref`, all input columns) instead of the one-field quick-entry sheet, and an empty collection gets a ＋ too (it had none, so the first record could not be added).

## 2026-11-13 — Dashboard no longer hangs after a CLI todo import

- `kaihuman todo import` in a repo without `.kh/` wrote `.lifeos/`, so the console ran its `.lifeos` → `.kh` migration. `renameFolder` read the branch head through GitHub's 60 s HTTP cache; right after the CLI commit that head was stale, the ref update was a non-fast-forward, and the rejected migration left `/` on "Loading Dashboard Configuration..." for good.
- `renameFolder` reads the head uncached. `migrateAppFolder` never throws: on failure the app keeps reading `.lifeos` and retries on the next load.
- The dashboard always leaves the spinner: a failed load shows the default layout with an error and Retry; a config without `entries`/`dashboards` is normalized; a failed tree load shows its error with Retry.
- CLI: a repo with neither `.kh/` nor `.lifeos/` gets `.kh/`.
- The user's network log showed every GitHub call answered, then no file was ever fetched (not on `/`, not on `/tasks`). Every file open first awaits its IndexedDB cache record; an IndexedDB call that never answers (e.g. a transaction held by another tab) blocked them all silently. The file store's cache calls now time out after 5 s and fail open (read = miss, write skipped, logged as a warning).
- `loadTree`'s GitHub calls give up after 30 s (`fetch` has no timeout) with an error the dashboard shows with Retry. A successful load logs its entry count.
- Tasks board already lists every `*.todos.md` in any folder (regression test added); undated imported tasks are not in the default "Today" view, only in their list and Inbox.
- Root cause of the silent hang: `WebStorageAdapter` opened `life-os-db` with no `blocked`/`blocking`/`terminated` handlers and no timeout, so a stuck open (older connection in another tab, wedged backend) left every storage call waiting forever: the tree load spun, sign-in state never loaded, `/tasks` stayed empty. `blocking` now closes the connection so a newer tab can upgrade, and the open is raced against `IDB_OPEN_TIMEOUT_MS` (3 s). On timeout or error the adapter warns once and uses its in-memory store for the rest of the session. Tests in `web-adapter.test.ts`.

## 2026-11-13 — CLI: import tests no longer share a temp file

- The TickTick import tests ran in parallel and shared `kh-import-<pid>.csv`, so one could delete it while another read it (CI failure). Each call now writes its own file.

## 2026-11-13 — Browser extension: StartPage test no longer crashes after teardown

- CI failed at random with `ReferenceError: cancelAnimationFrame is not defined` from preact's `afterNextFrame` 35 ms timer firing after jsdom teardown. `StartPage.test.tsx` now waits 50 ms in `afterAll` so pending frames drain first.

## 2026-11-13 — CLI one-line install and docs

- `curl -fsSL https://kaihuman.com/install.sh | sh` (`apps/landing-page-nextgen/public/install.sh`): picks the release tarball for macOS arm64/x86_64 or Linux x86_64/arm64, verifies `SHA256SUMS`, installs to `~/.local/bin`. `scripts/test-install.sh` tests it against a fake release (part of `pnpm -r test` for the CLI).
- Release workflow now also builds Linux arm64 and macOS x86_64 (cross-compiled) and attaches `SHA256SUMS`; `package.sh` takes `TARGET`. Needs a new `cli-v…` tag to take effect.
- Website: new docs page `/docs/cli-quickstart/` (install, login, todo examples, agent skills, TickTick), linked from the nav pill and footer.
## 2026-11-13 — CI: console version bump moves into the pull request

- `[PROD] Deploy Life OS` failed at "Commit Generated File": `github-actions[bot]` may not push to main (403). The deploy no longer bumps or commits anything; `build:prod` only writes `src/version.ts` (version, build time, commit) for the build. The `commitGeneratedFile` step and inputs are gone from `template-deploy-to-cloudflare.yaml`.
- Instead, a pull request that changes `apps/console` or `packages/{config,core,formats,ui}` bumps the version itself (`pnpm --filter @kaihuman/app-console version:bump`) and commits `version.json` and `src/version.ts`. The new `console-version` job in `ci.yml` fails if `version.json` is not higher than on the base branch (`scripts/check-version-bump.js`, tested in `check-version-bump.test.ts`).
- `generate-version.js` writes `src/version.ts` without the stray indentation. Version is now 0.1.104.

## 2026-11-13 — CI: console deploys when its workspace packages change

- `[PROD] Deploy Life OS` ran only for `apps/console/**`. A change to `packages/ui`, `core`, `formats` or `config`, which the console bundles, never reached the live site; the stream tile order fix (in `packages/ui`) would not have deployed. Those packages, the lockfile and both deploy workflow files now trigger it too.

## 2026-11-12 — CI: only check what a pull request touches

- `ci.yml`: a new `changes` job diffs the pull request. Build, lint, type-check and test run through `turbo --affected`, so only changed packages and their dependents run (the stream-order change no longer builds the Rust CLI, docspack or the landing pages). Root config (`package.json`, lockfile, workspace, `turbo.json`, `biome.json`, `packages/config/`, `ci.yml`) still runs everything, because turbo does not see those as package inputs. The Rust system libraries and cargo cache are set up only when `apps/cli` changes. The KoSIT e-invoice job runs only when `packages/formats` changes.
- `turbo.json` has a `test` task (after `^build`), so tests can use `--affected`.
- `mobile-build.yml`: the Android and iOS Debug builds run only when a native input changes (Expo config, plugins, native modules and targets, assets, `package.json`). They no longer run for `packages/core` or `packages/formats` changes, or for app TypeScript changes. The `check` job ran the app's lint, types and tests a second time, so it is removed: `ci.yml` covers them.
- `mobile-screenshots.yml`: runs only for changes in `apps/mobile`, without docs, tests and release scripts. It no longer runs for shared package changes. Use **Run workflow** to run it by hand.

## 2026-11-12 — Console: stream tiles keep their order while the page is open

- `/stream` sorted tiles on every render, so marking todos done moved the tiles while you were working in them. `StreamsBoard` now sorts once and keeps that order until the page closes. It sorts again only when you change MOST ITEMS/NEWEST, ACTIVE/CLOSED or the search. New streams go at the end.
- The new helper `keepOrder(files, order)` lives in `@kaihuman/formats` (`todo-board.ts`). Tests are in `todo-board.test.ts` and `StreamsBoard.order.test.tsx`.
## 2026-11-12 — `kaihuman todo import ticktick`

- `kaihuman todo import ticktick <csv> [--apply] [--include-done]`: parses a TickTick backup CSV (preamble lines, multi-line fields, `Is All Day`/`Timezone` aware dates) in `todos_ticktick.rs` and plans it per target file; `--apply` reuses `add_todos` (one commit per file). Ids hash the TickTick task id, so reruns add nothing. Unsupported repeat rules get `#repeat-unmapped` and a note. Adds the `csv` and `chrono-tz` crates. kh-todos skill, CLI docs and `cmdspec.yaml` updated.

## 2026-11-12 — Formats: todos get a stable `::id::`

- `todos.ts` parses/serializes `::id:: <8 chars [0-9a-z]>`, written last on the metadata line (`TodoItem.todoId`, `newTodoId`). New todos from `addTodo`/`addTodoEntry` get one; all edits keep it; todos without an id stay id-less on round-trip. The iOS/Android widget line edits touch only `::updated::`, so they keep the id.
- `merge.ts` keys todos by id, and matches an id backfilled on one side to the same todo via its created time/text.

## 2026-11-12 — Agent todo CLI

- Agent todo CLI: `kaihuman todo lists|list|show|add|add --stdin|update|done|move|rm|assign-ids` with `--json`, stable `::id::` ids, Rust port of todos.ts/todo-repeat.ts (byte-exact round trip for unchanged todos), GitHub reads, sha-checked writes with one retry, multi-file changes in one commit; kh-todos agent skill installed by `kaihuman skills install`. Also fixed the pre-existing `cargo clippy -D warnings` failures in `app.rs`, `files.rs` and `github.rs` (collapsible ifs, unused inbox helpers).

## 2026-11-12 — CI: Cloudflare deploy commits all generated version files again

- The console deploy failed at "Commit Generated File": since ce5dcab the template passed `"$GENERATED_FILE_PATH"` quoted, so `apps/console/src/version.ts apps/console/version.json` reached `git add` as one path. The list is now split into words with `read -ra` and passed as `"${paths[@]}"`, so the value is still never evaluated as shell code.

## 2026-11-12 — Mobile: dashboard pager updates live and swipes endlessly

- The dashboard name and page dots now follow the live scroll offset (`onScroll`, throttled 16 ms) and change as soon as the next page is half visible, instead of after the swipe settles.
- Endless swipe: with 2+ dashboards the list renders `[last, ...pages, first]`; landing on a clone silently jumps (unanimated) to the identical real page. Clones mount their tiles only while a drag is in flight, so a resting page is never duplicated.
- Index maths lives in `apps/mobile/src/views/pager-loop.ts`; tests in `pager-loop.test.ts` (slot mapping, live offset to page, clone jumps). Existing pager tests pass unchanged.

## 2026-11-12 — Mobile: Search results start at the top, large "Search" title

- Typing in Search left the list scrolled down, so the first results hid behind the iOS header. `Screen` has a new `scrollToTopKey`; when it changes the scroll view resets to its resting offset (minus the header height on iOS, so the automatic inset is respected). `SearchView` passes the trimmed query.
- The Search screen sets `title: 'Search'` and `headerLargeTitle` explicitly on iOS so the large title survives the native search bar; the web preview draws it inline via `Screen title`.
- Test: `search-view.test.tsx` (scroll reset fires when the query changes, not on an identical rerender).

## 2026-11-12 — Mobile: quick menu grows out of the tab bar

- The ＋ quick menu now springs up from the tab bar's top edge (full-width sheet in the bar's surface colour, clipped at the bar so it rises out of it) instead of popping in as a floating card. The scrim fades with the sheet.
- The ＋ rides the sheet's top edge as it opens and turns 135° into the ×; closing reverses both. One shared progress value drives the sheet, the travelling ＋ and the tab bar ＋'s hand-over.
- Swipe down on the sheet follows the finger (upward over-pull resists) and closes on a fast flick or a long enough pull, otherwise springs back; the close spring keeps the finger's velocity. Built on `react-native-reanimated` + `react-native-gesture-handler` v3 (`usePanGesture`), no new deps.
- Pure motion math in `apps/mobile/src/views/quick-menu-motion.ts` (snap decision, drag resistance, rise/turn fraction, release hand-off) with unit tests; `quick-menu.test.tsx` covers the ＋ close, swipe close and snap-back.

## 2026-11-12 — Console: quick link from the dashboard todo tile to `/tasks`

- The dashboard todo tile header has a small muted "↗" icon button (`aria-label="Open Tasks board"`) next to the "N ACTIVE" count; it routes to the Tasks board. Hidden unless `onOpenBoard` is passed (wired from `MainApp`'s existing `onTasksClick`), so the widget stays standalone-safe. No new dashboard chrome; works at mobile width (12px icon in the existing header row; the collapsed mobile tile is unchanged).
- Test: `TodoWidget.views.test.tsx` (link present and fires `onOpenBoard`; absent without it).

## 2026-11-12 — Console: Tasks board (`/tasks`)

- New full-page board over every `.todos.md` list (TickTick-style). Sidebar: smart lists **Today** (incl. overdue), **Next 7 Days** (overdue through day 7) and **Inbox** with open counts; **Lists** (name, colour dot, open count); **Tags** (stable colour dot from the todo palette, count); **Completed** at the bottom. No Trash: the data model has none.
- Main pane: view title, sort toggle (due time / list), "…" menu (open list file, Kanban, Stream), an "Add task to "<list>"" row (Inbox for smart views; tag views add the tag), and compact rows: checkbox (completes; recurring todos advance), title with links, then list name, repeat icon, clock and due time in blue, red when overdue.
- Mobile: the sidebar hides behind the header menu icon. Reachable from the magic menu and as a configurable navbar item (`tasks`).
- Logic in `packages/formats/src/task-board.ts`, built on the date views from `todo-views.ts`. Tests: `task-board.test.ts` (bucketing, sorting, counts, labels), `apps/console/src/pages/TasksBoardPage.test.tsx` (render, complete, add, mobile sidebar).

## 2026-11-12 — Console: version files are no longer regenerated locally

- `pnpm dev` / `pnpm build` ran `generate-version.js`, which rewrote `src/version.ts` (new build time) and left a git diff each time.
- `generate-version.js` now only writes when `CI` or `GITHUB_ACTIONS` is set, or with `--force` / `GENERATE_VERSION=1`. GitHub Actions sets `CI`, so the deploy workflow still produces the right version. `bump-version.js` passes `--force`, so `version:bump` and `build:prod` still work locally.
- Test: `scripts/generate-version.test.ts` covers the gate.

## 2026-11-12 — Mobile: adding a todo from a dashboard tile closed the app

- Report: on iOS (TestFlight), adding a todo from the dashboard todo tile's ＋ closed the app. It did not reproduce in jsdom: every add path (`todo-add` sheet, tile detail, tile-card ＋ sheet, dashboard and detail re-render) adds with no errors, and there is no device crash log yet. So the native cause is not confirmed.
- Most likely cause: `TodoAddSheet` "Add" wrote first and closed the `formSheet` in the same tick. The write's fan-out (store signals, sync, dashboard reload, keyboard hide) then landed on a sheet that was being torn down. The route also called `setContent` after it unmounted, and a failed save became an unhandled rejection (`void onWrite`). Also, `todo-add`, the todos tile detail and the tile ＋ sheet bodies had no error boundary, so a render error in them closed the app.
- Fix: `TodoAddSheet` builds the next text, closes, then saves. A failed save gives error haptics. The `todo-add` route skips state updates after unmount and wraps the sheet in `ErrorBoundary`. The tile detail wraps `TodosDetailView`. `TileSheet` (the ＋ sheet for all 14 add kinds, plus the other tile sheets) and the todos tile's `Sheet` have a boundary inside the `Modal`, so a failing form shows an error card and the sheet still closes. The root layout exports `RouteErrorBoundary` as expo-router's `ErrorBoundary`, so no uncaught render error closes the app.
- Other 13 add forms: they share `AddEntrySheet` → `TileSheet`, so the boundary covers them. They write through `optimisticWrite`, which already handles errors.
- Tests: `views/todo-add-sheet.test.tsx` (close before write; a failed save does not reject unhandled), `tiles/add-entry.test.tsx` (a failing form stays inside the sheet), `ui/error-boundary.test.tsx` (route fallback). All three fail without the fix.

## 2026-11-12 — Mobile: dashboard header search no longer fights the dashboards dropdown

- Search was hard to tap on the dashboard. Cause: the search icon was a bare 22pt `Pressable` leaning on `hitSlop` (11pt each side), and the dashboards dropdown below it was full-width with its own `hitSlop={8}`; the two slop areas overlapped, so taps near the icon often hit the dropdown.
- Fix (`views/dashboard-pager.tsx`): search is a real `hitTarget` (44pt) box with no `hitSlop`, so the header row is 44pt tall; the dropdown is shrink-wrapped (`alignSelf: 'flex-start'`, `maxWidth: '100%'`, no `hitSlop`), so it only covers its title and chevron, and a long dashboard name still truncates.
- Test: `dashboard-pager.test.tsx` checks the search box is ≥44pt and the title is shrink-wrapped.

## 2026-11-12 — Console: todo date views and due quick picks

- Every todo list (dashboard todo tiles, incl. the default `inbox.todos.md`, and the focused todo view) has view tabs **Today / Tomorrow / Next 7 days / All** with open-item counts. Today shows an **Overdue** section first (earlier dates and passed times today, red count on the tab), then items due today; Next 7 days groups by day (today + 6); All is the previous list. Dated views show open items only and keep the tag filter.
- The chosen view is remembered per list (`localStorage` key `kh.todo-view.<tile id>`, falls back to All when storage is unavailable).
- Setting a due date: click a row's due badge, or the "DUE" chip (always in focus mode, on hover in tiles), for Today / Tomorrow / Next week (next Monday) / date picker / clear; a time already set is kept. The todo Add form and the `/quick-todo` inbox page got the same quick picks.
- File format unchanged (`::due::`). Code: `packages/formats/src/todo-views.ts` (`todoViewSections`, `todoViewCounts`, `dueQuickPick`, `addDays`), `addTodoEntry` takes an optional `due`; UI `DuePicker` / `DueQuickPicks` (`packages/ui/.../Widgets/DuePicker.tsx`), `TodoWidget` `storageKey` prop.
- Tests: `todo-views.test.ts`, `TodoWidget.views.test.tsx`, `QuickTodoPage.test.tsx` (inbox due).

## 2026-11-11 — Mobile: login survives a background launch on a locked phone

- iOS still asked for a new sign-in now and then, the PWA never. Cause: background sync (expo-background-task) launches the app while the phone is locked; Keychain items that are not readable then (legacy `WHEN_UNLOCKED` items, or any item before the first unlock after a reboot) failed to read, core started with no token and no refresh token, `startTokenSync` marked the session hydrated, and the user who opened the app later found the login screen. The secure driver also cached a `null` for the core's "clean-up" delete, so nothing read the Keychain again. The PWA's localStorage/IndexedDB has no lock state, so it never sees an empty session.
- Fix: `createSecureKeyValueDriver` tracks unreadable keys per key (one readable item no longer unlocks deletes of another) and never caches a delete of an unread key; `startTokenSync` decides nothing after a failed read in the background (`foreground` dep) and `retry()`s when the app comes to the foreground; new core `AuthStore.restore()` re-reads the token, refresh token and expiry (not after a sign-out). `bootstrap.ts` wires both to `AppState` `active`.
- Checked, unchanged: refresh runs before syncs, on foreground and in 401 recovery; concurrent refreshes share one request; network failures never sign out; expiry parsing. The auth-worker is unchanged (no deploy needed).
- Tests: `runtime/cold-start.test.ts` (locked background launch, then unlock), `sync/persistent-storage.test.ts`, core `auth.store.test.ts`.

## 2026-11-11 — Mobile: RSS "Read later" swipe

- RSS items had no way to save for later. Swiping an item left-to-right (leading edge, right-swipe stays "Mark read") now reveals "Read later", which adds the item to `<app folder>/.readitlater.json` exactly like the console (`name` = title, status `new`, deduped by url; the feed title goes in `tags`, as the format has no source field). A missing file is created.
- Optimistic: haptic + inline note ("Saved to Read later") show at once, the save runs in the background; a duplicate switches the note to "Already in Read later", a failure to an error haptic and "Could not save".
- Code: `addReadLaterItem` (pure, `read-later-tile.ts`), `saveToReadLater` (`screens/save-read-later.ts`), `Ctx.readLater`, `Tile` prop `onSaveReadLater` wired in the tile detail screen. `RowAction` gained `icon`/`side`. Tests for all three layers.

## 2026-11-11 — Mobile: fix crash on create, new file from the file browser

- Crash: opening a quick capture (todo, note, log, knowledge) killed the iOS app. Cause: `useCreateTarget` returned a new `target` object every render, and `QuickCaptureView`'s header-state effect listed `place.target` as a dependency. The effect calls `onHeaderState`, which the capture screen stores with `useState`, so each run re-rendered the screen and ran the effect again: an endless update loop. Fix: `target` is memoized on folder and name, and the effect depends on `place.target.folder` / `place.target.name`.
- Error boundaries: `QuickCaptureScreen` wraps the capture in `ErrorBoundary` ("Couldn't show this capture"), and the add-tile "Or create one" form and the new-file sheet have their own, so a failing create form shows an error card instead of closing the app.
- File browser: **New file** opens `NewFileSheet` (kind list: note plus every `NEW_TILE_FILES` kind), then the shared `CreateTargetRow` with the open folder pre-selected (`useCreateTarget` takes a `startFolder`). Creates via `FileEditorController.createFile`, refreshes and opens the file. Pure rules in `src/screens/new-file.ts` (`NEW_FILE_KINDS`, `newFile`); `FileEditorController.paths()` lists the tree.
- Tests: `views/capture.test.tsx` (header state settles; fails without the fix), `views/quick-capture-screen.test.tsx` (boundary), `views/files-more.test.tsx` (new file in open folder, taken name), `screens/new-file.test.ts`.

## 2026-11-11 — Mobile: business (clients, time, timer, payments)

- The app had no business part. New **More → Business** (`/business`): running timer card (stop → prefilled log-time sheet, discard), start timer by client, hours today/week/month, Needs attention (overdue invoices, retainers due, contract dates, unbilled time), open invoices, clients by stage with open amount and unbilled hours.
- Client page (`/business/client/[slug]`): add todo / log line, start timer (with project), log time, invoices (open ones → record payment), recent time, links to the client's notes/todos/log files.
- Sheets: log time (`/business/time`, `1.5`/`1:30`/`90m`, per-field errors) and record payment (`/business/payment`, empty amount = open amount).
- Data layer `src/business/` (`load`, `summary`, `forms`, `write`, `use-business`) reuses `@kaihuman/formats/business` (`loadBusinessRepo`, `logTime`, `startTimer`, `cancelTimer`, `addClientTodo`/`Log`, `recordPayment`, `deriveInvoiceStatus`, `retainersDue`, `contractReminders`). Reads come from the local cache and writes go file by file through the offline outbox (additions before the timer delete), not as one atomic commit like the console.
- Skipped (console only): enable set-up, draft editor / issue / credit notes, offer decisions, expenses and receipt upload, contracts form, pipeline stage change, share links, e-invoices, VAT / CSV / year export, client and project creation.
- Tests: `src/business/business.test.ts` (forms, load, summary, writes against the demo seed), `src/views/business-views.test.tsx`, More row in `navigation-views.test.tsx`.

## 2026-11-11 — Mobile: iOS 17 minimum for German Siri phrases

- iOS CI failed: `AppShortcuts.xcstrings is only supported for iOS 17.0 and above` (app target was 16.4). `plugins/with-kaihuman-widgets.ts` now raises every build configuration to `APP_DEPLOYMENT_TARGET` 17.0 (`raiseDeploymentTarget`) and sets `ios.deploymentTarget` in Podfile properties. Widgets already needed 17.0.
- Test: `src/targets.test.ts` checks no deployment target stays below 17 in the real-project fixture.

## 2026-11-11 — Mobile: one ＋ add sheet for every tile, calm RSS tile

- Tile detail views had their add form at the bottom, so adding meant scrolling past every entry. Now one pattern: a ＋ in the detail header (top right) opens a keyboard-safe bottom sheet (`TileSheet`) with that kind's add form. The bottom inline forms are gone.
- Registry `src/views/tiles/add-entry.tsx` (`ADD_ENTRIES`, `addEntryFor`, `AddEntrySheet`): todos, events, action log, world clocks, read later, bookmarks, budget, stocks, consumption (reading/meter switch; meter only when the file has none), data collection (only with input columns), prompts, commands, RSS, travel. Habit and timer act with one tap; board overview and palette settings have no entries. Each body exports its form as `XAddForm({ ctx, onDone })`; shared `FormButtons` and `FieldAddForm` in `parts.tsx`.
- `Tile` takes `adding`/`onAddingChange`: the detail screen owns the header ＋; without them (file viewer) the card header shows its own ＋. `?add=1` from a dashboard tile opens the sheet at once (replaces `Ctx.startAdding`). Todos detail keeps its full-height add screen and drops its bottom "New todo" button.
- Not changed: kanban (parallel work), idea detail log and knowledge notes (not tiles; their add fields are at the top), full action log view (add field already at the top).
- Sheets sat too high over the keyboard: React context reaches into a `Modal`, so `KeyboardLift` added the header height there too. `KeyboardLift inModal` (helper `liftOffset`) for `TileSheet`, the todos sheet, the CSV table sheet and the dashboard editor sheet.
- RSS dashboard tile: only the unread count, no item title. Rows: feeds, unread new today, newest item age, top feed by unread. No animation.
- Tests: `tiles/add-entry.test.tsx`, `glance/lists.test.ts`, body and tile tests updated to the sheet.

## 2026-11-11 — Mobile: board declutter

- Card: due badge (and repeat icon) now sit under the title via new `ListRow` `meta` slot, not right-aligned.
- Filters (search, Sort & filter, Last 2 weeks, tags) hidden by default; header filter icon toggles them and shows an active-count badge (search counts too). Filters keep applying while hidden.
- Board/Streams segmented control replaced by an icon toggle beside the filter icon.
- Tests: `kanban-filters.test.tsx` (chrome), `board-analytics.test.tsx`.

## 2026-11-11 — Mobile: choose the folder and name of new files

- Quick capture (todo, note, log, knowledge) and the dashboard add-tile picker now let the user place the new file. Pure rules in `src/files/create-target.ts` (`resolveTarget`, `repoFolders`, `slugifyName`, per-kind `CAPTURE_SPECS` / `tileSpec`, remembered folder per kind under `kh_mobile_create_folders`); shared UI `src/views/create-target-row.tsx` (`useCreateTarget`, `CreateTargetRow`).
- Fast path unchanged: an untouched capture sheet writes its built-in file (`inbox.todos.md`, `dump.md`, `inbox.actionlog.md`, `raw/<date>-<title>.md`). The row "Saves to …" opens a folder field with matching existing folders (a typed path creates a new subfolder) and a file name. Collisions: todo/note/log append to the existing file, knowledge takes the next free `-2` name, tile files are refused.
- `QuickCaptureController.quickTodo/quickNote/quickLog/quickKnowledge` take an optional target path; `RepoFiles.paths()` lists the tree. `newTileFile` takes a folder and uses the shared rules; its name is prefilled with today's date.
- Ideas keep their fixed `ideas/` path (the idea tools find them there); the smart inbox routes by content. No create flow exists on mobile for wiki pages or dashboards (dashboards are config entries, not files).
- Tests: `src/files/create-target.test.ts`, `src/views/capture.test.tsx`, `src/views/dashboard-editor.test.tsx`, `src/screens/todos-and-capture.test.ts`.

## 2026-11-11 — Mobile: German Siri phrases

- No Siri phrase worked on a German-Siri iPhone (TestFlight). Cause: App Shortcut phrases were English only; Siri matches only phrases in the Siri language. The Swift sources were already compiled into the app target (checked; the test against a real pbxproj covers it).
- New String Catalogs in `targets/ios-app-intents`: `AppShortcuts.xcstrings` (every phrase, `en` + `de`) and `Localizable.xcstrings` (short titles, intent titles, dialogs).
- `plugins/with-kaihuman-widgets.ts`: adds the catalogs to the app's Resources phase (`text.json.xcstrings`), adds `en`/`de` to `knownRegions`, and sets `CFBundleLocalizations` (`withIosLocalizations`, `APP_LOCALIZATIONS`).
- `doc/apple-intelligence.md`: German phrases, localization rules, Siri troubleshooting.
- Tests: `src/targets.test.ts`, `src/ios-widget.test.ts`.

## 2026-11-11 — Mobile: file saves, optimistic edits, lasting login, cached screens, search

- File edits lost: `FileEditorController.open()` replaced text typed while a sync-triggered re-open was reading; `save()` marked text typed during the write as clean; `githubContentFiles.write()` silently did nothing when a sync had dropped the open copy (core `updateFileContent` only logs). The editor now keeps in-flight edits, re-opens before writing, and errors instead of showing "Saved".
- Slow state changes (RSS mark read, habits, todos): screens awaited the save before showing the change. New `src/sync/optimistic.ts`; the dashboard, tile detail, board (`KanbanBoardController.commit`), todo detail and ideas apply at once, save in the background and roll back on a failed save.
- Login lost after ~a day: expiring GitHub tokens were never refreshed (auth-worker dropped `refresh_token`; a 401 signed out). auth-worker forwards the refresh token and has `POST /refresh`; core `AuthStore` keeps `refreshToken`/`tokenExpiresAt` in the Keychain; mobile `src/sync/token-refresh.ts` renews before syncs and in 401 recovery instead of signing out.
- Boards always loading: every mount waited for the network (`refresh()` awaited a sync; `read()` refetched a stale copy before returning). Reads are now stale-while-revalidate (`src/sync/cache-read.ts`, core `restoreCached`): memory or on-device copy at once, refetch behind it, re-render on change. `refresh()` no longer waits when a tree is cached. The board paints cached cards synchronously (`loadCached`) and keeps them on a failed revalidation.
- Search opened nothing: `/search` resolved to a hidden tab (`app/(tabs)/search`, `href: null`), which expo-router does not render and redirects to the first tab. Removed the hidden tab, so `/search` is the root-stack screen. Regression test `src/navigation/route-resolution.test.ts` uses expo-router's own route resolution. Note: `/capture` is also a hidden tab and likely has the same problem.
- Tests: `content-ports`, `content-screens`, `todos-and-capture`, `todo-detail`, `optimistic`, `token-refresh`, `auth-recovery`, `cold-start`, core `auth.store`, auth-worker `index`.

## 2026-11-11 — Mobile: collection sum on tiles, consumption add form, keyboard, open file

- Data collection tile showed the first number column of the newest row even when the file has a sum column. Cause: `dataCollectionView` only built series from `number` columns, so `auto:number:sum` / `auto:number:avg` were dropped. Those columns are now series marked `aggregate`; the square tile shows the aggregate (label `sum · N rows`) and its quick entry still types into the first number column. The detail view lists the aggregate too. Blank cells no longer count as 0. No iOS/Android widget shows data collections, so no native change.
- Consumption tile ＋ now opens the detail view on the full "Add reading" form (date + every meter; "Add meter" when the file has none) instead of a +1 or a one-meter field. Also listed in the ＋ menu Track entries. `/dashboard/tile?…&add=1` (already built for events and trips) is now read and passed as `Ctx.startAdding`.
- Fields under the keyboard: Expo 58 is always edge-to-edge on Android, so the window does not resize and the disabled `KeyboardAvoidingView` left forms under the keyboard; on iOS the header height was not offset and the scroll view never scrolled to the focused field. New shared `src/ui/keyboard.tsx` (`KeyboardLift`, `keyboardScrollProps`): padding on both platforms with the header offset, and on iOS scroll screens `automaticallyAdjustKeyboardInsets` (scrolls the focused field into view). Used by `Screen`, `TileSheet`, the todos sheet, the dashboard editor sheet, the CSV table sheet and the kanban stream sheet.
- Tile detail: an "Open file" button in the header for every tile (todos too), and the file name under the tile heading links to the editor.
- Tests: `trackers.test.ts`, `collection-tile.test.ts`, `consumption-body.test.tsx`, `quick-menu.test.ts`, `dashboard-tiles.test.tsx`, `ui/keyboard.test.tsx`.

## 2026-11-11 — Mobile: passive sync icon, Edit in the dashboards menu, PWA app icon

- Sync status is passive: the "Updated …/Syncing…/Offline" caption is gone. `SyncIndicator` (`src/sync/sync-indicator.tsx`) puts a small refresh icon in the dashboard top bar that turns only while a sync runs. `SyncStatusBanner` now shows only the storage warning, conflicts and errors.
- Dashboards: Edit moved into the dashboards menu (tap the title); the top right shows only Search (Done appears while editing). The title opens the menu even with a single dashboard so Edit stays reachable.
- App icon is now the console PWA mark (`apps/console/public/logo.svg`): `assets/icon.svg` regenerated to a 1024 px PNG without alpha; the Android adaptive foreground uses the same mark in the safe zone on an Ink (`#0C0D0C`) background. No splash asset is configured, so nothing else changes.

## 2026-11-11 — Mobile: better file editor

- Toolbar above the keyboard: undo/redo for every file; heading (cycles # → ## → ### → plain), bold, italic, bulleted list, checkbox and link for markdown. Hide-keyboard button while it is up. Pure text edits in `src/editor/markdown-edit.ts`, undo stack in `src/editor/edit-history.ts` (quick typing folds into one step).
- Enter on a list line continues the list (`- `, `- [ ] `, `1.` → `2.`); Enter on an empty item ends it.
- Autosave 1.5 s after the last keystroke, plus explicit Save; status reads Unsaved changes → Saving… → Saved. Pending edits are saved when the screen closes. Keystrokes typed during a save are kept (the controller's `save()` restores the content it started with; the view re-applies the newer text).
- Notes (`.md`, `.txt`) use the body font with 1.5 line height, sentence capitalisation and autocorrect; data files keep monospace.
- Keyboard-safe footer: `Screen` drops the home-indicator inset while the keyboard is up (`useKeyboardVisible`), so the toolbar sits right on the keyboard.
- Markdown header toggle reads Edit / Preview.
- No change to the sync/save layer. Tests: `src/editor/markdown-edit.test.ts`, `src/views/files-more.test.tsx`.

## 2026-11-10 — Mobile: RSS full swipe marks read, quick due dates, calmer motion

- RSS full swipe (right to left) slid the row but never marked it read. Cause: gesture-handler 3's `ReanimatedSwipeable` reports `onSwipeableWillOpen` as `'left'` when the trailing buttons open; `SwipeReveal` checked `'right'`. Fix in `shouldRunFullSwipe` (`src/ui/swipe-logic.ts`); the test mock now reports the real direction, so the RSS swipe test is a regression test.
- Todos: quick due presets Today, Tomorrow, Next Saturday, Next Monday (next such day strictly after today) in the add sheet, the board Due sheet and the due editor (todo detail, quick capture). `DUE_PRESETS` / `dueFromPreset` in `src/screens/todo-due.ts`, with tests.
- Motion: removed the dashboard tile entrance stagger, hero roll-in, tile press scale, quick-action pop and checkbox pop; the ＋ button no longer spins (shows × while open); the ＋ menu opens and closes without scrim fade, sheet spring or item stagger; the Android FAB has no press scale. Row exit/layout fades and the full-swipe slide-out stay.

## 2026-11-10 — Mobile: widget capture lost, widget add sheet, stale widget values

- Widget "+" (`kaihuman://quick-inbox`) now opens the same "New todo" sheet as the in-app add (`/quick-todo`) instead of the one-field inbox sheet.
- Lost widget todos: the widget cold-launches the app into the capture sheet before the repo tree loads. The inbox read returned null, the save created a new inbox with only that line, and the first `loadTree` (repo "switch" from null) cleared open files. Captures now wait for the tree (`src/sync/repo-ready.ts`, 20 s, then an error and the text stays).
- Lost widget queue: bootstrap replayed `pending-widget-mutations.json` before the repo loaded, emptied the file and dropped every item it could not apply. `WidgetBridge.reconcile` now waits until every todo file is open, and puts failed replays back in the queue.
- Stale or missing widget values: a headless/background run opened only todo files, so habit, timer and idea widgets lost their data. `load()` now opens those files first. No snapshot is written before the repo tree is loaded.
- Tests: `mobile-adapters.test.ts`, `todos-and-capture.test.ts`, `route-files.test.ts`.

## 2026-11-10 — Mobile iOS: fix EAS build error in the scan intent

- `VisualIntelligenceIntents.swift`: the EAS Xcode SDK types `SemanticContentDescriptor.pixelBuffer` as `CVReadOnlyPixelBuffer`, while CI's iOS 26.5 SDK still uses `CVPixelBuffer`. An overload for each type, so the file compiles with both.

## 2026-11-10 — Mobile iOS: fix widget bundle compile error

- `KaihumanWidgets.swift`: `WidgetBundleBuilder` has no if/else, and `#unavailable` crashed the Swift compiler. The focus Live Activity now registers once, in the iOS 18 block, so iOS 17 has no Live Activity. Found by the first macOS CI builds.

## 2026-11-10 — Mobile: Apple Intelligence smart capture, scan to entry, weekly review

- New Expo module `modules/kaihuman-intelligence` (iOS only): a small generic API (`availability`, `generateText`, `generateJson` with a JSON Schema subset mapped to `DynamicGenerationSchema`, `recognizeDocument` with Vision `RecognizeDocumentsRequest` and the document camera). Prompts, schemas, validation and fallbacks are pure TS in `src/intelligence/` with vitest tests.
- Smart capture (proposal 1.1): the Add to inbox sheet asks the on-device model for a typed capture (todo with due and tags, log, budget line, habit check-in) and saves it to the module's file; without a model, or on a bad result, it saves the plain inbox todo as before. Budget and habit captures without a matching file become log entries.
- Siri "Add to inbox" parses with Foundation Models in `CaptureTodoIntent` (`targets/ios-widget/SmartCaptureModel.swift`): a plain todo still saves at once (tags appended); other kinds go to the App Group file `smart-captures.json`, which the app files once the repo tree loads.
- Scan to entry (1.3): new Scan screen (`/scan`, More tab) turns a document camera scan into a budget line, trip, todo or meter reading. Visual Intelligence `IntentValueQuery` (`targets/ios-app-intents/VisualIntelligenceIntents.swift`) offers the four kinds in the camera and screenshot search; picking one opens `kaihuman://scan?kind=&text=`.
- Weekly review (2.1): new screen (`/weekly-review`, More tab) builds done todos, habit streaks, time tracked, spend and open loops in TS, has the model write prose (PCC when available, else on-device) above the facts, and writes `logs/weekly-review-<date>.md` (never overwrites) and opens it. Without a model it writes a fixed template. The PCC model API is not wired yet (iOS 27 SDK API unverified), so `server` reports unavailable.
- Needs a Mac build and device test: no Swift compiler on CI; Swift is covered by source-text tests (`src/intelligence/native-sources.test.ts`).

## 2026-11-10 — Mobile: Siri App Schemas, app skills and open-ended queries (proposal 1.2)

- Spotlight/Siri file (`spotlight-items.json`) now has log entries (kind `log`, link `kaihuman://files/<log>#<n>`) and a `date` (`YYYY-MM-DD`: log day, todo due day). `SearchDoc` gained `date`.
- `FindItemsIntent`: find todos, notes, log entries by words, kind and day range, answered without opening the app. Not an App Shortcut (still 9 of 10).
- App-target launch hook `KaihumanAppLaunchHook` (`targets/ios-app-intents/AppLaunchHook.swift`): `updateAppShortcutParameters()` and `CSSearchableIndex.indexAppEntities` (iOS 18). The pod's app delegate and `indexSpotlight` call it by Objective-C name.
- `AssistantSchemas.swift`: `.journal` entry/createEntry/search for notes and log (iOS 18), `.reminders` entity/createReminder for todos (iOS 27, API names unverified). Behind Swift flags set by the new opt-in plugin `plugins/with-kaihuman-app-schemas.ts`; not registered in `app.json` until a Mac build passes.
- `kaihuman://quick-log?text=` / `quick-note?text=` prefill the capture sheet (journal createEntry uses it).
- Siri AI app skills: `targets/ios-app-intents/skills/{todos,notes,log}/SKILL.md` (format and bundling unverified; not copied into the app yet).
- View Annotations: not done (RN views are not SwiftUI). See `doc/apple-intelligence.md`.
- Tests: `src/app-schemas.test.ts` (Swift/SKILL.md source text, plugin), spotlight and deep-link cases.

## 2026-11-10 — Mobile iOS: Focus session on every surface, Focus filters, extra-large Today, digest intent

Proposals 2.3 and 2.5 of `doc/apple-proposals.md`. No Swift compiler in this environment: the Swift is checked by source-text tests (`apple-surfaces.test.ts`) and **must be built and tried on a device** before release.

- Focus Live Activity: iOS 18 registers the `.small` activity family (`FocusLiveActivityFamilies`) for the Watch Smart Stack, macOS 26 menu bar and CarPlay Dashboard (`FocusSmallView`: title and countdown, no buttons). iOS 17 keeps the old configuration; the bundle picks one. The island is one shared `FocusActivityUI.island`; compact and minimal stay an icon plus a short countdown, which is what the iOS 27 landscape island shows (no landscape-specific API was confirmed, so none is used).
- `StopFocusIntent` (LiveActivityIntent) and `StopFocusControl`: a stop-only control for the Action button, Control Center and the Lock Screen. A Watch control target is **not** added: this repo wires targets with its own config plugin, not `@bacons/apple-targets`, so a watch extension is next-step work. Until then watchOS 26 runs iPhone controls on the phone.
- Focus filters: `KaihumanFocusFilter: SetFocusFilterIntent` (tags, list, board) writes `focus-filter.json` and patches `filter` into the widget snapshot. Every widget and intent honours it through `nextUp`; the Today dashboard tiles in the app filter through `focusFilter`. `@kaihuman/core` gets `WidgetFilter`, `applyWidgetFilter`, `matchesWidgetFilter`, `parseWidgetFilter` (area = the todo file name). Counts widgets (`counts.*`) are not filtered yet.
- `TodayDashboardWidget`: extra-large (`systemExtraLarge`) Today list with counts, habits and the next milestone, titled with the active filter; registered behind `#available(iOS 27.0, *)`.
- `SaveDigestIntent` (not an App Shortcut, so the 10-shortcut cap is untouched): takes the previous Shortcut action's text ("Use Model" output), queues a `digest` mutation; the app writes `logs/digest-<date>.md` (a second digest the same day appends).
- Tests: `widget-filter.test.ts` (core), focus filter and digest cases in `mobile-adapters.test.ts`, `lists.test.ts`, `apple-surfaces.test.ts`.

## 2026-11-10 — Mobile: merge redesign with dashboard edit mode and search

- Tab bar is the redesign's Today · Board · ＋ · Ideas · More; the Search tab is dropped (its route stays, hidden) and search opens from the header search button on every tab root, including a search button in the Today pager header. `web-tab-bar.tsx` removed (unused).
- Square tile grid keeps edit mode: the Edit header button and long-press on a square tile (`SquareTile` `onLongPress`) enter it.
- iOS: Habits widget has small/medium plus circular/inline lock-screen families; `DueTodayWidget` and `TimerWidget` both registered in `KaihumanV2Widgets`.

## 2026-11-10 — Research: Apple platform proposals

- New `doc/apple-proposals.md`: the top 3 Apple Intelligence features (offline smart capture with Foundation Models, Siri AI app skills and App Schemas, scan to entry with Visual Intelligence and Vision) and 5 proposals that use the newest Apple features (weekly review on PCC, kb-mcp as a Siri/MCP tool, Focus session on every surface, HealthKit and Journaling Suggestions, Focus filters with the extra-large widget and Shortcuts "Use Model"). Each item gives the API, Expo feasibility, effort, iOS version and risk, with sources checked on 2026-11-10. Research only, no code changes.

## 2026-11-10 — Mobile: sync reliability (widget after background, stale foreground, skipped pulls)

- Audit of when the app could show older data than GitHub. HTTP layer is fine: head and contents reads bypass the 60 s HTTP cache (React Native's fetch honours `no-store`), trees and blobs are read by sha, cached copies are served only when the tree lists the same sha, and every save is sha-checked (409/422 → 3-way merge or conflict banner, never an overwrite).
- Widget (bug): the snapshot was built only from files a screen had opened. A background run after a cold launch has none open, so it wrote an empty widget. `WidgetBridge.load()` now opens every todo file the tree lists (cache-first) before the snapshot, and no snapshot is written while the tree is unknown or a listed todo file is not open.
- Skipped pull (bug): `syncNow` skips while a save is in flight, and the run still counted as fresh, so web edits waited for the next poll. The engine pulls again after the outbox; a run that pulled nothing leaves `lastSyncedAt` unchanged.
- Foreground: when data is older than 2 min, a run still in flight (possibly a request iOS froze during suspension) no longer satisfies the foreground; a fresh run is queued behind it. Leaving the foreground pushes a debounced edit at once instead of after suspension.
- Background: verified registration, the `expo-background-task` plugin (Info.plist modes and identifier) and that the task pulls and refreshes the widget. iOS limits documented in `apps/mobile/src/sync/README.md`.
- Regression tests: `scheduler`, `engine`, `background` (new), `mobile-adapters` (widget completeness).

## 2026-11-10 — Mobile: search reachable everywhere, searches all synced content

- Search (index, ranking, highlighted snippets, recents) already existed but was hard to find and only matched files opened before. Now: a Search tab (iOS native search role, web tab bar) plus the header button on every tab root (was Today and Ideas only). The screen moved to `screens/search-screen.tsx`, shared by `/search` and the tab.
- Content warm-up (`search/warm.ts`, `warmSearchContent`): while search is open, uncached text files (`.md`, `.bookmarks.json`, `.txt`; max 300, 4 at a time) are fetched and indexed; stops on the first failure (offline) and the cached copies keep working. `pickWarmPaths` is pure and tested, so Spotlight/App Intents can reuse the index code.
- Tests: `warm.test.ts`, `route-files.test.ts`.

## 2026-11-10 — Mobile iOS: quick actions, Lock Screen widgets and controls, Siri and Spotlight

- Home-screen quick actions (long-press the icon): New todo, Quick note, Log entry, Search, Today. Static `UIApplicationShortcutItems` from the config plugin. `KaihumanAppDelegate` (an Expo app delegate subscriber in `kaihuman-shared`) turns a tapped item into its deep link: it writes `pending-url` on a cold launch and opens the link when the app is running. New routes `kaihuman://today` (dashboard) and `kaihuman://capture`. Android gets a Today static shortcut.
- Lock Screen: new Due today widget (circular, rectangular, inline; overdue counts). The Habits widget adds circular and inline best-streak views.
- iOS 18 controls: Capture (opens the capture tab) and a Focus timer toggle (`ToggleFocusTimerIntent`, run in the app process). The toggle starts a 25-minute Live Activity on the next todo or ends it. Running state is shared through the App Group key `focus-activity-id`, which the native module and the intents keep in step.
- Siri: App Shortcuts for add note, log, search (Siri asks for the text) and what's due today, plus `KaihumanItemEntity` (todos and notes, `IndexedEntity` on iOS 18) with `OpenItemIntent`. That is 9 shortcuts in total.
- Spotlight: `src/spotlight` publishes todos and notes from the search index (`src/search/shared-index.ts`, split out of `store.ts` so bootstrap avoids React imports) to `spotlight-items.json` and Core Spotlight. Debounced, deduped, max 500.
- `doc/apple-intelligence.md`: feasibility, limits with Expo, plan (assistant schemas, Foundation Models, iOS 27).
- Tests: quick-action plist transform and routing, subscriber and Spotlight source checks, controls, focus key drift, new widget families and previews, Siri intents and entity keys, Spotlight adapter and sync, today/capture routes, Android Today shortcut.

## 2026-11-10 — Mobile: edit dashboards

- Edit mode on the Today pager (Edit button in the header, or long-press a tile): the current dashboard's tiles become a list with drag handle (reorder), remove, and tile settings (move to another dashboard, hide on mobile). Add tile picks a kind, then an existing file of that kind or a new one (starters copied from the web new-file wizard). A Dashboards sheet adds, renames, reorders and deletes dashboards (delete asks twice; the last one cannot go). Horizontal paging is off while editing.
- Round-trip safe: `applyDashboardEdits` in core edits the raw config JSON, so `theme`, `navbar`, `files`, unknown keys and unknown per-entry fields survive; reorder only moves the tiles the phone shows, hidden (`skipOnMobile`, missing-file) entries keep their slots; invalid JSON is refused, never overwritten. Output is the console's `JSON.stringify(…, null, 2)`.
- Saves re-read the latest config and go through `githubContentFiles.write`/`create` (sync engine outbox). Editing the fallback "Today" page first places its tiles on the config's first dashboard.
- Pure helpers for the coming square grid: `dropIndex` (list or N-column grid), `moveItem`, `newTileFile`, `retargetFallback`.
- Tests: core `dashboard-edit.test.ts`; mobile `screens/dashboard-edit.test.ts`, `views/dashboard-editor.test.tsx`.

## 2026-11-10 — Mobile: action log full view

- Opening an `.actionlog.md` file now shows `ActionLogFull` instead of the dashboard tile body (the tile is untouched). The entry field is pinned at the top (return submits, optional `autoFocus`, keyboard-avoiding screen); below it search and tag filter chips, then the log newest first in a `SectionList` with sticky day headers (Today, Yesterday, dated), the time per entry and `#tags` as badges.
- Swipe a row (full swipe deletes) or tap it to edit: the text goes into the top field, time is kept, tags are re-read from the text. Rows animate in and out (`MotionItem`). Catch-up with the web log: edit and delete were missing on mobile.
- New `editAction`, `deleteAction`, `groupByDay`, `entryTime`, `stripTags` with tests.

## 2026-11-10 — Mobile redesign implemented (square tiles, ＋ tab, todos detail, iOS widgets)

- Dashboard: every tile is a square in a 2-column grid (`tileSide`, 13 pt gutters) built from a pure per-kind `Glance` (`views/tiles/glance/`: hero, label, one ≤40 pt visual, optional quick action). Square shell in `views/tiles/square/` with press scale + light haptic, quick-action pop + success haptic, hero roll on change, iOS zoom into the deep dive (`Link.AppleZoom`). Page dots stretch; tiles stagger 30 ms on page change. Shortcut row and `TILE_SIZE` layout removed from the pager; palette settings leave the grid.
- Quick actions: tap (habit ✓, timer start/stop, consumption +1) write directly; one-field (budget, log, meter, data, read later, bookmarks) open `/quick-entry`; todos open `/dashboard/todo-add`; events and travel open the detail. Budget files have no monthly limit, so the budget tile shows spending this month.
- Todos: counts-only tile; detail screen with Today · Doing · Open · Done (`screens/todo-segments.ts`), 600 ms undo on check, swipe delete, long-press start; add sheet with Today/Tomorrow/Priority/Repeat/#tag chips, return adds and keeps the sheet open (`TextField` `keepFocusOnSubmit`).
- Tab bar Today · Board · ＋ · Ideas · More on every platform (`navigation/app-tab-bar.tsx`; native tabs cannot raise a centre button or long-press). ＋ opens the Capture + Track menu (scrim 180 ms, spring sheet, 20 ms item stagger, ＋ rotates to ×); long-press repeats the last action. `/capture` still resolves. More → Settings holds Command palette and Notifications.
- iOS widgets: Today lists due today + overdue + in progress; Habit small with a 7-day row and ✓; new Habits medium and Timer small (`Text(timerInterval:)`, stop intent queued as `timer-stop`). Snapshot (still v2) adds `todayItems`, `todayCounts`, `habits[].days`, `timer`. Swift not compiled here.
- Real-app renders: `apps/mobile/docs/redesign/impl-*.png` (`SCALE=2 node scripts/screens.cjs`).
- Tests: glance per kind, square tile, pager grid, todo segments/detail/add, quick menu model + view, tab bar, quick entry, settings, widget-sync today/habits/timer, `timer-stop` replay, widget Swift assertions.

## 2026-11-10 — Mobile: dashboard swipe, "Bad credentials" banner, automatic sync, widget due today

- Dashboard swipe (root cause): `githubFileStore.openFile` returned at once when the same file was already loading, so a second reader found nothing in `openFiles`. Two dashboard loads overlap after every sync that bumps the revision (cold start in particular), the config read failed, `loadDashboards` treated it as "no config" and collapsed every dashboard into one "Today" page, so there was nothing to swipe to. The repository was never forgotten. Fixes: a concurrent `openFile` waits for the load in flight; an unreadable config now fails the load (the screen keeps its pages) instead of falling back; `takeLatest` drops a load that finishes after a newer one.
- "Bad credentials": a 401 stayed as a banner until logout + login, even when only one request was rejected or a newer stored copy of the token was valid. On a 401 the engine now asks GitHub (`/user`) about the session's token (`sync/auth-recovery.ts`): valid → retry once, no banner; rejected → adopt another stored copy that works (Keychain, core's auth record); none → sign out with a notice on the login screen. GitHub revokes the oldest OAuth token after 10 sign-ins for the same app, which is the likely way a token goes bad.
- Automatic sync: sign-in, re-login and repository switches trigger a sync (`sync/session-watch.ts`); creating, deleting and renaming files also request one. Launch, foreground, edits and polling already did.
- iOS Next up widget lists only open todos due today (snapshot time zone), with "Nothing due today" as the empty state.
- Regression tests for each (core `sync-phase2.test.ts`; mobile `dashboards`, `engine`, `auth-recovery`, `session-watch`, `runtime-session`, `login-repos`, `ios-widget`).

## 2026-11-10 — Mobile: RSS full swipe, animations

- RSS items: a long right-to-left swipe (past half the row, never under 1.5 buttons) runs "Mark read" directly with a haptic buzz when armed; the row slides out, fades and collapses its height, then the action fires. With reduced motion the action runs at once. Threshold logic in `ui/swipe-logic.ts` (tested); `SwipeReveal`/`ItemRow` take an opt-in `fullSwipe`.
- Motion (`ui/motion.tsx`, Reanimated, honours the OS reduce-motion setting): press-scale on `Button`, `Fab` and `Chip`; fade-in on `EmptyState`; spring pop on `CheckCircle`; add/remove fade and sibling glide on kanban cards, stream cards, ideas and the tile-body `Rows` (rows already on screen do not animate on mount; keys follow row content via `contentKeys`). `Section` gets an opt-in `animated` prop. Android stack screens slide in from the right. Dashboard tiles untouched; sheets already use the `Modal` slide/fade.
- Tests: swipe threshold, content keys, full vs short swipe on the RSS body; Reanimated stand-in in `ui/test-setup.ts`.

## 2026-11-10 — Mobile redesign mockups (design only)

- `apps/mobile/docs/redesign/`: HTML mockups + 2× PNGs (light and dark) for a square 2-column dashboard, all 18 tiles, a center ＋ tab quick menu, a counts-only todos tile with detail and add sheet, and improved iOS widgets (today-only tasks, one-row habit activity, timer). `README.md` lists decisions, animation notes and web vs mobile gaps. No app code changed.

## 2026-11-09 — Tests: extension teardown race, mobile render timeouts

- Mobile `dom` tests get a 20s timeout: full tile and dashboard renders took over 5s on the shared CI runner.
- `WorkSettings.test.tsx` waits for Preact's 35ms effect timer after unmounting, so it no longer calls `cancelAnimationFrame` after jsdom teardown on a busy CI runner.

## 2026-11-09 — Mobile: full web parity for todos, kanban, travel, board overview, palette, CSV tables, consumption, time tracking, stocks, timezones

- Todos tile (`todos-tile.ts`, `todos-body.tsx`): an expandable Details panel on the quick add with tags, milestone, due date/time and repeat (reuses `DueEditor`/`RepeatEditor`) and "Create prompt file" (beside the todos file, referenced by the task, optionally opened); tag filter chips; long-press for status, milestone, due and AI prompt; milestone manager sheet (add, rename, date, delete); per-task AI prompt sheet with Copy or share; show older completed; migrate legacy files.
- Kanban: header search; sort and filter sheet (Newest/Due, due filter, milestone with Upcoming, lists, per-column "Last 2 weeks"); Board/Streams segmented control; streams per todo file with add field, swipe status, priority badge, list colour sheet and long-press reorder. Pure logic moved to `@kaihuman/formats` `todo-board.ts`; the console's `KanbanBoard`, `StreamsBoard` and `dueView` use it.
- Travel: edit sheet for trips (title, destination, dates, notes, custom fields), delete with confirm, steps of all six types (add, edit, reorder, delete), destination on add. Step labels, fields and `money` moved to `@kaihuman/formats/travel`.
- Board overview: settings sheet (columns, scope, overdue days, minimum age); tap opens the board.
- Palette settings: editable — add, edit, delete and reorder engines, assistants and tools, URL parameters with live preview, restore removed defaults.
- Widget CSVs: Widget/Table segmented control on every widget CSV file; the table sorts by column, filters per column in a sheet, pages by 50 and opens a row detail sheet. The generic CSV/TSV reader uses the same table. Table logic moved into `@kaihuman/formats` `csv.ts`; the web `CsvTableView` uses it.
- Consumption: Monthly tab (per meter and year: total, per day, change vs last year) and Compare tab (multi-year cumulative or per-day lines, toggle years); long-press a meter to remove it. Month/compare helpers moved to `@kaihuman/formats/consumption`.
- Time tracking: Daily (work and break hours) line, Weekly and Monthly bars, tap a point for its values.
- Stocks: Bars, Value, Change and Forecast charts; linear-trend forecast to year end with projection table, all-time high, average growth. `buildPeriodForecast` takes an optional `now`.
- Timezones: the clocks tick live each second (`use-live-now.ts`), paused while the app is in the background.
- Tests for every item (mobile 958 → 1087, formats +16).

## 2026-11-09 — Mobile: add to inbox from the widget, Lock Screen and Siri

- New `kaihuman://quick-inbox` deep link and route (`app/quick-inbox.tsx`): a one-field "Add to inbox" sheet. The keyboard opens at once, Return or Save appends a plain todo to `.kh/inbox.todos.md` and the outbox syncs it.
- iOS: a "+" in the Next up (small, medium, large) and Inbox widget headers; a new **Add to inbox** widget (`QuickAddWidget`: Home Screen small, Lock Screen circular and rectangular); an iOS 18 **Add to inbox** control (Control Center, Lock Screen, Action button). All of them open the sheet (`QuickCaptureKind.inbox`). Siri, Shortcuts and Spotlight get the phrase "Add to kaihuman inbox" on the existing background `CaptureTodoIntent`, which adds without opening the app and queues the capture for the app when it cannot commit.
- Android: a "+" in the Inbox widget header opens the same sheet.
- Tests: deep-link parsing and routing, the one-field sheet, ordered replay of queued captures, and static checks of the Swift and Kotlin sources.

## 2026-11-09 — Mobile: widget fixes and web parity (stocks, consumption, habit, …)

- Stocks (bug): the tile was empty for files the web wrote. Root cause: the mobile parser only read ISO dates, the web writes `DD.MM.YYYY HH:MM:SS`, so every row was dropped. The web's parsing moved to `@kaihuman/formats/stocks` (and consumption to `@kaihuman/formats/consumption`; `packages/ui` re-exports both) and mobile uses it. The tile gains week/month/year periods with bars and a list, change vs last, CAGR and an "Add value" form.
- Consumption (bug): nothing could be added on mobile; the tile was read-only and its own parser missed `DD.MM.YYYY` and the old `Zeitstempel,Datum,…` layout. It now uses the shared parser and has "Add reading" (date, one field per meter with the last reading as a hint; a gap-filled day is replaced), "Add meter" (name, unit, yearly target), this year's use against the target, a Recent list with same day last year, and yearly totals.
- Habit: the tile now shows the web's 20-week activity heatmap (Sunday-first columns, month labels, today outlined). Tap a day to select it, then "Check in" or "Undo" (future days are disabled; `toggleHabitDay`). Adds the week streak, the streak line and "Check in yesterday" when yesterday was missed.
- Parity with the web, per tile (renderers moved out of `bodies.tsx` into `src/views/tiles/<widget>-body.tsx`, logic in `src/components/widgets/<widget>-tile.ts`):
  - Prompts / Commands: Copy (share sheet, with `{{params}}` filled), search, tag chips, tags on add.
  - Action log: tags on add, search, tag chips, week/month/total stats, show all, Log/Report (12 months, top tags).
  - Time tracking: week total, 15/30/60 min breaks (web `addPause` logic), last 14 days and 8 weeks as bars.
  - Timezones: add (search zones and cities), delete (long-press), city names, local clock, year progress.
  - Read it later: tap opens the link, mark read/unread, delete, tags, "Clear all" with confirm.
  - Bookmarks: tag chips, sort (newest, most/least used, frecency), pin, edit title/URL/tags, add with title and tags; opening counts a use.
  - Budget: add transaction (name/account pickers, category, value, date), balance, per-account filter, all categories, recent list.
  - Data collection: add entry validated per column type, recent rows, bars per column, All/6M/12M/YTD filter.

## 2026-11-09 — Mobile: RSS filter and swipe, one-column dashboard, events redesign, board file header

- RSS (file view and dashboard tile): Unread/All segmented toggle, default Unread (`filterRssItems`, `summarizeTile(…, rssFilter)`); unread items swipe to "Mark read" through `markRssRead`, the same write as opening an item (new `SwipeReveal` in `src/ui`, `ItemRow swipe`; long press stays as the fallback).
- Dashboard: compact tiles (habits etc.) no longer share a two-column grid; every tile is full width in one column.
- Events: grouped by day (Today/Tomorrow/`Mon 9 Nov`), date block (day/month), title and countdown, full width; the tile shows up to 30 events like the web focus mode. The `.events.csv` format has no time or location, so neither is shown (the web widget has none either).
- Board: header naming the todo file (path for one file, count and short names for several).

## 2026-11-09 — CI: retry Android Gradle builds

- `mobile-build.yml` and `mobile-screenshots.yml` cache `~/.gradle/caches/modules-2` and retry the Gradle build up to 3 times: Maven/GitHub release downloads (`kotlin-compiler-embeddable`) returned 504 twice in a row. The cold-start test now stubs `fetch` and console so unawaited bootstrap work cannot log after teardown.

## 2026-11-09 — Recurring todos (formats, console, mobile, widgets, notifications)

- Format: the todo metadata line gains `::repeat:: <rule>` and `::done:: <date>,…` after `::due::` (older parsers still read `::due::`; files without them round-trip byte for byte). Rules: `daily`, `weekdays`, `weekly[:mon,thu]`, `monthly[:15|last]`, `yearly[:MM-DD]`, `every N days|weeks|months|years[:<on>]`. Pure logic in `packages/formats/src/todo-repeat.ts` (`parseRepeat`, `formatRepeat`, `describeRepeat`, `nextOccurrenceDate`, `anchorRepeat`) and `todos.ts` (`completeTodo`, `nextDue`, `setTodoRepeat`). Date arithmetic runs on UTC calendar days, so DST cannot skip or repeat a day; month-end and Feb 29 clamp and the rule is pinned on first completion (`monthly` → `monthly:31`) so it does not drift.
- Completing a recurring todo (`completeTodo`, and `setStatus(…, 'done')`, which delegates) moves `::due::` to the first occurrence after both the old due date and today, keeps the time, logs today in `::done::` (last 30) and puts the todo back in backlog.
- Console (`packages/ui`): due date, time and recurrence in `TodoAddForm` and the board's due editor (None / Daily / Weekdays / Weekly / Monthly / Yearly / Custom with every N and weekday toggles; clearing the date clears both); due badges and a repeat icon in board cards and `TodoWidget` rows.
- Widgets (`packages/core/src/widget-sync.ts`): items carry `repeatRule` and `repeatNextDate`; the snapshot has `nextDue` (the open item due soonest). A widget toggle of a recurring todo goes through `completeTodo`. The iOS and Android widgets no longer mark a recurring todo `[x]` with a line edit: they queue the toggle for the app, which advances it.
- Repeat editor under the due date (todo detail, quick add, board Due → Pick…): presets None / Daily / Weekdays / Weekly / Monthly / Yearly pinned to the due date (Weekly on its weekday, Monthly on its day, Yearly on its MM-DD), an "Every N" stepper (1–999), weekday chips for weekly rules (never empty) and a `describeRepeat` summary. Clearing the due date clears the repeat; moving it carries a rule pinned to the old date along. Pure helpers in `apps/mobile/src/screens/todo-due.ts`, UI in `src/views/repeat-editor.tsx`.
- Board rows and the todos tile show a repeat icon (labelled "Repeats <rule>") beside the due badge. Done on a recurring todo (detail, board) announces "Done. Next due <date>"; every Done path already goes through `setStatus` → `completeTodo`.
- Notifications plan the current due and the following occurrence of recurring todos with per-occurrence ids (`kh:due-today:<id>@<date>`), so a reminder still fires if the app is not opened; overdue recurring todos get their next occurrence planned. `todosFromSnapshot` reads the snapshot item's `repeat`.
- Tests: preset/interval/weekday/retarget helpers, controller `setRepeat`, quick add and board with repeat, planner occurrences, repeat editor and board icon views, detail Done notice.

## 2026-11-09 — Mobile: RSS crash, per-view error boundary, crash-safe settings

- **RSS crash (release only).** `src/files/feed-store.ts` loaded `Platform` with a dynamic `import('react-native')`. Metro compiles that to `importAll`, which copies every export of react-native's index and so runs all its lazy getters; `PushNotificationIOS` throws on iOS (its native module isn't installed) and the error, raised in a promise outside React, was fatal. Opening any RSS file view or tile detail closed the app. Now a static import; `src/no-dynamic-rn-import.test.ts` forbids the pattern. Tests mocked the feed store and ran react-native-web, so they never hit it.
- **RSS unread count.** The dashboard summary counted fetched items, but only the full RSS body fetched them, so the tile always said 0. The dashboard pager now fetches the page's feeds and redraws when they arrive (`src/files/use-feeds.ts`). `parseRssConfig` fills in a missing `read` list (tapping an item in such a file threw) and drops feeds without a URL.
- **Error boundary.** `ErrorBoundary` / `InlineError` (`src/ui/error-boundary.tsx`) wrap every file view, tile and dashboard tile; a view that throws shows "Couldn't show this tile" with the message and a Retry button, and resets when the file text changes. Controller errors in the pager and tile screen are caught the same way.
- **Onboarding lost after a crash.** All settings, including the selected repo, live in one `kh-cache/kv.json`, rewritten in place (expo truncates first) on every change, including every dashboard swipe. A crash mid-write left it torn; the load read it as `{}` and the profile store at once wrote that empty map back, so the repo was gone and the app opened onboarding. Now cache files are written to `*.tmp` and renamed over the target; the kv driver writes `kv.json.bak` then `kv.json`, loads the first that parses (and repairs the main file), moves an unreadable file to `kv.json.corrupt` instead of overwriting it, skips no-op writes, and writes nothing in a session whose read threw (file protection before first unlock). Regression tests: `persistent-storage.test.ts`, `expo-cache-fs.test.ts`, `cold-start.test.ts` (torn `kv.json` still opens on `/dashboard`).

## 2026-11-08 — Mobile: native views for every file kind (console parity)

- Opening a file in Files showed raw source (e.g. an RSS file on iPhone). `fileKindForPath` (`src/files/file-kinds.ts`) now routes each file to a native viewer; "View source" is a header action (`toggle-source`), and unknown kinds open the editor with a "No viewer for .xyz yet" note. Inventory table: `doc/mobile-design.md` §14.
- New tiles (dashboard and file view): RSS (`.rss.json`: items with title, source, date and unread state, opens in the in-app browser, add/remove feed, mark read), travel (next trip, trips, add trip), board overview (status columns across all todo files), command-palette settings. The 14 existing widget kinds now also open as their tile in Files.
- Readers: rendered Markdown (wiki block renderer), CSV/TSV table, pretty JSON, YAML, images (SVG via react-native-svg, raster via the blob API), plain text. `.enc` files unlock, then show the inner kind's view. Viewer edits go through the optimistic save path (re-encrypted for `.enc`).
- `@kaihuman/formats` gains DOM-free `rss` (RSS 2.0 + Atom), `csv` and `board-overview`; the console's `RssLogic` and board-overview config delegate to them.
- `screens.png` regenerated with a section per file kind (`scripts/contact-sheet.cjs`). Deflaked the editor save test (react-native-web applies `disabled` in an effect; the test now flushes effects before the retry tap).
- Demo seed: travel, prompts, commands, palette settings, generic CSV, JSON, SVG, text, an encrypted note (passphrase `demo`) and a `.drawio` fallback example, plus a Tools dashboard.

## 2026-11-08 — Mobile: offline global search

- New `/search` screen: native header search bar (iOS and Android), with an in-view field on the web preview. It is reached from a magnifier button on the Today and Ideas headers, from `kaihuman://search?q=` and from an Android launcher shortcut. Results are grouped by kind (todos, ideas, wiki, knowledge, notes, logs, bookmarks, files) with highlighted matches, body snippets, recent searches, and empty and no-results states. Tapping a result opens the todo detail, idea, wiki page or file route, or the bookmark URL.
- Matching reuses `@kaihuman/palette` (`filterModeItems` and `findMatches`); there is no second engine. `src/search/index.ts` builds an incremental, sha-keyed index from the cached tree and file contents. It re-indexes on `useSyncRevision`, yields every 8 ms, and a newer run cancels an older one. Files whose content is not cached on the device are indexed by name only.
- Tests: ranked grouped results, document extraction per kind, incremental updates and cancellation, routing per kind, the view, and deep links. The large-fixture perf test (3 000 files, 25 000 docs) builds the index in about 130 ms, with each chunk under 50 ms and each query under 100 ms. `docs/screens.png` gains a search column.

## 2026-11-08 — Mobile: state survives relaunch (repo, token, cache, outbox, settings)

- Bug from an iPhone: after reopening the app no repo was selected and data was gone. Causes: device storage was installed in a root-layout `useEffect`, after every `@kaihuman/core` store had been built on in-memory storage (only the repo was patched back); secrets (`lifeos_gh_token`, auth records, remembered file passwords) lived only in memory; the Keychain read used the default `WHEN_UNLOCKED` accessibility, and a failed read *deleted* the Keychain token; `index.tsx` and the root guard routed before the token was restored.
- New app entry `apps/mobile/index.ts` imports `src/runtime/storage-entry.ts` before `expo-router/entry`, so storage exists before any store. The storage modules deep-import core's `storage/` files, not the package root. `bootStorage` throws in dev and logs + shows a non-blocking banner (`SyncStatusBanner`) in production when the file system is missing or a store read storage first (`hasCoreStorage()` in core). Web keeps localStorage + IndexedDB, like the PWA.
- Secrets go to expo-secure-store (sync API, `AFTER_FIRST_UNLOCK`, keys sanitised to `[A-Za-z0-9._-]`); nothing is deleted after a failed (locked-device) read. Routing waits for `tokenHydrated`. Signing in with a token clears a persisted `lifeos_logged_out` flag.
- Tests: cold-start integration test (real bootstrap, fake files + Keychain + App Group, `vi.resetModules` relaunch restores token, repo, cached + dirty files, outbox, saved password, reminder flag, dashboard page, notification settings → `/dashboard`), guard waits for hydration, missing file system is reported, secure driver, token-sync read failure.
- No Maestro relaunch step: the screenshot flows run in demo mode, which is never persisted by design.

## 2026-11-08 — CI: more time for iOS screenshots

- `mobile-screenshots.yml` iOS job: timeout 60 → 90 min, screenshot step 40 → 55 min. The job was cancelled at 60 min after a 27-min Release build and 19 of 20 screenshots (about 1 min each).

## 2026-11-08 — Mobile: todo detail/edit screen

- New pushed screen `/board/todo?id=<path>#<index>` (`app/(tabs)/board/todo.tsx`, `views/todo-detail-view.tsx`): grouped form with multi-line title (debounced autosave), status, milestone, tags (add/remove, suggestions from the repo), due date + optional time (existing picker, Clear), read-only created/updated/file, and Delete with confirm and Undo. No Save button: every change goes through the sync engine's optimistic write path, which already refreshes widgets and reschedules notifications.
- `screens/todo-detail.ts` (`TodoDetailController`) re-reads the file before each edit, serialises edits, follows the item when its index shifts (by `createdAt`, else text) and reports not-found when it was deleted elsewhere. Conflicts reuse `SyncStatusBanner`.
- Opened by tapping a board row, and by `kaihuman://board?item=<path>#<index>` links (widgets, notification taps); other item ids still fall back to the board filter.
- The `.todos.md` format has no notes/description field (only AI `prompt` lines), so the screen has none.
- Fix: the web preview rendered blank because `expo-battery`/`expo-network` listeners and the notification response APIs throw on web. Sync now treats those listeners as optional and notifications are not started on web (regression test `sync/runtime-web.test.ts`).

## 2026-11-08 — CI: survive Gradle download timeouts

- `mobile-build.yml` and `mobile-screenshots.yml` cache `~/.gradle/wrapper/dists`, raise the wrapper `networkTimeout` to 120 s and retry the Gradle download up to 5 times before building. Android jobs failed twice on services.gradle.org (504, then the 10 s wrapper timeout) before compiling.

## 2026-11-08 — Todo format: per-item due dates

- `.todos.md` items take an optional `::due:: YYYY-MM-DD` or `::due:: YYYY-MM-DDTHH:MM` (local) at the end of the metadata line (`dueDate`, `dueTime`). Older parsers still read the line and ignore it; files without it round-trip byte for byte; malformed values are ignored. `@kaihuman/formats` adds `setTodoDue`, `dueStatus`, `compareDue`, `formatDue`, `parseDue`; widget snapshot items carry `dueDate`/`dueTime` (additive). Documented in `packages/docspack/docs/70-file-formats.md`.

## 2026-11-08 — Console board: set, show, sort and filter todo due dates

- Kanban cards show a due badge (Overdue / Today / short date such as "Nov 10 14:00") and a DUE action opens an inline date + optional time editor (SAVE / CLEAR) using `setTodoDue`. The header gains a due filter (All / Overdue / Due today / Has due date) and a NEWEST / DUE sort toggle (DUE drops the age dividers and puts undated cards last).
- Pure logic in `packages/ui/src/LifeOS/Templates/dueView.ts` with tests; the board component lives in `@kaihuman/ui`, so the change is there rather than in `apps/console`.

## 2026-11-08 — Mobile: per-todo due dates in notifications, reminder prompt, widget due state

- Notifications: `todosFromSnapshot` now uses the item's own `dueDate`/`dueTime` and falls back to the milestone date (never a time), so timed todos get a "due-soon" notification `minutesBefore` their due time.
- First-run soft prompt: one card "Get reminded when todos are due" (Enable / Not now) at `/reminders`, shown once when onboarding (or login with a repo) finishes; Enable reuses `setNotificationsEnabled`. Decision logic and the shown flag live in `notifications/soft-prompt.ts`; `guardRedirect` routes through the card while `reminderPromptPending`.
- Widgets: iOS and Android decode `dueDate`/`dueTime` additively and Next up rows append " · overdue" / " · today" for open items (local time).

## 2026-11-08 — Mobile: set, show and quick-set todo due dates

- New `@react-native-community/datetimepicker` dependency. `screens/todo-due.ts` holds the pure logic (Today/Tomorrow presets, picker to `TodoDue` conversion, badge label and tone, `setDueOnData`), tested in `todo-due.test.ts` and `views/due-ui.test.tsx`.
- Board: due/overdue badge on each card, and a "Due" swipe action opening a sheet with Today, Tomorrow, Pick… (native picker, optional time) and Clear; `KanbanBoardController.setDue` writes through the same edit path as status changes. Todos tile rows show the same badge. Quick todo has a due date (then optional time) field via `QuickCaptureController.quickTodo(text, tags, due)`.
- Known: `src/ios-widget.test.ts` and `src/targets.test.ts` fail type-check until the widget targets read `dueDate`/`dueTime` (from the formats change); left to the widget work.

## 2026-11-08 — Mobile: home screen pages follow the console dashboards

- `@kaihuman/core` gains `parseDashboardConfig`, `resolveDashboards` and `dashboardConfigPath` (same rules as the console: `.lifeos/` rewrite, tree filter, entry order, `skipOnMobile` on mobile). The mobile home is now a horizontal pager with one page per dashboard (`dashboard-pager.tsx`, `screens/dashboards.ts`); without a config it falls back to a single "Today" page of all tile files. Compact tiles (habit, timer, clocks, budget, stocks, consumption, data collection) and medium ones (events, action log, read it later, bookmarks, prompts, commands) show as summary cards with "See all" opening `/dashboard/tile?path=...`; todos stay interactive inline; console-only files offer "Open file".
- Header: date, dashboard name (tap → sheet to jump), page dots; page changes are remembered and use a selection haptic. Pull-to-refresh on every page calls the sync engine's `useRefresh()`; pages re-read on `useSyncRevision()`. Empty states for no config and for an empty dashboard.
- `scripts/screens.cjs` takes chained clicks (`route@A@B`); regenerated `apps/mobile/docs/screens.png` with the Finance page and a tile detail. `doc/mobile-design.md` §7.6 added.

## 2026-11-08 — Mobile: automatic sync (stale-while-revalidate)

- Root cause of stale data on device: (1) no triggers — the console's `installAutoSync` is DOM-only and mobile had no AppState/network equivalent, so `syncNow`/`flushOutbox` never ran; (2) no persistent cache — `MobileStorageAdapter` was never installed, so tree, files, dirty edits and the selected repo lived in memory; (3) screens snapshot data on mount; (4) every read was a network GET. Details in `apps/mobile/src/sync/README.md`.
- `apps/mobile/src/sync`: fake-timer-tested scheduler (launch, foreground, focus when > 30 s stale, pull, 60 s poll with backoff paused offline/background/Low Power, debounced after writes, offline → online, `expo-background-task`), engine (sync → widget replay → outbox → widget snapshot + timeline reload → `rescheduleNotifications()` → revision bump only when data changed), file-system persistent cache (`expo-file-system`, secrets stay out), cache-first reads and optimistic writes in the content ports.
- Core: `getHeadSha` sends `If-None-Match`; a 304 reuses the cached head, so an unchanged repo costs one free request.
- UI: `useRefresh()` (haptic pull), `useSyncRevision()`, `useFocusRefresh()`, `<SyncStatusBanner />` in `Screen` ("Updated just now", "Syncing…", "Offline · 2 changes pending", error with Retry, conflicts with Keep mine / Use theirs). Wired into Today, Board, Ideas, Wiki, Knowledge and Files.

## 2026-11-08 — Mobile: local due-date notifications

- `expo-notifications` (~58.1.8, config plugin in `app.json`), local only: no push server, no APNs key. Pure `planNotifications(todos, milestones, settings, now, tz)` (`apps/mobile/src/notifications/planner.ts`) plans due-today (morning time, default 09:00), due-soon (N min before a timed due, default 15), one overdue summary, milestone-due-tomorrow and an optional daily digest ("3 todos due today"), nearest first under the iOS 64-pending cap. `scheduler.ts` diffs against the OS schedule by stable ids (`kh:<kind>:<id>`) and a content signature, so edits reschedule and done/rejected todos cancel.
- Actions: Done (queues the widget toggle mutation and runs `WidgetBridge.reconcile`), Snooze 1h; a tap opens `kaihuman://board?item=…`. More → Notifications: master toggle (asks permission in context, links to system settings when denied), digest, morning time, minutes before, per-kind toggles.
- `rescheduleNotifications()` from `src/notifications/index.ts` runs on file changes and is exported for the sync/background refresh. The todo format has no per-item due date: items use their milestone's `dueDate`; the timed path is ready for when the format gains a time. Tests cover time zones, DST, cancel, reschedule and the cap.

## 2026-11-08 — Mobile: first-run repository onboarding

- After GitHub or token sign-in with no repo selected, the app now goes to a full `/onboarding` step (title, explanation, search, recently pushed first, Private/Public badges, confirm card). A single plausible kaihuman/life-os/`kh` repo is preselected but still needs "Use this repository". Empty, loading and error (with retry, and "Sign in again" on a rejected token) states are covered. Choosing a repo does `router.replace('/dashboard')`, so back never returns to login or onboarding.
- One pure decision in `src/navigation/start-route.ts`: `resolveStartRoute({ token, repo })` plus `guardRedirect` used by the root layout, so later launches skip both screens, a lost token goes to login and a token without a repo goes to the selector. Core `GithubRepo` gains optional `pushed_at`. Tests: `start-route.test.ts`, `onboarding-view.test.tsx`. `doc/mobile-design.md` updated.

## 2026-11-08 — Mobile: build numbers committed in git

- `apps/mobile/eas.json` uses `appVersionSource: local`; `app.json` holds `ios.buildNumber` and `android.versionCode`. `scripts/release.mjs` (`release:ios`, `release:android`) bumps the number, commits and pushes it, then runs `eas build --auto-submit`, so the number sent to a store is always in git. Fixes App Store Connect rejecting a reused build number. Tests cover the bump. `doc/mobile-testflight.md` updated.

## 2026-11-07 — Mobile: declare exempt encryption for App Store Connect

- `apps/mobile/app.json` sets `ios.infoPlist.ITSAppUsesNonExemptEncryption: false`, so TestFlight builds no longer stop at "Missing Compliance". App Group, `KHAppGroup`, `KHKeychainService`, `NSSupportsLiveActivities` and the EAS `appExtensions` stay derived by the config plugin / `app.config.ts`, not duplicated in `app.json`. `doc/mobile-testflight.md` updated.

## 2026-11-07 — Auth worker: automatic Cloudflare deploy

- `.github/workflows/deploy-auth-worker.yml` lints, type-checks, tests and runs `wrangler deploy` for `apps/auth-worker` on pushes to `main` that touch it, and on manual dispatch. Uses the existing `CF_API_TOKEN`/`CF_ACCOUNT_ID` secrets; worker secrets stay on Cloudflare.

## 2026-11-07 — Mobile: app icon, in-app GitHub sign-in return

- First TestFlight build had a white icon and sign-in stranded in the browser. Added `apps/mobile/assets/icon.png` (1024×1024, RGB/no alpha; Ink K on a Volt tile, the login-screen mark) with an Android adaptive foreground and Volt background. Sources are `assets/*.svg`; regenerate with `CHROMIUM_PATH=/opt/pw-browsers/chromium node apps/mobile/scripts/generate-icons.mjs` (Playwright, no new deps). The widget extension needs no icon of its own. No splash added: `expo-splash-screen` is not a dependency.
- Login uses `WebBrowser.openAuthSessionAsync(url, 'kaihuman://auth/callback')` (ASWebAuthenticationSession / Custom Tabs); `LoginScreenController.handleAuthResult` feeds the returned URL into the deep-link token path. Cancel/dismiss are silent, a success without a token shows an inline message. The deep-link handler stays as a fallback, and `app/auth/callback.tsx` redirects to `/` so expo-router never shows "Unmatched route".
- Needs the auth-worker `client=mobile` redirect deployed first (see `doc/mobile-testflight.md`).

## 2026-11-07 — Mobile: drop static EAS copy from app.json

- `eas init` had written a static copy of `extra.eas.build` (appExtensions) and `extra.router` into `apps/mobile/app.json`. Removed both; `app.config.ts` still derives `appExtensions` from `ios.bundleIdentifier` and expo-router adds `asyncRoutes`, so the bundle id stays the only edit. `projectId` and `owner` stay.

## 2026-11-07 — Mobile: EAS Build + TestFlight readiness

- `apps/mobile/eas.json` (development, preview, production with autoIncrement, remote app version, empty `submit.production.ios`) and `app.config.ts`, which adds `extra.eas.build.experimental.ios.appExtensions` for the `KaihumanWidgets` extension (`com.kaihuman.app.widgets`, App Group entitlement) so EAS creates its App ID and profile.
- Widget bundle id, App Group and keychain service now derive from `ios.bundleIdentifier` (`deriveIosIds`); the widget entitlements/Info.plist use `KH_APP_GROUP`/`KH_APP_BUNDLE_ID` build settings and the Swift sources read `KHAppGroup`/`KHKeychainService` from Info.plist. Tests cover the derivation and that `app.config` matches the plugin target.
- `ITSAppUsesNonExemptEncryption` left unset: the app does its own AES-GCM, so it is not plainly exempt; see `doc/mobile-testflight.md` (new, step by step for Linux).

## 2026-11-07 — Mobile: widget polish, focus notification permission

- Android 13+: starting focus now asks for `POST_NOTIFICATIONS` in context (`requestNotificationPermission` in `kaihuman-shared`); when denied the Board shows how to turn notifications on. `FocusSessionController.start` is async and returns why it did not start.
- Widget copy: Board column no longer falls back to "Inbox zero" on Android or iOS ("Nothing here"); Android sign-in/synced strings moved to resources and covered by `WidgetStringsTest`.
- Android light theme is neutral (white / #F5F5F4, Ink text, Volt only as a fill, WCAG AA); Next up add target is 48dp; tighter padding; previews clip to the system radius.
- iOS: large Knowledge card is top-aligned with an "Up next" second card; large Board column uses fixed 44pt rows and shows 7. The v2 sheet's gold accent was 256-colour quantisation of the committed PNG, not Swift; sheets are now committed full-colour.

## 2026-11-06 — Mobile: Android widget set (Glance, Material You), QS tiles, focus notification

- Android widgets (`apps/mobile/targets/android-widget`, Glance 1.1.1 + glance-material3) matching iOS v1 and v2: **Next up** (column/tag/milestone, interactive done), **Quick capture** (2×2, 1×4), **Weekly done** ring + streak, **Inbox** (Process → `kaihuman://inbox`), **Board column** (Start/Done), **Milestone countdown**, **Idea pipeline** (stage links, Log), **Wiki card** (Next). Habits are iOS-only for now.
- Material You dynamic colour on Android 12+, Volt-on-Ink fallback, system corner radius, `SizeMode.Responsive`, picker preview layouts and descriptions, `WidgetConfigActivity` for setup and reconfiguration. Signed-out, stale (> 6 h) and dimmed (> 48 h) states; todo text, idea titles and card text hidden on lock-screen hosts when `privacy.lockScreenText` is off.
- Quick Settings tiles for new todo/note/log/idea (the Control Center counterpart), static app shortcuts (`kh_shortcuts.xml`), and an ongoing focus notification with a countdown, Done and +5m, behind the existing `startFocusActivity` bridge (needs `POST_NOTIFICATIONS`).
- Snapshot parsing reads v1 and v2 and keeps unknown keys on rewrite; Kotlin JVM/Robolectric tests run in CI (`:app:testDebugUnitTest`), which also renders every widget to PNG (`widget-renders-android` artifact, sheet at `apps/mobile/docs/widgets-android.png`).
- Config plugin wires all receivers, provider XML, the configure activity, tiles, focus receiver, shortcuts and the notification permission, adds Glance Material 3 / Compose Material 3 and test dependencies, copies `test/*.kt`, and keeps the WorkManager keep rules.

## 2026-11-06 — Mobile: iOS widget set v2, focus Live Activity, background capture

- `packages/core` widget-sync (still `schemaVersion: 2`, additive): optional `ideas` (counts by status, 3 most active open ideas), `cards` (≤ 20 wiki pages, 280-char excerpts, rotated daily) and `habits` (`.habit.csv`: done today, streak), built by `buildWidgetExtras`; `applyWidgetTodoMove` (toggle is now a wrapper) and `applyWidgetCapture`. Pending widget mutations are a union (`toggle` | `move` | `capture` | `habit`; no `kind` = v1 toggle) that `WidgetBridge.reconcile` replays against current content; a capture a later widget push already committed is skipped.
- iOS widgets: **Board column** (medium/large, column + tag config, Start moves backlog → in progress), **Milestone countdown** (small, circular, rectangular, milestone picker, daily entries), **Idea pipeline** (small/medium, stage links, hot idea with Log), **Knowledge card** (medium/large, rotates every 3 h, in-process Next), **Habits** (small, rectangular, Log per habit, queued for the app). All with light, dark, tinted, Lock Screen privacy and `#Preview`s.
- **Focus Live Activity**: `FocusActivityAttributes`, Lock Screen/StandBy and Dynamic Island views with `Text(timerInterval:)`, Done and +5m `LiveActivityIntent`s; `startFocusActivity`/`updateFocusActivity`/`endFocusActivity` in the `kaihuman-shared` module; `NSSupportsLiveActivities` via the config plugin; "Start focus" swipe action on board cards.
- **Background capture**: `CaptureTodoIntent` (Siri/Shortcuts, no app launch) appends to the cached inbox and commits, or queues for the app; new App Shortcut phrase.
- CI: the iOS screenshot script waits up to 3 min for the Maestro driver, retries a hung flow (5 min cap) three times, and uploads crash reports from the run.
- v1 fixes: Next up "all" empty state reads "Nothing up next"; todo counts pluralise ("1 todo"), with a test.
- Deep links: `kaihuman://ideas?status=`, `quick-log?idea=<slug>`, `board?milestone=|item=`.
- CI render harness draws every v2 widget; contact sheets `apps/mobile/docs/widgets-real.png` (v1) and `widgets-real-v2.png` (v2).

## 2026-11-06 — Mobile: iOS widget set v1, widget-sync schema v2

- `packages/core` widget-sync `schemaVersion: 2` (additive): `stats.doneByDay` (Mon→Sun, local week), `stats.streakDays`, `counts.knowledgeInbox`/`doneThisWeek`, `milestones[]` with open/done counts, `tags`, `privacy.lockScreenText`, `timeZone`. Fixed "done today" counted by UTC day; it now uses the user's time zone (regression tests for Europe/Prague and America/Los_Angeles). v1 keys keep their shape, so Glance and old readers keep working; Glance now keeps unknown keys when it rewrites the snapshot.
- iOS widgets (`apps/mobile/targets/ios-widget`), Volt on Ink with light, dark, tinted/clear and Lock Screen variants, `.privacySensitive()` todo text, stale (> 6 h, > 48 h), empty and signed-out states, and `#Preview`s: **Next up** (kind `InboxTodoWidget` kept; `AppIntentConfiguration` by column, tag or milestone; interactive toggle; small/medium/large/rectangular/inline/circular), **Quick capture** (2×2 and 4-wide), **Weekly done** (ring, circular gauge, streak inline), **Inbox** (todo + knowledge count, Process → `kaihuman://inbox`).
- Four Control Center controls (`ControlWidget`, iOS 18 only behind `@available`) for new todo, note, log and idea.
- App Shortcuts (`targets/ios-app-intents`): add todo, what's next, complete todo for Siri, Spotlight and the Action button. The config plugin compiles them and the shared store/intents into the app target.
- New `kaihuman://inbox` deep link (opens the board).
- CI: the iOS job renders every widget variant with `ImageRenderer` (`targets/ios-widget-render`) and uploads them; contact sheet at `apps/mobile/docs/widgets-real.png`.

## 2026-11-06 — Mobile: swipe actions, pushed detail screens, GitHub mark, demo done dates

- Added `react-native-gesture-handler`, `react-native-reanimated`, `react-native-worklets` and `react-native-svg` at the SDK 58 versions.
- `ListRow` reveals `swipeActions` with `ReanimatedSwipeable` (iOS full-height buttons, Android tonal, destructive outermost, `side: 'leading' | 'trailing'`), with haptics. Long press keeps the action sheet; each action is also an `accessibilityAction`. `GestureRoot` wraps the root layout. Todos: Done, Start/Backlog/Reject, Delete (`KanbanBoardController.remove`). Ideas: status changes, Delete (`IdeasScreenController.remove`). Knowledge inbox: Archive, Delete.
- Idea detail (`app/(tabs)/ideas/[slug].tsx`) and wiki page (`app/wiki/[...page].tsx`; `wiki.tsx` moved to `wiki/index.tsx`) are pushed stack screens with the native header and back button; the header title matches the page title.
- Web preview: pushed screens get a back control (`webBackOptions`); native is unchanged.
- The sign-in button shows the official GitHub mark (`GithubMark`, coloured with the label via the new `Button` `leading` prop).
- Demo seed: done todos carry `::updated::` dates over the last ~7 weeks, so the weekly-done bars show data.
- Regenerated `apps/mobile/docs/screens.png`.

## 2026-11-06 — Mobile: iOS widget concepts

- New `doc/mobile-widgets.md`: ten ranked iOS widget concepts (families, interactions, data, effort), a v1 set (Next up, Quick capture + Control Center controls, Weekly done ring, Inbox, App Shortcuts) and a v2 set, refresh/offline/Lock Screen privacy rules, and the additive `widget-sync` snapshot changes (`schemaVersion: 2`, stats, milestones, knowledge inbox, local time zone).
- Mockups at true point sizes in light, dark and tinted, Home Screen and Lock Screen: `apps/mobile/docs/widgets.png` (source `apps/mobile/docs/widgets-mockup.html`). Design only; no widget code changed.

## 2026-11-06 — Mobile: Android release crashed on launch (WorkManager vs R8)

- The Release APK died at startup in `androidx.startup.InitializationProvider` ("Failed to create an instance of androidx.work.impl.WorkDatabase"): Glance's WorkManager creates its Room database reflectively and R8 stripped `WorkDatabase_Impl`. The widget config plugin now appends keep rules to `android/app/proguard-rules.pro` (`addWorkManagerKeepRules`, with a test). Found via the crash logs the screenshots workflow now saves.
- iOS screenshots now show the real screens (the "Open in kaihuman?" prompt is confirmed).

## 2026-11-06 — Workflow hardening for public release

- `template-deploy-to-cloudflare.yaml`: inputs/env moved from `run:` into step `env:` (script-injection fix), `permissions: contents: read`, wrangler pinned to 4.148.0, `pnpm install --frozen-lockfile`, dead `set-output` step removed.
- `mobile-screenshots.yml`: concurrency cancels in-progress runs; Maestro installed from the pinned `cli-1.41.0` release zip with a sha256 check instead of `curl | bash`.
- Third-party actions in all workflows pinned to commit SHAs.

## 2026-11-06 — Declare licenses in every manifest

- Added `"license": "AGPL-3.0-only"` to the 15 workspace `package.json` files under `apps/*` and `packages/*` that lacked one, and `license = "AGPL-3.0-only"` to `apps/cli/Cargo.toml` and `apps/desktop-palette/src-tauri/Cargo.toml`.
- `packages/docspack` keeps its `MIT` license and gets its own `LICENSE` file with the MIT text (copyright kaihuman contributors).

## 2026-11-06 — Stop tracking `packages/ui/storybook-static`

- Removed the 58 tracked files under `packages/ui/storybook-static` from the git index (`git rm -r --cached`). The directory is a Storybook build output and stays on disk.
- Nothing in `.github/`, `doc/`, `README.md`, `package.json` files, `turbo.json`, `apps/`, or `scripts/` depends on the tracked copy. The root `.gitignore` already ignores `storybook-static`.

## 2026-11-06 — Mobile: every screen restyled to native iOS and Material 3

- All screens now use only `src/ui` primitives and `useTheme()` colours, in light and dark, with iOS (HIG) and Android (Material 3) variants:
  - Login: brand mark, "Sign in with GitHub", "Try demo", token sign-in behind a disclosure.
  - Repositories: grouped rows with a checkmark, search, and loading/empty/error states.
  - Today: date header, shortcut grid, and every tile kind as a `Card` with mono stat cells and checkbox rows.
  - Board: column `SegmentedControl` with counts, tag chips, a per-row advance button and a long-press move menu, and a FAB on Android.
  - Analytics: stat tiles and labelled bars.
  - Capture: launcher with icon tiles. Quick sheets have one primary action, keyboard handling, and success/error haptics.
  - Ideas: status chips, row menus and a detail screen with status and log.
  - Wiki: reader with tappable `[[links]]` and backlinks.
  - Knowledge: inbox with counts.
  - Files: browser with breadcrumbs and an "Encrypted" badge.
  - Editor: mono, dirty state, and an `.enc` unlock card.
  - More: account card, workspace rows and a danger sign-out.
- Pull-to-refresh where data loads, accessibility labels and roles on every control, and 44pt/48dp targets.
- Consistency pass: `BackButton` primitive for in-tab detail views, `ListRow` `iconTone` so each concept keeps one tile colour across Capture, More, Files, Ideas, Wiki and Knowledge, a markdown block renderer for the wiki reader (`wiki-blocks.ts`: headings, lists, quotes, code, tappable `[[links]]`), "Couldn't …" / "Try again" error wording everywhere, visible iOS dark selected segment, and grey disabled buttons.
- `src/ui`: new icons (lock, folder, document, chevrons, globe, gauge, terminal, chart, clock, timer, bookmark, wallet, table and more), `TextField` `autoFocus`, and `Screen` no longer duplicates the title under a visible navigation header in the web preview.
- Deleted the legacy `src/views/primitives.tsx` and `src/theme/tokens.ts`. `src/index.ts` now re-exports `theme.ts`.
- New `apps/mobile/scripts/screens.cjs` takes web-preview screenshots on iPhone 15 Pro and Pixel 8 in light and dark. A contact sheet is in `apps/mobile/docs/screens.png`.

## 2026-11-06 — CI: skip workflows on draft pull requests

- `ci.yml` and `mobile-build.yml` now run on `pull_request` (opened, synchronize, reopened, ready_for_review) instead of every branch push, and every job is skipped while the PR is a draft. Marking a PR ready for review starts them. `mobile-build.yml` keeps `workflow_dispatch` for manual runs. Branch pushes without a PR no longer run CI.

## 2026-11-06 — Mobile: native design foundation

- Design spec `doc/mobile-design.md`: brand carry-over from the console, semantic colour, type, shape and metric tables quoted from `theme.ts`, iOS HIG and Material 3 rules, navigation architecture, primitives catalogue, web preview, screen restyle checklist, and status and known gaps.
- `apps/mobile/src/theme/theme.ts` (committed in `f768ed0`): platform-aware light and dark palettes (iOS and Android), type scales, shape, metrics and `useTheme()`. The web preview uses iOS styling unless `?platform=android` is in the URL.
- `expo-haptics` and `expo-symbols` added to `apps/mobile/package.json` (committed in `f768ed0`).
- `src/ui/` primitives (`Icon`, `haptics`, `Text`, `Screen`, `Section`/`ListRow`, `Button`, `TextField`, `SegmentedControl`, `Chip`, `Badge`, `EmptyState`, `Card`, `StatTile`, `Fab`, `Divider`) are built and committed. The legacy `src/views/primitives.tsx` `Button` now renders the tinted variant instead of filled, so screens not yet restyled are not a wall of Volt.
- Navigation is built: root Stack themed from `useTheme()`; `app/(tabs)` with `NativeTabs` on iOS and Android and a custom JS tab bar on web (`src/navigation/web-tab-bar.tsx`). Five tabs (Today, Board, Capture, Ideas, More), each with its own Stack. Capture is a launcher (`src/views/capture-hub-view.tsx`), More is `src/views/more-view.tsx`, and `quick-*` routes are modal sheets with a grabber. Shared options are in `src/navigation/stack-options.ts`; `app.json` sets `userInterfaceStyle` to `automatic`.
- Light-mode contrast fixed in `theme.ts`: iOS light `secondaryLabel` `rgba(60,60,67,0.76)` (≈5.1:1) and Android light `tertiaryLabel` `#6A6C60` (≈5.0:1).
- Not built yet: the screen restyle. The spec's status section lists it.
- Known gaps: Android status colours still use the iOS values, and the `Icon` map needs an outline/fill split. iOS `tertiaryLabel` stays below 4.5:1 and is for placeholder and disabled text only. See `doc/mobile-design.md` §14.

## 2026-11-06 — Mobile: CI screenshots and `kaihuman://demo`

- New `.github/workflows/mobile-screenshots.yml`: builds apps/mobile Release (JS bundled, no Metro) for the iOS Simulator and an x86_64 Android emulator build, boots them, opens each route, and uploads light and dark PNGs as the `mobile-screenshots` artifact. Runs on pushes to `native-app-plan-antigravity` touching mobile/core/formats, and via `workflow_dispatch`. Scripts in `.github/scripts/mobile-screenshots-*.sh`; iOS opens deep links through Maestro (`simctl openurl` shows an unanswerable confirmation).
- `kaihuman://demo` enters demo mode non-interactively and opens the dashboard (`app/demo.tsx` plus the deep-link handler), with tests. Screens: login, dashboard, board, analytics, quick-todo, ideas, wiki, knowledge, files, repos.
- Fix: the WidgetKit extension's `Info.plist` lacked `CFBundleExecutable`, so installing the built app on a simulator failed ("missing or invalid CFBundleExecutable"); found by the screenshots workflow.

## 2026-11-06 — Mobile: fix startup crash and unreachable quick capture

- `@kaihuman/core`: `logger.ts` and `auth.store.ts` read `import.meta.env` directly, which is undefined under Metro, so the mobile app crashed at module load (blank screen). Added `viteEnv(import.meta)` (`packages/core/src/env.ts`) with a regression test.
- `apps/mobile`: `app/quick-[kind].tsx` never matched (expo-router has no partial dynamic segments), so quick capture and the widgets' `kaihuman://quick-*` links hit "Unmatched Route". Replaced with one static route per kind over a shared `QuickCaptureScreen`; added a route-file test.
- Found by rendering the Expo web export with Playwright.

## 2026-11-05 — Mobile build: native module sources, widget target wiring, CI setup

- `apps/mobile/.gitignore` ignored every `ios/` and `android/` directory, so the `kaihuman-shared` module's Swift and Kotlin sources were never committed. The patterns are now anchored to the app root, and the module ships `ios/KaihumanSharedModule.swift`, `ios/KaihumanShared.podspec`, `android/build.gradle` and `KaihumanSharedModule.kt`.
- Widget config plugin, iOS: the extension's group, `INFOPLIST_FILE` and `CODE_SIGN_ENTITLEMENTS` now point at `../targets/ios-widget` (the Xcode project lives in `ios/`); build settings are written to the target's own configurations (node-xcode stores the target name quoted, so the old `updateBuildProperty` calls matched nothing); the app depends on the extension; the embed phase sits before the React Native bundling script; the extension's version follows the app.
- Widget config plugin, Android: applies the Kotlin Compose compiler plugin to the app (Glance widgets are Compose code), at the Kotlin version React Native's version catalog pins.
- `mobile-build.yml`: `setup-android` installs only `platform-tools` (its default list includes the removed `tools` package); the iOS job runs `pod install` before `xcodebuild`; the Android job first frees runner disk (dotnet, GHC, CodeQL and similar), since the NDK build for all four ABIs ran out of space.
- Tests: the Xcode editor runs against a pbxproj fixture with the real `xcode` library (root devDependency), plus checks that the native module implements every function `index.ts` declares and that the Compose transforms are idempotent.

## 2026-11-05 — Mobile phase 6: React Native views and runnable Expo app

- `apps/mobile` is a runnable Expo SDK 58 app (react 19.3, react-native 0.88) with expo-router file routes in `apps/mobile/app/`: index, login, repos, quick capture, board, analytics, dashboard, ideas, wiki, knowledge, and files. `main` is `expo-router/entry`; `metro.config.js` strips `.js` from relative imports.
- Thin views in `apps/mobile/src/views/` over every controller: login, repo selector, quick capture, kanban, todo analytics, dashboard with all 14 tile kinds, ideas, wiki with wiki-link navigation, knowledge inbox, and file browser/editor including the `.enc` passphrase flow. A `useSignalValue` hook binds controller signals to views; primitives are themed.
- Native glue in the local Expo module `apps/mobile/modules/kaihuman-shared` (Swift and Kotlin): App Group / `kaihuman_widget` prefs, shared `github-token` copy, `pending-url` consumption, and widget reload. The token is mirrored to SecureStore (Keychain service `com.kaihuman.app`, key `github-token`). Deep links and `pending-url` are routed on launch and foreground.
- Pure-JS `crypto.subtle` polyfill for Hermes (PBKDF2-SHA256 to AES-GCM via @noble) so core `encrypt`/`decrypt` works on React Native.
- Tests: Vitest render tests (jsdom, `react-native` aliased to `react-native-web`, `@testing-library/react`); mobile now has 166 tests. `expo export --platform android` produces a Hermes bundle on Linux.
- Docs updated: `doc/mobile-plan.md` (Task 6.5 ticked), `doc/features.md`, `doc/roadmap.md`, `doc/mobile.md` (status), `README.md` (Mobile gaps).
- Still untested:
  - The Swift and Kotlin module and widget targets have never been compiled; the mobile-build workflow on macOS and Android runners is the first real build.
  - The app has not been run on a device or simulator.
  - Route files and the bootstrap are not unit-tested.
  - The Expo config plugin's editing of the real Xcode project is untested.

## 2026-11-05 — Mobile phase 5: mobile CI workflow and docs

- Added `.github/workflows/mobile-build.yml`: manual `workflow_dispatch` plus push/PR with the path filter `apps/mobile/**`. Jobs: ubuntu type-check, lint and tests; Android debug APK build (prebuild, then assemble); macOS iOS Simulator build and WidgetKit compile check.
- Docs updated: `doc/roadmap.md` (Phase 5 ticked), `doc/mobile-plan.md` (Task 5.1), `doc/features.md` (Mobile section), `doc/mobile.md` (status and known gaps), `README.md` (Mobile).
- Known gaps:
  - Swift and Kotlin widget code has never been compiled here (no Xcode or Android toolchain in this environment); CI compile checks are the first real build.
  - The Expo config plugin's editing of the real Xcode project is untested.
  - The app must write the GitHub token to key `github-token` (iOS Keychain service `com.kaihuman.app`, then App Group defaults; Android prefs `kaihuman_widget`) and handle the App Group `pending-url` key.
  - Core `encrypt`/`decrypt` (`.enc` files) need a `crypto.subtle` polyfill on React Native.
  - Phase 3 built screen controllers only; there are no React Native view components yet.

## 2026-11-05 — Mobile phase 4: native iOS/Android Todo widgets, config plugin, reminders

- iOS WidgetKit extension (`apps/mobile/targets/ios-widget/`): `Codable` models mirroring `WidgetTodoSnapshot`, `SharedTodoStore` (App Group `group.com.kaihuman.app`, `.todos.md` line toggle with `::updated::`, GitHub contents `PUT`, `pending-widget-mutations.json` fallback), `ToggleTodoIntent` / `QuickCaptureTodoIntent` (iOS 17), small/medium/large/accessory widgets in the Nexus dark theme. Quick capture writes `kaihuman://quick-todo` to App Group key `pending-url` for the app to route on launch.
- Android Jetpack Glance widget (`apps/mobile/targets/android-widget/`): `TodoGlanceWidget`, `TodoWidgetReceiver`, `ToggleTodoAction` (same toggle, GitHub sync and offline queue via `SharedPreferences` `kaihuman_widget`).
- Both widgets read the GitHub token from key `github-token` (Keychain service `com.kaihuman.app` on iOS, then App Group defaults; prefs on Android); the app must write it there.
- `plugins/with-kaihuman-widgets.ts`: dependency-free Expo config plugin (App Group entitlement, `kaihuman` scheme, WidgetKit target, Glance receiver manifest entry, Glance Gradle dependency, Kotlin source copy) registered in `app.json`.
- `src/notifications/milestone-reminders.ts`: local notification schedule from `.todos.md` milestones (day before and due day, overdue now) and `.events.csv` events.
- Swift/Kotlin are not compiled in CI yet (no macOS/Android toolchain); Vitest checks model parity with `WidgetTodoSnapshot`, constants, plugin transforms and reminders (`ios-widget.test.ts`, `targets.test.ts`).

## 2026-11-05 — Mobile phase 3: screen controllers and dashboard tile presenters

- Quick capture (`QuickCaptureController`: todo, note, log, idea with `kh-idea` handoff, knowledge to `.kh/raw/`), `KanbanBoardController` (multi-file `.todos.md` incl. inbox, status/tag/milestone filters, move between files writing target first, milestone CRUD) and `TodoAnalyticsController` (velocity, tag distribution, milestone progress).
- `tile-controllers.ts`: pure presenters and mutators with an injected clock for every dashboard extension (todos, habit, timetracking, events, actionlog, timezones, readitlater, bookmarks, budget, stocks, consumption, data-collection, prompts, commands), tested against `buildDemoSeed()`. Bookmarks/budget/stocks/consumption/data-collection parsers are local copies of the `@kaihuman/ui` ones until they move into `@kaihuman/formats`.
- `IdeasScreenController`, `WikiScreenController` (`[[wikilinks]]`, backlinks, tags), `KnowledgeScreenController` and `FileEditorController` (tree, create/rename/delete, `.enc` via core `encrypt`/`decrypt` + `passwordStore`; React Native will need a `crypto.subtle` polyfill).
- All controllers are pure TypeScript with injectable file/clock ports; 89 mobile tests.

## 2026-11-05 — Mobile phase 2: `apps/mobile` workspace, adapters, deep links, auth controllers

- New `@kaihuman/mobile` package (pure TypeScript, tested under Vitest; Expo/React Native deps arrive with the screens in phase 3): theme tokens, `app.json` (scheme `kaihuman`).
- `MobileStorageAdapter`: pluggable secure/KV/SQLite drivers plus a widget mirror; falls back to memory when a driver is absent.
- `WidgetBridge`: writes `widget-todos.json` to the shared container, reloads timelines, and replays `pending-widget-mutations.json` toggles through `githubFileStore` (re-applied to current content so stale SHAs cannot clobber edits).
- `parseDeepLink` for all `kaihuman://` routes, `LoginScreenController` (`?client=mobile` OAuth URL, callback, PAT, demo mode) and `RepoSelectorController`.

## 2026-11-05 — Mobile phase 1: core storage adapter, widget sync, mobile OAuth

- `@kaihuman/core`: pluggable `CoreStorageAdapter` (`configureCoreStorage`, web adapter with in-memory fallback; IndexedDB now v2 with a `mutations` store), stores no longer touch `window`/`localStorage` directly, `authStore.handleCallbackUrl`, and an offline save queue in `githubFileStore`.
- `widget-sync.ts`: `buildWidgetTodoSnapshot` and `applyWidgetTodoToggle`, shared with the native widgets. Core now depends on `@kaihuman/formats`.
- `auth-worker`: `/login?client=mobile` redirects the callback to `kaihuman://auth/callback`.

## 2026-11-05 — Business dashboard redesign and shared business button styles

- Reuse audit: Business already shares the todo and action-log formats; its time entries (`.kh/business/time/*.jsonl`) stay separate from `*.timetracking.csv` by design (client, project and billing links). No shared EmptyState, stat or badge component exists, so `Card`, `Stat` and `StatusPill` stay. The duplication was ~15 copies of button classes and 4 of the input class: now `components/business/buttons.ts` (`PRIMARY`, `SECONDARY`, `PRIMARY_MD`, `SECONDARY_MD`, `BUTTON_SM`) and `FormField`'s `INPUT`.
- `/business` dashboard: first run (no clients) shows only a "Start by adding your first client" panel with the four-step flow (client → time → draft → issue and get paid) and one button. With clients: primary actions as buttons (Log time, New draft, New client, Add expense), a "Needs attention" list (overdue invoices, retainers, contract dates, drafts, unbilled time; each with its action; `lib/business/attention.ts`), the timer, "At a glance" figures with short explanations (VAT Soll/Ist, open, overdue), "Who owes me" only when something is open, and the pipeline with only non-empty stages. Empty cards are gone. Client names replace slugs. Page bottom padding so the demo bar no longer covers the last row. Screenshots in `doc/screenshots/business-dashboard/`.
- Business sub-page nav (`BusinessNav`, via `PageShell`'s `section` prop on the overview, clients, pipeline, invoices, expenses and shared pages) and a new `/business/invoices` page listing drafts, invoices and offers across clients.
- Theme: `--los-warning`, `--los-success` and `--los-fg-dim` were used but never defined, so warnings rendered in the normal text colour; they are now derived per theme in `packages/ui/src/LifeOS/styles.css`.
- Tests: `attention.test.ts`, `InvoicesPage.test.tsx`, updated and new cases in `BusinessPage.test.tsx` (onboarding, hidden empty sections, all caught up, nav, actions, VAT hint).

## 2026-11-05 — Business link in the default navbar

- The desktop navbar now includes Business by default once `.kh/business/business.yaml` exists (`defaultNavbar(businessEnabled)` in `navbar-items.ts`, `MainApp` prop `businessEnabled`, set by the Dashboard). Before that the entry existed only in the Dashboard magic menu and as an opt-in item in Settings. A customised navbar is unchanged. Without business set up the magic-menu entry still opens `/business`, which shows the enable callout. Test: `navbar-config.test.ts`.

## 2026-11-05 — Sync fixes, phase 2 (revalidate on resume, outbox, atomic moves)

- Fix 2: `GithubFileStore.syncNow()` reads the head (no-store) and stops when it is unchanged; otherwise it loads the tree of that commit, refreshes clean open files whose sha changed (blob by sha) and reconciles dirty ones through phase 1's `reconcile`. Concurrent calls share one run; it skips while a save or tree load is in flight. `installAutoSync` (core `sync/auto-sync.ts`, wired in console `main.tsx`) runs it on `visibilitychange → visible`, `focus`, `online` and every 90 s while visible, throttled to 2 s. `loadTree` records the head too.
- Views no longer use `if (!openFiles[p]) openFile(p)`: they call `ensureFresh(path)` (opens a missing file; reconciles an open one whose tree sha changed, once per tree sha). Kanban, TodoAnalytics, ActionLog, BoardOverview, GraphView, Dashboard read-it-later, Quick log/note/todo.
- Fix 5: the outbox is the IndexedDB `files` records marked dirty (no DB version bump). `flushOutbox()` restores them and saves each through `saveFile` (sha-checked, 409 → reconcile, never a force push); failures retry with backoff (2 s doubling, max 5 min). Runs at startup, on resume and online. `unsyncedCount` drives the new **UNSYNCED n** status-bar indicator.
- Fix 6: `renameFile` and the new `commitTransform(paths, transform, message)` (used by the Kanban move) are one `commitFiles` with `expectedHeadSha`, retried on `ConflictError`. The tree smart merge keeps a cached-only entry only when it is unpushed (`sha === ''`) or just committed (`pendingCommit`, was `pendingBinary`).
- In-memory GitHub service: `saveFile`/`deleteFile` advance the head. Tests: `sync-phase2.test.ts` (causes 2, 5, 6), `auto-sync.test.ts`, `UnsyncedIndicator.test.tsx`, editor test for remote content under a clean editor.
- Review fixes: a sync/`ensureFresh`/`commitTransform` run no longer reconciles against a listing older than a save (save-generation guard, saved tree sha kept, head not recorded when a path was skipped) or after a repo switch; edits typed during `commitTransform`/`renameFile` commits are replayed instead of overwritten; `deleteFile`/`renameFolder` clear dirty state so the outbox stops retrying removed paths; `commitTransform` makes no commit for an empty change set; the Kanban move re-finds the dragged todo by text and `createdAt` (`moveTodo.ts`) instead of a stale index.

## 2026-11-05 — Sync fixes, phase 1 (no blind overwrite, durable edits, no-store reads)

- Fix 1: `GithubFileStore.saveFile` no longer re-sends stale content on 409/422 ("user wins" removed). New `reconcile(path)` reads the remote copy (no-store), three-way merges it with the working copy's base, then saves with the remote sha or fills `fileConflicts`. `keep_local` only overrides the version the user saw. `upsertRepoFile` takes a merge function and retries on 409/422; the push config merges subscriptions; raw notes are created without a read.
- Merge: in-repo line diff3 in `packages/core/src/sync/`, plus a merger registry; structural todos, read-it-later and action-log merges live in `packages/formats/src/merge.ts` and are registered by the console at startup (core still does not import formats).
- Fix 3: IndexedDB file records keep `dirty` and `baseContent`; `openFile` merges instead of replacing a dirty copy. Editor autosave is a 3 s debounce (was 2 min) and flushes on `visibilitychange → hidden`, `pagehide` and unmount.
- Fix 4: `fetchRepoTree`'s ref read and by-path `getFileContent` bypass the HTTP cache.
- In-memory GitHub service: 409/422 on sha mismatch, blob history, stale-read mode. Tests: `sync.test.ts` (causes 1, 3, 4), `merge.test.ts` (core and formats), `sync-io.test.ts`, editor autosave tests.
- Review fixes: the editor reads its dirty flag back from `githubFileStore.dirtyFiles` after a save and on store updates (failed saves stay dirty and retry on hide; a still-dirty merge or IndexedDB-restored file is autosaved; a path switch saves the previous file). `saveFile` keeps the sha/base a concurrent reconcile set; `openFile` drops a read that raced a save (per-path save generation); a repo switch flushes pending cache writes (keyed by the repo they were made in) and resets dirty/conflict state; new `discardLocal(path)` used by the failed idea-create rollback; push setup treats only a 404 as first setup and refuses to write a config whose VAPID key changed under it. Phase 1 status noted in `doc/sync-analysis.md`.
- Phase 2 (resume revalidation, outbox, atomic moves) is still open; it will call `reconcile(path)`.

## 2026-11-05 — Sync analysis (docs only)

- New `doc/sync-analysis.md`: root causes of late cross-device sync and lost desktop edits in the console PWA (blind "user wins" 409 retry, no revalidation on resume, 2-min autosave + non-durable dirty flag, HTTP-cached reads, no outbox), with evidence, repro, fix design and test plan. No source changes.

## 2026-11-04 — Travel: read-only widget, separate trip editor

- `TravelWidget` is read-only in every mode: focus shows trips (sorted), trip and step fields, addresses, custom fields, website and "Open in Maps" links (http(s) only, new tab), and an EDIT button per trip.
- New `TravelEditForm` edits one trip on a local draft (trip fields, custom fields, steps with address/maps URL/custom fields, reorder, delete step, delete trip); SAVE writes, CANCEL discards. Opened via `MainApp` view mode `EDIT` + trip id. Shared step metadata moved to `TravelMeta.ts`.
- Edit tests moved to the form; new tests for read-only widget, maps links, Edit button, step address/custom fields, cancel.

## 2026-11-04 — Travel steps: address, maps link, custom fields (formats)

- Every `TravelStep` gets optional `address`, `mapsUrl` and `custom: CustomField[]` (missing → `[]`, old files still parse and round-trip). `updateStep` can patch them; new `mapsLink(step)` returns `mapsUrl` or a Google Maps search URL for `address`. Tests in `travel.test.ts`; spec v2 section added. No UI yet.

## 2026-11-04 — Travel file type (`.travel.json`)

- New yearly travel file `YYYY.travel.json` (`{version, currency, trips[]}`) in `@kaihuman/formats` (`travel.ts`): tolerant parse, pure mutators, trip/total cost, `nextTrip`. Step types: general, car (toll dates), rental, flight, train, hotel.
- `TravelWidget` (tile: next trip, countdown, totals; focus: edit trips, custom fields, steps) and `TravelAddForm`; wired into layout store, `MainApp`, `Dashboard`, `NewFileWizard`, `kb-skills`.
- Review fixes: empty `.travel.json` now renders the widget; cost field no longer resets while typing decimals or when cleared (regression test).

## 2026-11-04 — Business enable and writes without the workflow scope

- Enabling business failed with `404 Not Found` on `git/trees`: sign-in requests only the `repo` scope, and GitHub refuses a tree touching `.github/workflows/` without `workflow`. `commitFiles` (core) now retries once without workflow files on 404/403 and returns them in `skipped`; `enableBusiness` returns them with content and `/business/enable` shows the workflow to add by hand; `writeBusiness` keeps them out of the local mirror. Ruling W1 in `doc/business.md`. Regression tests in core and console.

## 2026-11-04 — Faster 10 MB base64 test in core

- `commit-files.test.ts`: the 10 MB round-trip test built and checked bytes with `Uint8Array.from(fn)` / `.every()` (~4 s) and timed out on busy CI runners. Plain loops (~0.7 s) and a 30 s timeout.

## 2026-11-04 — Easier to find colour and priority controls

- `FileColorPicker` shows a palette icon when no colour is set; unset `PriorityBadge` stays faintly visible instead of hidden until hover.

## 2026-11-04 — Stream tab, file colours, item priority, extension todo list

- Console bottom bar: "Board" is now "Stream" and opens `/stream` (stream view). `/streams` and `/board` still work.
- Per-file colour picker (10 colours) in stream tiles and the kanban file filter; stream tile border and kanban card border use it.
- `PriorityBadge` (`!`/`!!`/`!!!`) on stream items and kanban cards; click cycles priority. Streams with higher-priority open items sort first.
- Browser extension side panel: "Todos" flat list of open and in-progress todos from all `.todos.md` files, sorted by priority, then oldest created, then in-progress first. Shows file colour, priority, status and stream; actions start, back to open, done, reject, cycle priority (`GET_OPEN_TODOS`, `UPDATE_TODO`).

## 2026-11-04 — Todos: file colour and item priority

- `@kaihuman/formats` `todos.ts`: optional `color:` in the `.todos.md` frontmatter (`TODO_COLORS`, `TodoColor`, `TODO_COLOR_HEX`, `setTodoColor`; unknown values parse to undefined, frontmatter still omitted when empty) and inline item priority tokens `^high` / `^super-high` / `^ultra-high` (`TodoPriority`, `PRIORITY_RANK`, `PRIORITY_LABELS`, `setTodoPriority`, `cyclePriority`, `maxPriorityRank`). Unknown `^word` stays in the text. Round-trip tests added.

## 2026-11-04 — Streams view on the board

- New `StreamsBoard` (`packages/ui`): one tile per `.todos.md` in a 4-column grid, an always-visible add input (Enter adds on top), colour-coded rows, hover buttons for in progress / done / rejected / backlog, drag to reorder within a tile (`moveTodo`). Header toggles KANBAN | STREAMS, ACTIVE | CLOSED and MOST ITEMS | NEWEST; scope and search apply. Route `/streams` in the console; `KanbanBoard` takes `view`.
- Pure helpers `streamItems`, `sortStreams`, `actionsFor` are unit-tested.

## 2026-11-03 — Business, phase 6: e-invoices (XRechnung UBL, CII/ZUGFeRD)

- `@kaihuman/formats` business: `xml.ts` (small builder, escaping, illegal control characters stripped) and `xrechnung.ts` with `toUbl(e)` (XRechnung 3.0 UBL 2.1, `Invoice` for 380, `CreditNote` for 381 with the preceding invoice in BG-3), `toCii(e, { guideline: 'xrechnung' | 'en16931' })` (UN/CEFACT CII D16B; `en16931` is the ZUGFeRD / Factur-X EN 16931 profile), `electronicAddress` (explicit `SCHEME:value`, e-mail → `EM`, Leitweg-ID → `0204`) and `xrechnungGaps` (buyer reference, seller contact with phone and e-mail, electronic addresses, E without reason). Mapping: SEPA `58` with IBAN/BIC/reference, credit notes without payment get code `1` and a refund note (BT-20), AE with `VATEX-EU-AE`, E with the § 19 reason, O without rate, service period, delivery date, UN/ECE units. Amounts are the strings of `toEn16931`, so rounding is that of `computeTotals`.
- Golden files `packages/formats/fixtures/business/einvoice/` (invoice, reverse charge, small business, credit note; UBL and CII) equal the serialiser output (`UPDATE_GOLDEN=1` rewrites them); CI job `einvoice` checks them with the KoSIT validator 1.6.3 and the XRechnung 3.0.2 configuration (2026-08-31), sha256-pinned and cached.
- Console client page: `XML` column (`XML` / muted `XML missing`), **Download XRechnung (UBL)** (`<number>.xrechnung.xml`) and **Download CII** (`<number>.cii.xml`) on invoices and credit notes, generated in the browser, with `XRechnung incomplete: …` when data is missing, and `No e-invoice: …` on the row instead of a crash when the document cannot be mapped. `InvoiceRow.xml`.
- `doc/business.md`: e-invoice section and how an external generator embeds the CII as `factur-x.xml` into a PDF/A-3 for ZUGFeRD. No business-check or skill change, so `BUSINESS_TOOLS_VERSION` stays.

## 2026-11-03 — Business: loader survives uncomputable totals

- `loadBusinessRepo` no longer throws when an issued file's lines overflow the amount range in `computeTotals`; it reports a `totals` error for that file and loads the rest (regression test in `repo.test.ts`).

## 2026-11-03 — Business, phase 5b part B: kb-mcp business tools

- `apps/kb-mcp` gets business tools (`src/business-tools.ts`, `src/business.ts`) on top of `@kaihuman/formats/business`; status, VAT, reminders and the check come from the library. Read: `business_clients`, `business_client`, `business_open_invoices` (every `client` input takes the slug or the name, case-insensitive), `business_vat_summary`, `business_reminders`, `business_check` (works without a profile; says the frozen-file rule is not checked). Write: `business_create_draft`, `business_update_draft` (replaces the whole draft), `business_add_time`, `business_add_todo`, `business_add_log`, `business_add_expense` (no receipt). Writes return `{ paths, id?, git }`.
- Guard: every write path must classify as draft, time, expense, todos or log; deletions, binary content and all other paths are refused, so the server never issues, numbers or deletes. Symlinks in `.kh/business` are skipped on read and refused on write. Business data is always at `.kh/business`, even with the legacy `.lifeos`. Business writes share the ideas queue and `--git` sync (commit message `business: …`).
- Docs: `apps/kb-mcp/README.md`, `doc/business.md`, `doc/features.md`. The `kh-business` skill prefers the `business_*` tools when available. `BUSINESS_TOOLS_VERSION` is `1.4.0`, so `syncKB` refreshes the skill in existing repos. With part A (#166) merged, phase 5b is ticked in the roadmap.

## 2026-11-03 — Business, phase 5b part A: client targets in the extension and desktop palette

- Shared palette (`packages/palette/src/business.ts`): `loadBusinessCapture(port, consoleUrl)` reads `READ_BUSINESS_CONTEXT` once per palette open (in the background) and, when `.kh/business/business.yaml` exists, turns `todo <client>: text`, `log <client>: text`, `timer <client>[/project]` and `stop timer` into one row under **Business**, listed first (`PaletteHandlers.loadCapture`, wired in `portHandlers`, so the extension's in-page and start-page palettes and the desktop palette all get it). Parsing is the console's `parseCapture` (exact slug or unique prefix). ⏎ reads the target file fresh (`READ_BUSINESS_FILE`), builds the change with the new formats `buildCapture` (the console's `addClientTodo` / `addClientLog` / `startTimer`) and writes it in one commit with the console's message (`WRITE_BUSINESS_FILE`, over the version read; a new file is never written over an existing one). `stop timer` opens the console's time form. Without business set up nothing changes.
- `@kaihuman/formats` business `actions/capture.ts`: `isCaptureContextPath` (profile, client, project, timer), `isCaptureWritePath` (client `todos.todos.md`, `log.actionlog.md`, `time/running.yaml`), `capturePath`, `buildCapture` (refuses a running timer read fresh).
- Backends: the extension's service worker (`fetchBusinessContext` in `palette-modes.ts`; `githubWriteFile` takes a commit message) and the desktop's Rust (`src-tauri/src/business.rs`, requests in `requests.rs`) answer the three requests and refuse any other path.
- Review fixes: a capture row that loads late moves the selection down with the selected row; each palette open drops the last lookup and ignores an older load, so another repository's clients never stay live; the extension puts a written business file into the start page's cache; both backends refuse a file GitHub sends without content (over 1 MB) instead of reading it as empty.

## 2026-11-02 — Business, phase 5a: money admin

- Final nits: a write left with nothing to change makes no commit; CSV text starting with `-` is guarded too; the Ist test for a credit note after full payment now goes through the netting path.
- Docs and version (phase 5a): `doc/business.md` documents expenses and receipts, the VAT summary (Soll, Ist, credit notes by issue date in both bases, input VAT by expense date), the CSV formats, the year export, retainers, contracts and the pipeline; `features.md` and `roadmap.md` (5a ticked; 5b and refund expenses stay open). The enable form has a `VAT basis` select (default Soll, `vat_basis: cash` written only for Ist). `BUSINESS_TOOLS_VERSION` is `1.3.0`. Upgrade note: from 1.3.0 an expense `receipt` and a contract `file` must be exactly `<id>.<ext>` (`<id>.pdf`), so records with other names show as load errors and fail the business check; rename the file and the field to the record's id. Known limits: the year export's paid and open amounts are those of the generation date, a monthly retainer anchored on day 28 to 31 bills a short period, no negative expenses.
- Binary files in commits: `githubService.commitFiles` takes `Record<string, string | Uint8Array | null>`; a `Uint8Array` is uploaded with `git.createBlob({ encoding: 'base64' })` (chunked encoding in `utils/base64.ts`, so 10 MB does not overflow the stack) and put in the tree by `sha`, text stays inline `content`. `gitBlobSha` hashes raw bytes (pinned against `git hash-object`). The demo service stores bytes (`getFileBytes` returns them). `githubFileStore.applyCommit` records the binary file's sha in the tree but drops any open text copy and the IndexedDB `files` entry; `writeBusiness` seeds `rememberRepoFile` for text only. `FileChanges` (formats `issue.ts`, re-exported by `lib/business/write.ts`) is widened to bytes; the existing text-only actions keep the new `TextChanges` type so their consumers stay `string`-typed.
- VAT and CSV in `@kaihuman/formats` business: `business.yaml` takes optional `vat_basis: accrual | cash` (missing = accrual/Soll; validator and `KEY_ORDER`). `vat.ts`: `periodRange` (`YYYY-MM`/`YYYY-Qn`/`YYYY`, throws `Invalid period: <p>`) and `vatSummary(repo, period)`: small-business → not applicable; accrual counts invoices by issue date; cash splits each in-period payment's share (capped at the invoice gross, payments on credit notes ignored) over the breakdown rows with half-up BigInt rounding, the completing payment taking the exact remainder; credit notes negative by issue date in both bases; input VAT = expenses' `vat` by date; `reverseChargeNet` from `AE` rows. `csv.ts`: `csvTable` (BOM, `;`, CRLF, quoting), `csvAmount` (`1234,56`), `expensesCsv`, `invoiceCsvRows(repo, year)` (paid/open from `deriveInvoiceStatus`, so credit notes reduce open) and `invoicesCsv` (credit notes `Rechnungskorrektur`, negative, never open), `paymentsCsv`, `vatCsv` (Soll/Ist, small-business rows `Kleinunternehmer` with zeros).
- Money admin actions in `@kaihuman/formats` business: `ATTACHMENT_MAX_BYTES` (10 MB), `RECEIPT_EXTENSIONS`, `CONTRACT_EXTENSIONS` and `expensePath`/`receiptPath`/`contractPath`/`contractFilePath`; the validators now take an expense `receipt` only as `<id>.<ext>` (lower-case allowed type) and a contract `file` only as `<id>.pdf`. `saveExpense` (receipt bytes in the same commit, `Receipts can be up to 10 MB.` / `Receipts must be PDF, JPG, PNG, WEBP or HEIC.` before anything else, extension lower-cased, an old receipt with another name deleted, a year change moves the YAML and refuses to strand a kept receipt) and `deleteExpense`; `saveContract` (`Contract files can be up to 10 MB.` / `Contract files must be PDF.`) and `deleteContract`; `setClientStage` (`business: <slug> → <stage>`, same stage refused with `<slug> is already <stage>.`). `reminders.ts`: `retentionEnd`, `nextRetainerDate` (via the now exported `addMonths`), `retainersDue` (window 14 days, overdue included, `hasDraft`), `contractDates`/`contractReminders` (moved from the console's `overview.ts`; notice now counts back from `renewal_date ?? end`, plus an `end` reminder, shown as `Contract ends` in the client timeline). Drafts carry `from_retainer` (set by `draftFromRetainer`, not accepted on issued documents); `issue()` takes the draft's `project` (passed by `buildIssueContext`) and, in the same commit, advances its `retainer.next_date` only while it still equals `from_retainer`, so a stale second draft never skips a period. The `kh-business` skill documents expenses, receipts, contract files, `from_retainer` and `vat_basis`. Review fixes: the loader reports and leaves out an expense whose `date` is not in its year folder, whose id differs from its file name, or whose id is taken; `retainersDue` lists active projects only; `setClientStage` (now taking the file text) and the retainer advance (`IssueContext.project` is `{ value, text }`, the console reads the text) edit only the one value with the new `editYaml` (yaml Document API), so comments, key order and quoting survive, and validate the result; `nextRetainerDate` keeps a month-end retainer on the month end; only invoices advance a retainer; saving without bytes refuses a new name with `Upload the receipt file.` / `Upload the contract file.`; the attachment-name error says to rename the file to match the expense or contract id.
- Expenses in the console (`/business/expenses`, `/new`, `/:id`, linked from Business): `ExpensesPage` lists a year newest first (year select, current and previous year always offered), opens a receipt in a tab opened inside the click and filled with a blob URL from `getFileBytes` (`lib/business/receipt.ts`, MIME by extension, URL revoked after 60 s or on failure), shows the VAT summary per month/quarter/year (`Soll (accrual)`/`Ist (cash)`, output VAT by rate, input VAT, reverse-charge net, `Payable` or `Refund`, or `No VAT: small-business regime (§19 UStG).`) and exports `expenses-<year>.csv` and `vat-<year>.csv` (12 months, 4 quarters, the year) through `downloadBlob(name, Blob)` (`lib/business/download.ts`, revokes its URL). `ExpenseFormPage` and `lib/business/expense-form.ts`: money typed as decimal text through `parseMoney`, VAT suggested from net × rate (half-up BigInt) until the user types one, gross read-only as net + VAT, client/project selects, category datalist (used categories plus the fixed list), receipt input whose size and type are checked on select with the formats messages, so a refused file never reaches `writeBusiness`; one `writeBusiness` call writes the YAML and the receipt bytes. Delete asks `This record must be kept until <date> (retention). Delete anyway?` while today ≤ `retentionEnd`, else a plain confirm; demo mode disables the form.
- Expense form fixes: a refused receipt no longer blocks saving (the file input is cleared, its error is an alert, the next submit saves without a receipt); `Remove receipt` on edit (the formats `saveExpense` already deletes the old file); delete confirm focuses `Keep it`; HEIC receipts are saved as a file instead of opening a blank tab; VAT suggestion uses the profile currency.
- Dashboard and contracts in the console: `businessDashboard.vat` now comes from `vatSummary` (`VatStat`: payable or not applicable, with the basis), so input VAT counts; `BusinessPage` labels the stats `VAT payable <period> (Soll|Ist)` (`VAT refund` when negative, one `No VAT: small-business regime (§19 UStG).` note for the small-business regime), adds a `Retainers due` card (14 days, `Create draft` link or `Draft ready` link to the draft) and words contract reminders as renews / notice deadline / ends. `ClientPage` contracts show the next reminder, `Open PDF` and `Edit`, plus `Add contract`. `ContractFormPage` (`/clients/:slug/contracts/new|:id`) and `lib/business/contract-form.ts` mirror the expense form: kind datalist, dates, notice days, a PDF checked on select (a refused file never blocks saving), `Remove file` / `Keep file` on edit, one `writeBusiness` call for YAML plus PDF, delete with the retention text (counted from the contract's end, else its start) and focus on `Keep it`, read-only in demo mode. `lib/business/receipt.ts` gained `openAttachment(target, { path, name })`, which `openReceipt` and the contract links share. Test: a saved `from=retainer` draft carries `from_retainer`.
- Year export for the Steuerberater: `@kaihuman/formats` business `year-export.ts` with `contractActiveIn` (start ≤ 31 Dec and no end or end ≥ 1 Jan), `yearExportPaths(repo, tree, year)` (`business.yaml`, `VERFAHRENSDOKUMENTATION.md`, the year's offers/invoices with PDF/XML/SHA-256, expenses with receipts, `payments/<year>.jsonl`, `time/<year>-*.jsonl`, the `client.yaml` of every client named by that year's documents, expenses or time, and their contracts active in the year with PDF; sorted, no drafts, links or events) and `yearExportSummaries(repo, year, generated?)` (`summary/invoices.csv` via `invoiceCsvRows`, `payments.csv`, `expenses.csv`, `vat.csv` with months/quarters/year, and `README.txt` with business, year, generation date, VAT basis or the §19 note, the contents and `Paid and open amounts as of <date>`). Console `lib/business/zip.ts`: `zipStore` (store method, in-repo table CRC-32 checked against `zlib.crc32`, UTF-8 flag bit 11, local DOS time from `modified`, default 1980-01-01 00:00, `Zip too large.` past 65535 entries or 4 GiB, no ZIP64). `lib/business/year-export.ts`: `buildYearExport(target, repo, year, onProgress)` takes the head sha once, lists the tree of that commit, reads every path there with `getFileBytes` at most 4 at a time (a failure stops the queue and rejects `Could not read <path>.`, so no partial zip), adds the summaries and `SHA256SUMS` (`<sha256>  <path>`, LF, sorted, WebCrypto) and zips with paths relative to `.kh/business/`. `ExpensesPage` gets a `Year export` panel for the selected year: `Export year for Steuerberater…` (disabled while running), progress `Reading <n> of <total> files…` in an `<output>` live region, errors as alerts, download `business-<year>.zip`; allowed in demo mode, which only reads. Review fixes: after a failed read the other reads stay silent (no late progress, no new reads) and the page ignores progress from a run that has ended; the year select also offers years of issued documents, payments and time entries; `githubService.fetchCommitTree(owner, repo, sha)` (real and demo) returns the recursive tree with GitHub's `truncated` flag, and a truncated tree refuses the export with `The repository is too large to export in one go.`; the docstring says raw files come from the head commit while summaries and the client/contract choice come from the loaded repo state.
- Pipeline board in the console (`/business/pipeline`, `Open board` link in the Business pipeline card): `PipelinePage` shows Lead, Contacted, Offer sent and Active with counts; Past and Lost sit behind `Show past and lost (n)`. Cards link to the client and show the open amount and last activity; `ClientSummary.lastActivity` is the newest non-future date of the client's timeline (the timeline builder is now shared as `clientTimeline`). Each card has a `Move <name> to…` select (no drag-and-drop); a move runs `setClientStage` on a fresh read of `client.yaml` inside `writeBusiness`, announces `<name> moved to <Stage>.` in an `<output>`, keeps focus on the card's select in its new column and shows failures as an alert with the card staying put. Demo mode has no selects.
- Final review fixes (rulings S4–S6): Ist VAT nets each credit note into the invoice it corrects (effective gross and per-row VAT) and shares payments against that, a credit note counting negative on its issue date only for VAT already taxed beyond the new gross (Soll unchanged; `doc/business.md` Ist bullet rewritten). `writeBusiness` adds the business tool files to the commit when `.tools/version` is missing or not `BUSINESS_TOOLS_VERSION` (shared `businessToolUpgrade` with `syncKB`; a builder's own change to a tool path wins) and drops deletions of paths absent from the fresh tree. The loader and check report an expense `receipt` or contract `file` that is not in the tree (`<field>: <name> is not in the repository`, record kept) and leave out a contract whose `client` differs from its folder, whose id differs from its file name or is taken. `githubService.getBlobBytes(owner, repo, sha)` (real and demo) reads a blob in one request; the year export uses it with the head tree's shas and updates its live progress text in 10% steps. Pipeline cards commit only on a `Move` button (`aria-label` `Move <name>`), not on select change. Client contracts: `Open PDF for <title>`, `Edit <title>`. CSV text fields starting with `=`, `+`, `@`, tab or CR get a leading `'`.

## 2026-11-02 — Business, phase 4: share links

- Share crypto in `@kaihuman/formats/share` (`src/share/crypto.ts`, dependency-free, `globalThis.crypto`): `b64urlEncode`/`b64urlDecode` (decode throws on invalid characters), `newShareKey` (32 bytes, 43 chars), `newShareToken` (16 bytes, 22 chars), `encryptShareBlob`/`decryptShareBlob` (AES-GCM 256, blob = 12-byte IV + ciphertext+tag, auth failure throws `Wrong key or damaged file`), `shareUrl`/`parseShareUrl` (`<host>/d/<token>#<key>`). `decryptShareBlob` is self-contained (own base64url decode) because the landing page inlines it with `.toString()`; a test recreates it with `new Function` and decrypts.
- New Cloudflare Worker `apps/share-worker` (`kaihuman-share`, `docs.kaihuman.com`, D1 `DB` + R2 `FILES` in the EU, migration `migrations/0001_init.sql` with `files` and `events`): stores only ciphertext under `<github id>/<token>`. `authUser` checks the `Authorization: Bearer` GitHub token against `api.github.com/user` (401 `Sign in to kaihuman again.`, other failures 502 `GitHub is not reachable.`) and caches `sha256(token) → id` for 5 minutes and refused tokens for 60 s in memory (both bounded); CORS for `/api/*` allows only `CONSOLE_ORIGINS`. Files API: `POST /api/files` (headers `X-KH-Kind` pdf/xml, `X-KH-Label` `[A-Za-z0-9_.-]{1,80}`, `X-KH-Business` percent-encoded 1–120 chars, optional `X-KH-Expires` real `YYYY-MM-DD`; a numeric `Content-Length` is required (411), checked against `MAX_BYTES + 28` (413), rate and quota before the body is read, and the body stream is counted and cut off with 413 past the limit, quota `QUOTA_BYTES` inclusive else 413, 30 uploads per rolling hour else 429; 201 `{ token, size, created, expires }`), `GET /api/files` (own files newest first with download counts, `used`, `quota`) and `DELETE /api/files/:token` (sets `revoked_at`, deletes the R2 object, 404 for anyone else's token). All responses `no-store` + `no-referrer`, errors `{ error }`. Tests run against in-memory D1/R2 fakes (`src/testing/fakes.ts`, which implement exactly the statements in `src/db.ts`) and a test world with a movable clock (`src/testing/world.ts`).
- Share links open in the browser: `GET`/`HEAD /d/:token` (`landing.ts`) renders `<label> — shared via kaihuman` / `<business> shared <label> with you.` (HTML-escaped) with a Download button and a `mailto:` Report abuse link, reads only and records nothing (404 `This link does not exist.`, 410 `This link is no longer available.` when revoked or past the `expires_at` day in UTC). Its one inline script (per-response CSP nonce, label/kind embedded as script-safe JSON) reads the key from `location.hash`, fetches only `/d/<token>/blob`, decrypts with the inlined `decryptShareBlob` and saves `<label>.<kind>` via a Blob URL; any failure shows `This link is incomplete or the file is damaged.` `GET /d/:token/blob` (`download.ts`) serves the ciphertext and records one event (ULID id, `clientClass(ua)` = `bot`/`browser`/`other`, no UA or IP stored). `GET /api/events?since=` (own events, oldest first, max 500) and `DELETE /api/account` (R2 objects in batches of 1000, then events and files rows). A round-trip test decrypts a served blob with the function extracted from the page HTML; `apps/share-worker/README.md` documents the operator setup, local dev and disabling a link.
- `getFileBytes(owner, repo, path, { ref? })` on the real and demo GitHub services returns a file's raw bytes (binary-safe, unlike `getFileContent`): the real one takes the blob sha from the parent directory listing (`repos.getContent` at `ref`; the file itself would be refused over 1 MB), then `git.getBlob` (up to 100 MB) and decodes base64 with `atob` into a `Uint8Array`; a 404 becomes `Not found: <path>`. The demo service returns `TextEncoder` bytes. Tests in `packages/core/src/services/file-bytes.test.ts`.
- Share links in the console: `lib/business/share.ts` with `shareServiceUrl()` (localStorage `lifeos_share_url` when a valid `https://` URL, else `VITE_SHARE_URL`, else `https://docs.kaihuman.com`; `.env.prod` sets it), the consent flag `lifeos_share_consent_v1` (`hasShareConsent`/`acceptShareConsent`, storage errors swallowed), and `shareApi(baseUrl, token, fetch)` for the Worker (upload/list/revoke/events/deleteAccount; Bearer only, business name percent-encoded; a network failure is `ShareUnavailableError` `The share service is not reachable.`, a JSON `{ error }` is `ShareError` with its status). `createShareLink` reads the PDF at the head sha (`getFileBytes`), encrypts it with a fresh key, uploads it, then appends a `LinkRecord` to the new `LINKS_PATH` via `writeBusiness` (`business: share link for <number>`); an upload failure commits nothing and a failed commit revokes the upload again and reports `The link could not be saved in the repository and was removed again.` `revokeShareLink` revokes on the service (404 = already gone), then sets `revoked` on that line by id (`business: revoke share link for <doc>`). Tests inspect every request and assert the key is never sent. UI: `ShareConsent` (modal dialog, focus in and trapped, Escape cancels, focus restored) and `ShareActions` on each issued offer and invoice with a PDF on the client page: Share… → consent once → `Upload <number>.pdf (encrypted) to create a share link?` → link with Copy link (clipboard, else a selected read-only field); an active link shows `Online · link active`, Copy link and Revoke… with an inline confirm; disabled in demo mode with `Sharing is not available in demo mode.`; errors as `role="alert"`, double-submit guarded. Offers expire on their `valid_until` (unless it is already past); invoices have no expiry. `latestLink` is now exported from `overview.ts`. Review fixes: revoke refuses a link whose host is not the configured service (`This link was created on <host>. Switch the share service to <host> to revoke it.`, nothing sent or committed), so another service's 404 can't mark a live link revoked; the override counts only by its origin; the consent names a self-hosted service and says the GitHub sign-in goes to it (`customShareHost`); a worker token outside 22 base64url chars is revoked and refused before committing; an empty profile name falls back to the repo owner; focus moves to the confirm button (also right after the consent), the dialog's keys are handled on the document and a backdrop click keeps focus; a just-created link can be revoked before the page reloads.
- Shared files page `/business/shared` (`pages/SharedPage.tsx`, linked from the business page as "Shared files"): lists `api.list()` (label, kind, KB/MB size, created, expires, downloads, Active/Revoked/Expired, Revoke… with inline confirm), `Storage used: 12.3 MB of 500 MB`, a share-service URL field saved to `lifeos_share_url` with Reset, and "Delete all my shared files…" (inline confirm, `api.deleteAccount()`, then `revoked` on active link records of the configured service's origin only, in one commit; others stay and the page says how many). Revoke reuses `revokeShareLink` (host check, S8) when the repo has the link, else revokes on the service only. Without the consent the page shows only an "Enable sharing…" button (the consent dialog) and calls nothing; demo mode shows a note and calls nothing; an unreachable service shows `The share service is not reachable.` and the URL field keeps working. `lib/business/share-sync.ts`: `downloadEvents` (dedupe by event id, token to document through the link records, unknown tokens skipped, client class as `note`) and `syncDownloads` (polls `since` = newest `downloaded` event minus 10 minutes so late server commits are not missed, ids dedupe the overlap; one commit `business: <n> downloads`, none when nothing is new; at most 500 events per poll, the next sync continues from the newest stored). Sync runs once on open and on "Sync downloads"; the UI says counts are approximate. The credit-note issue page offers "Also revoke the share link of <invoice>" (checked by default, only with an active link, not in demo mode); the revoke runs after the issue succeeds and a failure only adds a notice.
- Phase 4 docs: `doc/business.md` gets a share links section (how it works, encryption, consent, expiry, revoke, downloads, limits, what the service stores, self-hosting; the operator must deploy `apps/share-worker`, and an `http://localhost` override is not accepted), `/business/shared` in the page table, features and roadmap (phase 4 ticked), README and CLAUDE.md list `share-worker`, the `kh-business` skill says agents never create share links, and the privacy policy has a share-links section (what is stored, EU R2 + D1, retention, abuse contact) with the “no server stores your content” bullet amended and the effective date set to 2 November 2026. `BUSINESS_TOOLS_VERSION` is `1.2.0`. The worker README's local-dev note now says the override takes only `https://` URLs (use `VITE_SHARE_URL` for localhost).
- Final review fixes: offer links write `expires` to `links.jsonl` as `<valid_until>T23:59:59Z` (S10, the worker's end-of-day UTC; the strict `validateLink` used to drop the date-only line); the worker answers a revoke of another user's token with 403 `This link belongs to another GitHub account.` instead of 404 (S11), so the console no longer records a revoke of a live file (only 404 means already gone); expired links can be revoked on `/business/shared` and on the client page (`ShareActions` `expired` prop: `Link expired`, Share… and Revoke…); `GET /api/files` returns each file's `business` and `/business/shared` shows a Business column; delete-all says records in other repositories are not updated; the default consent says the GitHub sign-in goes to the kaihuman share service (docs.kaihuman.com); `getFileBytes` walks the git trees from the ref's root tree (default branch without a ref) to the parent folder instead of the contents listing capped at 1000 entries (S12), and the demo service refuses a folder with `Path is not a file: dir`; the worker README uses `pnpm --filter @kaihuman/share-worker run deploy` (plain `deploy` is pnpm's built-in); migration `0002_events_token.sql` adds `events_token`; the landing module refuses to load unless the inlined source starts with `async function decryptShareBlob(` (`inlinableDecrypt`); `deleteUserRows` deletes events and files in one `db.batch` (added to `D1Database` and the fake, which rolls back on failure).

## 2026-11-02 — Business, phase 3: daily forms

- `commitFiles` (real and demo service) takes `null` to delete a path, an optional `expectedHeadSha` (mismatch or a 409/422 from `updateRef` throws the new `ConflictError`, exported from `@kaihuman/core`) and returns `{ commitSha, blobShas }`; new `getHeadSha`. `githubFileStore.applyCommit(changes, blobShas)` mirrors a commit into the tree, open files and the IndexedDB cache, and remembers deleted paths so a stale API tree cannot bring them back in `loadTree`. `@kaihuman/core` now has a vitest setup (`pnpm --filter @kaihuman/core test`).
- Running timer: `time/running.yaml` (`RunningTimer`, path kind `timer`, `TIMER_PATH`, `validateTimer`, `BusinessRepo.timer`; the check reports an unknown client or project as an error at that file) and pure actions `startTimer`, `timerToEntry` (start-day local date, 1 to 1440 minutes), `logTime` and `cancelTimer` in `@kaihuman/formats/business`. The `kh-business` skill documents the file.
- Console write layer `lib/business/write.ts`: `writeBusiness(target, build)` reads the head sha, the tree and the business files (sha-cached), runs a pure builder on that `Fresh` state, commits once with `expectedHeadSha`, rebuilds and retries once on `ConflictError`, then mirrors the commit into `githubFileStore` and the content cache. `writeErrorMessage` gives forms the conflict or `Saving failed` text.
- Log time and the shared timer in the console: `/business/time/new` (`pages/LogTimePage.tsx`, pure form logic in `lib/business/time-form.ts`: `entryFromForm` accepts `1.5`, `1,5`, `1:30`, `90m`, an empty note is a field error), `TimerCard` (start, running with a 30 s elapsed display, Stop… to the prefilled form, Cancel with an inline confirm) on `/business` and the client page, a "Log time" link on the client page, and Hours today / this week on the dashboard (`hoursSummary`, Monday-based). Stopping saves the entry and deletes `running.yaml` in one `writeBusiness` commit built from fresh state; success routes to the client page.
- Clients and projects in the console: `/clients/new` (`ClientFormPage`) and `/clients/:slug/projects/new` (`ProjectFormPage`) with required fields first and the rest in a labelled "More" group; pure form logic in `lib/business/client-form.ts` (`clientFromForm`, `projectFromForm`, string-based `parseMoney`: `1200`, `1200.50`, `1.200,50`, `12,5`; a bare `12,345` is refused as ambiguous; slug follows the name until edited). Pure actions `slugifyName`, `createClient`, `createProject`, `addClientTodo`, `addClientLog` in `@kaihuman/formats/business` (existing slug refused; todo and log lines go through `addTodoEntry` / `addActionLogEntry`); the ideas slug algorithm is now the shared `slugifyWords`. The client page gets a `QuickAdd` line input in the Todos and Action log cards and a "New project" link; `/clients` gets "New client".
- Payments and offer decisions: pure actions `recordPayment` (invoice must exist and be kind `invoice`; the year file comes from the payment date), `decideOffer` (appends an `accepted`/`declined` event; accepting moves `lead`/`contacted`/`offer-sent` clients to `active`; a superseded or already decided offer is refused), `offerToInvoiceDraft` and the single draft writer `saveDraft` (validates, writes `drafts/<id>.yaml`, refuses an already issued draft) in `@kaihuman/formats/business`; `EVENTS_PATH`. Console: `/business/payments/new?invoice=` (`PaymentFormPage`, `lib/business/payment-form.ts`: amount defaults to the open amount, date to today, inline overpayment confirm), "Record payment" links on open invoices (client page) and receivables, and Accepted / Declined / Convert to invoice buttons (`DocActions`) on undecided offers. Convert saves the draft and routes to `/business/drafts/<id>` (page arrives with the draft editor).
- Draft editor: pure builders `draftFromUnbilled` (one hourly or day-rate line per rated project, hours/days as 2-place half-up decimal strings from integer minutes, one zero-price `Time without rate — set a price` line for the rest, entries already in a draft are skipped, shared `defaultVat` (S at the profile rate, E at 0 for small business), `service_period` = entry date range, refuses when nothing is unbilled), `draftFromRetainer` (monthly period ends on the last day of `next_date`'s month, quarterly on the day before `next_date` + 3 months) and `deleteDraft` next to `saveDraft`. Console `/business/drafts/new?client=&kind=&from=&project=` and `/business/drafts/:id` (`DraftPage`, `LinesEditor` with live totals, `lib/business/draft-form.ts`): Save draft, Delete with an inline confirm, and Issue… (saves, then routes to `/business/drafts/<id>/issue`); Z/E/K/O are shown disabled under `de` regular. Links: drafts list and "New draft" on `/business`, "New invoice from unbilled time", "New offer" and "Invoice retainer" on the client page.
- Issue and credit notes: console `/business/drafts/:id/issue` (`IssuePage`) previews the number, client, editable issue date (default today, refused unless a real date), lines, net / VAT / gross, due date and legal notes from the loaded state; "Issue <number>" commits through `writeBusiness` with `issueFromFresh`, which rebuilds the `issue()` context from fresh state (`buildIssueContext` in `lib/business/issue-flow.ts`: series numbers of every year from the tree's paths, issued credit notes, the time files of the draft's entries, the client log) and refuses any change that would overwrite or delete a file under `invoices/` or `offers/` (`frozenClashes`). A number taken since the preview yields the next one; the notice (`businessNotice`, shown by `PageShell`) names the committed number, then the page routes to the client. `issue()` refusals show as messages with nothing written. Pure `creditNoteDraft` / `creditInvoice` in `@kaihuman/formats/business` (invoice lines, `corrects`, no time entries; refuses a fully credited invoice and a second credit note draft for it); "Credit note…" on each not fully credited invoice of the client page saves the draft and opens the editor. Review fixes: a number held only by a pdf, xml or sha256 counts as taken and blocks a write; the preview asks "Issue anyway?" for an out-of-order or more than 7 days future issue date and for a credit note above the uncredited rest of the invoice; the notice is tied to its page and cleared on the next navigation (`showNotice`, `noticeAfterRoute` on the router); one safe `isRealDate` in `lib/business/dates.ts` for the payment, draft and issue forms (no RangeError on month 13); "Credit note…" links to an existing credit note draft.
- Client targets in quick capture and the palette: pure `parseCapture(query, clients)` (`todo|log <client>: text`, `timer <client>[/project]`, `stop timer`; exact slug or unique prefix, ambiguous or unknown gives `null`) in `@kaihuman/formats/business`. Quick todo / Quick log get an optional "For client" select when business is enabled; with a client the line goes through `writeClientLine` (`addClientTodo` / `addClientLog` via `writeBusiness`) and a failure shows `writeErrorMessage` with the input kept; without one the inbox path is unchanged. The console `SearchModal` takes `businessClients` (client folder names from the tree, no file loads) and `onBusinessCapture`, shows one result (`Add todo for …`, `Log for …`, `Start timer for …`, `Stop timer (opens form)`; logic in `search-business.ts`), and `Dashboard` runs it with `runBusinessCapture` (stop routes to `/business/time/new?from=timer`) and a transient status line.
- Issued documents are read-only in the file browser: `isFrozenPath` / `frozenMessage` / `touchesFrozen` (`lib/business/guards.ts`, via `classifyBusinessPath`; issued yaml and offer/invoice pdf, xml, sha256, not contract PDFs). `FileViewer` shows the message and an `Open Business` link and opens `CodeMirrorEditor` with the new `readOnly` prop (no edits, no save button, no auto-save). `Dashboard` refuses change, delete, rename and move of such a file, and rename or delete of a folder containing one, with the same message; creating new files is unchanged.
- Business hours in the browser extension's start page and phase 3 docs: pure `businessToday(timeJsonl, timerYaml, today, now)` in `background/today.ts` (parsed with `parseJsonl`/`parseYaml` and the validators from `@kaihuman/formats/business`, which the extension build accepts) sums today's entries of the current month's file and adds a running timer's minutes from `max(started_at, local midnight)`, rounded down. The time files and `running.yaml` ride along in `isTodayPath`; `TodaySummary.business` is `null` without them and the "Doing" section then shows no line, otherwise `Business today: 2.5 h` with `· timer running for <client>`. Read-only. `doc/business.md` gets the phase-3 writing section, features and roadmap are updated, the `kh-business` skill notes the shared timer, and `BUSINESS_TOOLS_VERSION` is `1.1.0` so `syncKB` refreshes the tool files.
- Final review fixes: `convertOffer` also refuses a declined offer and one already invoiced by an issued invoice (`from_offer`), and the client page hides "Convert to invoice" then (convert appends no `accepted` event; JSDoc corrected); stopping a timer refuses when the running timer's `started_at` changed on another device; the log-time hours field takes `1:30` and `90m` (`inputMode="text"`) and lists only active projects (a prefilled one stays); the issue preview counts PDFs without a yaml in its number; `entryFromForm` uses `isRealDate`; the file browser refuses creating, renaming or moving to a new issued-document path; ideas writes are cached under the content's blob sha; tests pin `gitBlobSha('ä')` and make the read-only auto-save test fail without the gate.

## 2026-11-01 — Mobile app (iOS & Android): design spec and autonomous implementation plan

- Design for `@kaihuman/mobile` (`apps/mobile`, Option B: Expo + React Native) with full console feature parity and interactive iOS (SwiftUI WidgetKit + AppIntents) and Android (Jetpack Glance) Todo widgets: `doc/mobile.md`.
- 5-phase autonomous implementation plan (`doc/mobile-plan.md`) and Antigravity workspace orchestrator skill (`.agents/skills/mobile-orchestrator/SKILL.md`) so each phase runs in a fresh subagent context window with zero breaking changes to `apps/console`. No code yet.

## 2026-10-27 — Business, phase 2: console pages

- `loadBusinessRepo(files, treePaths?)` in `@kaihuman/formats/business` parses and validates every business file into typed records, client file lists, artifact paths and findings; one broken file never stops the rest. `checkBusinessRepo` now uses it and keeps only its cross-file rules. New path helpers `isBusinessPath`, `clientOfPath`, `Scope` and `inScope`.
- Console view models in `apps/console/src/lib/business/`: `invoiceRows`, `offerRows`, `clientSummaries`, `clientOverview` and `businessDashboard` (receivables, VAT of the month and quarter, unbilled time, contracts due, pipeline) plus `dates.ts` (`quarterOf`, `isoWeek`, `addDays`, `todayLocal`). All take `today` as a parameter. `deriveOfferStatus` now compares event times with `Date.parse`.
- Console `lib/repo-files.ts` is the generic sha-cached file loader (`loadRepoFiles`, extracted from `ideas-files.ts`, ideas unchanged). `lib/business/load.ts` selects the files to fetch (`businessTreeItems`: business data only, no meta, PDFs or receipts; `backlinkTreeItems`: capped wiki/ideas Markdown), and `useBusinessRepo` / `useBacklinkContents` give pages a `BusinessState` (`no-repo`, `loading`, `disabled`, `error`, `ready`). A test helper loads the fixture repo through `import.meta.glob`, so the console tsconfig no longer needs node types.
- "Enable business" page at `/business/enable` (`pages/BusinessEnablePage.tsx`, pure form logic in `lib/business/enable-form.ts`: `profileFromForm`, `fieldErrors`, `canSubmit`, `enableErrorMessage`). Grouped, labelled fields with inline errors, three required confirmations, blocked with an explanation on a public repo; sets up the knowledge base first when missing (two commits). `syncKB` now loads `business-setup` (and the bundled check) with a dynamic import only for repos with business data, and the bundled `business-check.mjs` is minified (300 kB to 146 kB).
- `/business` dashboard and `/clients` list (`pages/BusinessPage.tsx`, `pages/ClientsPage.tsx`) with small shared pieces in `components/business/` (`Stat`, `Card`, `StatusPill`, `ProblemsList`, `EnableCallout`, `PageShell`). Both handle no-repo, loading, disabled (enable call to action), error and ready states, and list broken files in a collapsible "N files have problems" list. New `business` navbar item (settings only, not in the default navbar) wired through `MainApp` and `Dashboard`.
- `/clients/:slug` one-page client overview (`pages/ClientPage.tsx`): header with contact links and stats, timeline (first 20, show all), offers, invoices, projects with budget use, time by week (last 8), todos and action log (read-only lists), contracts, notes and "Linked from" wiki/idea pages (`clientBacklinks` in `lib/business/backlinks.ts`, which skips code). An unknown slug shows "No client" with a link back to `/clients`; the problems list shows only this client's files and the profile.
- Kanban board, TodoAnalytics and ActionLogView get an All / Business / Personal `ScopeToggle` (remembered in `localStorage` as `kh:scope:board|analytics|actionlog`); their file lists go through `withBusinessFiles` (adds client todo/log files from the tree, filters by `inScope`) and client files are labelled by client slug via `fileLabel`. `BoardOverviewWidget` config gets `scope` (default `all`), with its config parsing moved to `board-overview-config.ts`.
- `[[client:slug]]` wiki links open the client page: `clientLinkSlug` in `wiki-links.ts` (valid client slugs only; `resolveWikilink` never resolves `client:` targets), `WikiAnchor` renders them as accent links to `/clients/<slug>` (invalid slugs show as unresolved), `WikiView` takes `onClientLink`, which `WikiPage` routes. Client backlinks reuse `clientLinkSlug`.
- Demo mode seeds a sample business under `.kh/business/` (`business(now)` in `packages/core/src/demo/seed.ts`, inline strings): Demo Studio in Berlin, three clients (active, offer-sent, lead), a project with budget, a contract ending in 40 days, client todos and action log, a paid and an overdue invoice, an offer, time, a payment, a `sent` event and a wiki page linking `[[client:northwind-labs]]`. Issue dates derive from `now`; numbering restarts per year, so January seeds pass too. `demo.test.ts` runs the real `checkBusinessRepo` on it. `doc/business.md` gets a Console section and a warning not to change `numbering` after issuing.
- Final review fixes: public repos get a warning on every business page, a client page shows load errors of its own files by path, the problems list counts files once and prints `path: message`, a new PDF in the tree updates "PDF present" without remount, backlinks show "Looking for links…" while loading, the enable page says when business is already on, a failed `business.yaml` fetch no longer also reports it as missing, `ScopeToggle` has a focus style and touch target, and `WikiAnchor` leaves modifier and middle clicks on client links to the browser.

## 2026-10-26 — Business, phase 1: formats and repo check

- `@kaihuman/formats` has a `business` module (`@kaihuman/formats/business`). It starts with exact decimals and money in integer minor units (half-up rounding, away from zero), ULIDs and client/project slugs.
- Strict YAML (1.2 core schema, unique keys, stable key order), JSONL helpers that survive hand edits (CRLF, blank lines, no final newline) and the field readers record validators are built on. Numbers where a decimal string is expected get a "quote it" error.
- Record types, key orders, validators (unknown keys, "quote it" for numeric decimals, credit-note/offer/minutes/gross rules) and path classification for `.kh/business/`, with a small valid fixture repo under `packages/formats/fixtures/business/repo`.
- Totals (`computeTotals`: line nets summed per VAT category and rate, then the rate applied) and jurisdiction rules (`jurisdictionFor`: `de` issue checks, legal notes and exemption reasons; `generic` checks nothing).
- Numbering (`nextNumber`, `findGaps`, per-year gap-free series; credit notes share the invoice series) and `issue`: a pure function that numbers a draft, freezes it into an issued document (seller, buyer, totals, due date, legal notes, retention) and returns every file change (new document, draft removed, time entries billed, client action log line) plus the commit message.
- Derived status (`deriveInvoiceStatus`, `deriveOfferStatus`: issued, sent, part-paid, paid, overdue, credited; overpayment gives `paid` with `open: 0` and `overpaid > 0`) and `toEn16931`, plain BT/BG-annotated invoice data that phase 6 turns into XRechnung XML.
- Repo check (`checkBusinessRepo`: classifies and validates every file under `.kh/business/`, number/year/totals/gap checks, reference checks, frozen issued files) and its CLI `runCheck`, bundled by Vite into one dependency-free `dist/business-check.mjs` for GitHub Actions. Without a usable base commit it validates the tree and skips the frozen-file rule.
- Console `enableBusiness` (private repo only, one commit) creates the `.kh/business/` skeleton, the `business-check` workflow, the bundled check and the `kh-business` agent skill; `syncKB` refreshes them when `BUSINESS_TOOLS_VERSION` changes, and only for repos with business data. `KB_SKILL_VERSION` is 1.9.0 and `CLAUDE.md` points to the skill. Reference: `doc/business.md`.
- Final review fixes: a fresh scaffold checks clean (data-folder `.gitkeep` files are meta); numbering patterns must give valid file names; the check now verifies `id` = file name, `retain_until`, number against the series pattern and year, kind against folder, `type_code` against kind, and `corrects` naming an invoice (also in `issue`, via `creditNoteNumbers`); `de` refuses E/K/O/Z lines on regular invoices until exemption notes exist; totals group rates by value ("19" = "19.0") and are documented as frozen; JSONL ignores a leading BOM; a zero-gross invoice is not "credited"; the workflow reads only and passes the base via `env`. A seam test issues an invoice, credit note and offer from the fixture repo and checks the commit.

## 2026-10-26 — Business: design spec

- Design for tracking a solo business in a private GitHub repo: clients, offers, invoices, payments, time, expenses, projects, contracts and a per-client overview page. Includes end-to-end encrypted, revocable share links for clients. Data lives in the Life OS repo under `.kh/business/` and works with the existing todos, action log, time, quick capture, wiki and agent. Spec: `docs/superpowers/specs/2026-10-26-business-design.md`. No code yet.

## 2026-10-20 — Browser extension: morning brief removed

- The AI-generated morning brief card is gone from the top of the start page. The worker no longer generates it, so it costs no model time. The focus line stays.

## 2026-10-15 — On-device AI: final review fixes

- Background model jobs now stop after 60 s, so a hung job can no longer block the queue. Precompute runs at most every 10 minutes after repo syncs as well as after work polls.
- The palette keeps one "Ask kaihuman" request in flight. Bookmark hints are asked for only when the palette opens, and are cached per page.
- Stream suggestions and "Find related" go through the worker's queue, with an 8 s limit.
- The On-device AI switches fully gate their features, including cached labels, mutes and TL;DRs. The settings show which models the service worker itself can reach (`AI_AVAILABILITY`).
- Still to check by hand in Chrome 155: whether the service worker exposes `Translator`, `LanguageDetector` and `Summarizer`. If not, the settings show them as unavailable, and an offscreen document would be the follow-up.

## 2026-10-15 — On-device AI, phases 2–6: saving, new tab cards, side panel, palette, tabs

- **Capture box (Auto):** the start page capture box files a note, todo (file, milestone, tags), log entry or event on its own, with a preview; Tab cycles the alternatives. Answers within 4 s, else a note. Only the latest text is classified (`ai/capture.ts`, `ADD_EVENT`, `ADD_TODO` with path/tags).
- **Bookmarks and duplicates:** "Bookmark this page" comes prefilled with a tidied title, tags from existing tags and a prod/int/dev guess (`BOOKMARK_DRAFT`). Exact duplicates (bookmark, read later, stream) show at once without the model (`BOOKMARK_DUPLICATES`), near duplicates after the model confirms them.
- **Saving:** read-later items get a TL;DR, tags and read time. Knowledge base captures get key points, a type (snippet, decision, how-to, reference, idea), quoted and deduped tags, and alt text for up to 3 images. Saves never wait more than 8 s for the model (`ai/enrich.ts`).
- **New tab:**
  - "Likely next" bookmarks: frecency boosted by active streams, re-ranked by the model.
  - Read later for today: three items, each with a reason, plus "Archive?" for unread items older than 60 days.
  - A focus line and a morning brief (once per day after 05:00).
  - A braindump digest that groups up to 30 braindumps into themes, each offering "Make a todo" or "Make an idea".
  - All computed in the background (`ai/rank.ts`, `ai/brief.ts`, `ai/digest.ts`, `ai/context.ts`). An open page never reorders.
- **Side panel:**
  - Suggestions say why.
  - "Find related" grows a stream from open tabs and inbox rows.
  - Inbox labels can be written in your own words, with filter chips; a muted label hides its rows from Waiting on you, the badge and the work card (`ai/labels.ts`).
  - A one-line TL;DR shows under waiting PRs and issues (`bodyText` for waiting searches only, `ai/tldr.ts`).
  - Standup and week review drafts can be saved to the action log (`ai/review.ts`).
- **Palette:**
  - `>t` translates on-device without a DeepL key, and after a DeepL failure.
  - "Summarize this page" and "Ask this page…" can save to the knowledge base.
  - An "Ask kaihuman" row turns 3+ words into a typed action with a preview. It never takes the selection from a listed row, and it is checked again before it runs (`ai/intent.ts`, `palette/ask.ts`).
  - `>n` searches braindumps and ideas by meaning.
- **Tabs:** "Tidy open tabs" (popup and palette) proposes up to 4 groups, one at a time. Each can be saved as a pinned-tab group or pinned to a stream; tabs close only on "Close these tabs" (`ai/tidy.ts`).
- Settings → On-device AI has switches for each of these groups, the inbox label editor and an English ↔ German language pack download.
- Not yet checked by hand in Chrome 155:
  1. Real model answers, and how long they take.
  2. Whether the service worker exposes `Translator` and `LanguageDetector` (the tests stub them).
  3. Whether one click is enough user activation for both language-pack downloads.

## 2026-10-15 — On-device AI, phase 1: ranking without the model

- **Bookmarks:** "Recently used" ranks by frecency, `(1 + useCount) × 2^(−days since last use / 14)` (`background/ranking.ts`).
- **Inbox:** "Waiting on you" and "New activity" are ordered by urgency, then newest first (`urgencyOf` in `work/inbox.ts`). The order is: failing CI, then a review request older than 24 h, then changes requested, then a fresh review request, then ready to merge, then assigned, then threads. The start page work card follows the same order.
- **Doing and Trackers:** overdue todos come most overdue first, and in-progress todos by milestone due date. Habits with a streak at risk come first.
- **Resurface:** a new section shows up to 2 seed or exploring ideas that have been idle for 30 days. A click opens `>id` in the palette.

## 2026-10-15 — On-device AI, phase 0: shared AI layer

- `apps/browser-extension/src/background/ai/`: one model queue (interactive before background), `promptJson` with schema, validation and timeouts, Summarizer, Translator and Language Detector wrappers, and an `aiCache` with TTL and a 500-entry cap. Stream suggestions run on it unchanged.
- AI settings (`aiSettings`: new tab, saving, side panel, palette and tabs switches) under **On-device AI** in the side panel settings, and a background precompute pipeline: an hourly `ai` alarm, after each repo sync, and after work polls at most every 10 minutes.

## 2026-10-15 — On-device AI features: design

- **Design for 21 on-device AI features** in the browser extension (`doc/ai-features.md`): a shared AI layer (one model queue, a cache, precomputing in the worker), ranking rules for the new tab page, enrichment at save time, side panel triage, palette actions and tidying tabs, in six phases with parallel lanes. Approved with everything in one PR; implementation plan in 22 tasks with parallel lanes per phase: `doc/ai-features-plan.md`. Nothing is built yet.

## 2026-10-15 — Work streams: stream and label suggestions from Chrome's on-device model

- **Suggestions** (`background/work/suggest.ts`): Chrome's built-in model (the Prompt API, Gemini Nano) picks the stream an item belongs to and up to three labels, or names a new stream when none fits. The answer is held to a JSON schema whose stream list is the user's streams plus `(new stream)`, and is checked again before use: an unknown stream, an unnamed new stream or broken JSON counts as no answer. Each item gets a fresh session, so earlier items cannot sway it. Without the model (unsupported device, not downloaded, or an error) the pick falls back to the stream that holds most of the item's repository; with neither, the old behaviour stands.
- **Where they show**: the This-tab card preselects the suggested stream and labels (marked **Suggested**, or a new stream with its name filled in), and the user's own pick wins; every inbox row gets a one-click **→ stream** line (`sidepanel/useSuggestion.ts`, one question to the model at a time, answers cached per stream list).
- **Filing**: `Alt+Shift+P` files into the suggested stream, creating it when the model names a new one (setting, on by default), and the right-click menu has a **Suggested stream** entry. New Waiting-on-you items can be filed on their own while the panel is open (setting, off by default, since filed items leave the inbox and the badge count); each item is filed once, so one taken back out stays in the inbox (`workAutoFiled`).
- **Settings → Suggestions**: the model's state, a **Download the model** button with progress (Chrome only starts the download from a click), and both filing switches.
- Not yet checked by hand in Chrome 155: the model's answers on real streams, the download, and whether the service worker can run the model (if it cannot, the shortcut and the menu use the repository rule).

## 2026-10-14 — Open the work side panel with a shortcut or from the command palette

- **`Alt+Shift+W`** (`open-work-panel` in `manifest.ts`) opens the work panel in the current window; it can be changed at chrome://extensions/shortcuts. The worker opens the panel straight from the command, since `sidePanel.open` only works while Chrome counts the key press as the user's (`background/work/side-panel.ts`).
- **Open work panel** in the command palette, on any page and on the start page (`src/palette/work-panel.ts`). The palette sends `OPEN_WORK_PANEL`; the worker handles it first and without awaiting, and opens the panel in the palette's window. A refusal shows in the palette.
- Not yet checked by hand in Chrome: that the palette's ⏎ still counts as the user's action when the message reaches the worker.

## 2026-10-14 — Work side panel: everything in place, no dialogs, and a cleaner layout

- **Fix: a new stream from the panel did nothing.** Chrome side panels block `window.prompt` and `window.confirm`: the panel dimmed to grey and the call returned nothing, so **New stream…** never created a stream. Every dialog is now inline (`src/sidepanel/controls.tsx`): the stream name is typed in the This-tab card, the inbox pin menu and under **Streams**; labels are edited in the item's row; deleting a stream with items asks in place (**Delete stream** / **Keep**). The tests fail if any panel code calls `prompt` or `confirm`.
- **Redesign** on the start page's palette and Noto Sans Mono (`src/sidepanel/sidepanel.css`): a sticky header with refresh and a settings toggle (the work token form opens under it), a This-tab card with the streams as choices, and a colour rail on every row: red for failing CI, conflicts or changes requested, amber for pending CI or a requested review, green for approved or green CI (`toneOf` in `StatusChips.tsx`). Merged and closed items show their state and go quiet.
- **Long titles**: item, inbox and tab titles are cut at two lines and shown whole on hover; stream names, labels and stream choices are cut with an ellipsis, so nothing widens the panel. Counts are kept apart from titles, so a long name never hides them.
- **Tidier rows**: ✓ stays on the row; move, labels and remove sit behind ⋯ in the row; rename, reorder and delete sit behind ⋯ on the stream. The label filter is a row of choices, and an item can be dropped anywhere on a stream.

## 2026-10-14 — Work streams: side panel, inbox and pinned streams in the browser extension

- **Streams format** `.kh/browser.streams.json` in `@kaihuman/formats` (`streams.ts`): item refs and URL normalisation (one PR, many URL spellings), parse/serialize that keeps unknown entries, pure idempotent operations and a strict 14-day prune of done items.
- **Background work cycle** (`apps/browser-extension/src/background/work/`): streams store with a write queue that survives restarts, one GraphQL query for inbox searches and pinned item status, participating notifications with conditional polling, inbox rows with dismissals, auto-done for merged or closed items, polling with backoff, a snapshot and the toolbar badge.
- **Side panel** (`sidepanel.html`, `src/sidepanel/`): Waiting on you and New activity inbox, My open PRs, streams with labels, moves, rename, reorder and done items, status chips for CI and review, problem banners (sign-in, org access) and the optional work token.
- **Pinning**: `Alt+Shift+P` (`pin-current-tab`), right-click **Pin to stream ▸**, and the This-tab bar in the panel.
- **Start page**: a work summary card (`WorkCard.tsx`) that opens the side panel; manifest gets the `sidePanel` permission.
- Docs: `doc/work-streams.md` (status and decisions made while building), `doc/features.md`, `packages/docspack/docs/40-browser-extension.md`.
- **Fixes from the final review**: changes show in the panel and the start page card at once (the unsaved queue is applied on top of the cached file, `background/work/pending.ts`); route fragments are kept so Gmail threads (`#inbox/<id>`) stay separate items, plain anchors are still dropped; opening a notification marks it read and ✕ removes it from the snapshot, serialized with the poll cycle; the `work` alarm is created only when missing and the keep-alive alarm also runs the time-gated cycle; the popup has **Open work panel** and the start page card stays with **Nothing waiting — open work panel**; the panel opens synchronously in the click; the palette shortcut no longer hides the badge count; a pin from a stale menu entry goes to the default stream; a rename is kept on blur; the panel reconnects its port after a worker restart; a GraphQL `RATE_LIMITED` pauses until the reset; a 401 with a work token points at Settings; a flush whose ops change nothing makes no commit; a done tab shows **Done in <stream>** with **Undo**.
- Not yet checked by hand: (1) pin a GitHub PR, a Slack thread and a Claude session, and see all three in the panel and in `.kh/browser.streams.json` after one commit; (2) merge or close the pinned PR and see it under Done within 5 minutes (1 with the panel open); (3) get a review requested and see it under Waiting on you within 2 minutes, with ✕ removing it from github.com/notifications; (4) `Alt+Shift+P` pins to the last stream and right-click **Pin to stream ▸** lists the streams; (5) the employer org's PRs appear, or the org banner shows, and they appear once a work token is set. This needs a real account and could not be done from the cloud container.

## 2026-10-14 — Work streams: design

- **Design for one overview of parallel work** in the browser extension (`doc/work-streams.md`):
  a side panel with pinned **streams** (any tab, Slack threads included) and labels, an automatic
  **inbox** from GitHub notifications and searches, **My open PRs**, a start-page card and a
  toolbar badge. Streams are stored in `.kh/browser.streams.json`; nothing is built yet.
- Research in the same file: the `repo` OAuth token already reaches all repos (org OAuth
  restrictions and SSO are the limits), the Notifications API is the feed, and Slack comes in by
  pinning because its API has no activity feed.
- Implementation plan in 14 test-first tasks: `doc/work-streams-plan.md`.

## 2026-10-13 — Knowledge base set-up in one commit, from `/knowledge` or `/ideas`

- **Set-up and skill updates are one commit** (`syncKB` in `apps/console/src/lib/github-kb.ts`,
  `githubService.commitFiles` via the Git Trees API). Before, every file was its own commit and
  `.kh/.skill-version` came first, so a set-up that stopped halfway looked finished: the repo kept
  the `/kb-*` commands but never got `.claude/skills/kh-ideas/`, `CLAUDE.md` or `AGENTS.md`.
- **A half-finished set-up is completed** on the next visit to `/knowledge` or `/ideas`: missing
  files are created from one tree read, outdated skills are rewritten, and the user's notes, log
  and schema are never overwritten.
- **`/ideas` sets the repo up in place** ("Set up agent skills") instead of sending the user to
  `/knowledge`. Both pages show why a set-up failed; a failed set-up writes nothing.

## 2026-10-13 — Ideas: agent instructions merged into CLAUDE.md and AGENTS.md

- **kaihuman's text in `CLAUDE.md` and `AGENTS.md` is now one marked section**
  (`<!-- kaihuman:start … -->` … `<!-- kaihuman:end -->`). Setup and every skill update create a
  missing file, append the section to a file the user wrote, or replace only the section; the
  user's own text stays. A file an older version wrote in full is replaced. The **Overwrite / Keep
  existing** question on `/knowledge` is gone, because nothing is overwritten any more. This also
  fixes the skill update from earlier today overwriting a hand-written `AGENTS.md`.
- `.kh/.skill-version` is written last, so an update that fails halfway runs again.
- **`/ideas` keeps the skills current** (`refreshInstalledSkills`) when they are installed, and
  links to `/knowledge` when they are not. It never sets a repository up by itself.
- **Committing ideas to the default branch:** the section and the `kh-ideas` skill tell an agent to
  ask the user, once per session, whether it may commit idea changes straight to the default branch,
  where the kaihuman apps read them. If not, or if the push is refused, the change stays on the
  agent's branch and it says that a merge is needed.
- The skill says that a repository with a `.kh/` folder is the data repo, so an agent there edits
  `.kh/ideas/` in place instead of looking for the CLI.

## 2026-10-13 — Ideas: one file per idea, shared by every agent

Built from `doc/ideas.md`, with the decisions recorded there (data repo only, six statuses,
newest-first log, agents may change the status).

- **Format** (`packages/formats/src/ideas.ts`): `.kh/ideas/<slug>.md` with frontmatter, a
  rewritten summary, an append-only newest-first log (`- YYYY-MM-DD HH:MM · <author> · <text>`),
  challenges and the user's braindump. Edits change only the part they own. `ideaActivity` grades
  ideas hot / warm / cool / dormant. `kh-idea` hand-off blocks bring ideas over from chat apps.
  `#` and `##` lines in braindump text become `###`, so they cannot end the section. A shared
  fixture (`packages/formats/fixtures/ideas/`) is read by the TypeScript and Rust tests.
- **Skill** `kh-ideas` (`packages/formats/skills/kh-ideas/SKILL.md`, Agent Skills format): where
  things go, noise rules, the commands, a direct-edit fallback and the hand-off block.
- **CLI**: `kaihuman idea`, `kaihuman ideas` (overview, `show`, `find`, `log`, `challenge`,
  `dump`, `summary`, `status`, `import`, `path`) and `kaihuman skills install` (to
  `~/.claude/skills/` and `~/.agents/skills/`). Writes are create-only or sha-checked; offline they
  queue in `spool/ideas/`. TUI key `i` lists ideas.
- **Console**: `/ideas` shows every idea as a card coloured by status, with a 12-week activity
  strip and an activity level, filters, sorts and inline log, challenge and status edits; it is in
  the default navbar. `/quick-idea` creates an idea or applies pasted hand-off blocks. The KB
  scaffold and skill update (`KB_SKILL_VERSION` 1.8.0) install the skill into `.agents/skills/`
  and `.claude/skills/` and write an `AGENTS.md` next to `CLAUDE.md`. Demo mode has five ideas.
- **kb-mcp**: eight `ideas_*` tools, and `--git` / `KB_GIT=1` to pull before and commit and push
  after each idea write, for Claude Desktop. The server is now bundled with `vite build`, so it can
  use `@kaihuman/formats`.
- **Palettes**: `>id` lists ideas, creates one, or logs on one with `<slug>: <text>` (`>i` stays
  IMDb; `id` is now a reserved prefix). The braindump window's ⌃I promotes a braindump to an
  idea. New requests `LIST_IDEAS` and `SAVE_IDEA`, path-checked on both backends.
- Docs: `doc/documentation.md`, `doc/features.md`, `doc/roadmap.md`, README and the docspack pages
  (file format, CLI, console, palettes, kb-mcp, knowledge base) with four new eval queries.

## 2026-10-13 — Ideas: study and proposal

- **New design doc `doc/ideas.md`.** It proposes one Markdown file per product idea in
  `.kh/ideas/<slug>.md` of the data repo, with a summary, a newest-first log, challenges and a
  braindump that only the user writes. All agents use one `kh-ideas` skill (Agent Skills format,
  in `.agents/skills/` and `.claude/skills/`) and a `kaihuman idea` / `kaihuman ideas` CLI. Chat apps
  hand ideas over with a pasted block, and Claude Desktop through new `kb-mcp` tools. Nothing is
  implemented yet.

## 2026-10-13 — docspack repo index and a leaner CLAUDE.md

- Root devDependency `docspack` bumped to `1.5.0`; `npx docspack agent install --recipe repo --hooks`
  added the docspack block to `CLAUDE.md`, the `docspack` and `docspack-repo` skills under
  `.claude/skills/`, and SessionStart hooks (`sync`, `index --repo`) in `.claude/settings.json`.
- New `scripts/docspack-nudge.mjs` (+ test): a PreToolUse hook that points broad greps/globs at
  `docspack recall`. It still has to be registered in `.claude/settings.json`.
- `CLAUDE.md` cut from ~2,260 to ~860 tokens: the generic guideline boilerplate is now a short
  rules list, and the stack/structure claims are corrected (the console is Preact + signals +
  Tailwind + cascivo, not React + Carbon + Zustand; there is no `apps/backend`/`apps/frontend`).

## 2026-10-10 — CI on every branch push

- **New workflow `.github/workflows/ci.yml`.** It runs on every push to a branch other than
  `main`: `pnpm install --frozen-lockfile`, `pnpm run build`, `pnpm run check` (lint and
  type-check) and `pnpm -r test`. A broken lockfile, like the missing `apps/auth-worker` importer,
  now fails on the branch instead of in the deploy on `main`.
- `apps/cli` is formatted with `cargo fmt`, because its `lint` script runs `cargo fmt --check`.

## 2026-10-09 — Sign-in worker in this repository

- **New app `apps/auth-worker`.** A Cloudflare Worker that does what the `/gh/*` routes of the
  external `api.mrs.urbanisierung.dev` service did: `GET /login` redirects to GitHub with
  `scope=repo`, and `GET /callback` exchanges the code and redirects to
  `APP_URL/?access_token=…`. The console code does not change.
  - It has no storage bindings and does not log the token, and its source is now public with the
    rest of the app, which backs the privacy policy's statement that tokens are not stored.
  - New: a `state` value in a short-lived `HttpOnly` cookie, checked on the callback, so another
    site cannot complete a login into an account of its choosing.
  - The redirects send `Cache-Control: no-store` and `Referrer-Policy: no-referrer`.
  - Dropped: the Slack ping on each login and the `/gh/test/*` routes (local development uses
    `wrangler dev` with its own OAuth app instead).
- `wrangler` is a root devDependency, and `workerd` is in `allowBuilds`.
- The README of the app describes the OAuth app, the secrets, the deploy, and local development.
- The worker runs at `auth.kaihuman.com`, and `apps/console/.env.prod` now points
  `VITE_GH_LOGIN` at `https://auth.kaihuman.com/login`.
- Fix: `pnpm-lock.yaml` gets an `apps/auth-worker: {}` importer. pnpm (12.4.1 and 12.10.1)
  does not write an entry for a new package without dependencies, but `--frozen-lockfile`
  requires one, so every CI `pnpm install` failed after the merge.

## 2026-10-09 — Downloadable CLI and desktop palette

- **The CLI binary is now `kaihuman`.** It was called `cli`. A `[[bin]]` target sets the name; the
  crate keeps its old name, so the config directory does not move.
  - clap reports `kaihuman`, and so do the capture messages.
  - `scripts/kh-capture` falls back to an existing `cli` install.
  - The docs and docspack say `kaihuman capture` and `kaihuman server`. The eval's expected chunk
    ids follow the renamed headings, and the top-3 hit rate stays at 95%.
- **`pnpm run package` in both apps** packs a release build into `release/`:
  - CLI: `kaihuman-<version>-<os>-<arch>.tar.gz` (binary, README, license).
  - Desktop palette: `kaihuman-palette-<version>-linux-<arch>.tar.gz` (both binaries, README,
    license, `install.sh`).
  - The new `install.sh` installs into `~/.local/bin` (or `$PREFIX`), names missing system
    libraries with packages for Fedora, Debian/Ubuntu and Arch, and warns when the directory is
    not on `PATH`.
- **New workflow `.github/workflows/release-binaries.yml`.** A tag `cli-v<version>` builds Linux
  x86_64 (Ubuntu 22.04) and macOS arm64 tarballs; `desktop-v<version>` builds Linux x86_64. Each
  build runs the tests first and checks the tag against `Cargo.toml`. A final job attaches the
  tarballs to a GitHub release.
- The root README has a Downloads section, and the CLI and desktop READMEs say how to install and
  release.

## 2026-10-09 — Browser extension: store zip and release workflow

- `apps/browser-extension/package.json` is now the single source of the version (1.0.1).
  Before, `package.json` said `0.0.0` and the manifest said `1.0.1`; `manifest.ts` now reads the
  version from `package.json`.
- `pnpm package` builds the extension and checks the built manifest with
  `scripts/release-checks.mjs`. It writes `release/kaihuman-extension-<version>.zip`, with
  `manifest.json` at the root and `.vite/` left out. The check refuses to package when:
  - the manifest version differs from `package.json`;
  - the version is one Chrome would reject;
  - the manifest has a `key`;
  - the manifest has `<all_urls>` host permissions;
  - a content script runs on every site.
- New workflow `.github/workflows/release-extension.yml`. A tag `extension-v<version>` runs the
  tests, builds the zip and attaches it to a GitHub release. A manual run keeps the zip as an
  artifact. Uploading to the store is still done by hand.
- Removed the unused Vite boilerplate `public/vite.svg`, which shipped in the build.

## 2026-10-09 — Demo banner and link previews

- **Demo banner** (`apps/console/src/components/DemoBanner.tsx`, mounted in `App.tsx`). In demo
  mode, a floating bar says that nothing is saved. It has two actions:
  - **Sign in with GitHub** leaves the demo, so demo data cannot mix with the real session, and
    then starts the GitHub login.
  - **Exit** leaves the demo and goes to `/login`.

  Every page sizes itself to the viewport, so the bar floats over the page rather than taking a
  row. On phones it sits above the bottom navigation and uses shorter text.
- **Link previews.**
  - The nextgen landing page's `Layout.astro` sets `og:*` and `twitter:card` tags and a canonical
    link for every page. `astro.config.mjs` now sets `site: 'https://kaihuman.com'`, so these URLs
    are absolute.
  - The console's `index.html` has a description and the same tags, since `/demo` links get
    shared.
  - Both use `og.png`, a 1200×630 card: the landing headline next to the product screenshot.

## 2026-10-09 — Extension: no standing access to websites; log files untracked

- **Narrower extension permissions.** Before, the store install warning read "read and change all
  your data on all websites". The changes:
  - `host_permissions` now lists only `api.github.com`, the two DeepL endpoints and the default
    status pages, instead of `<all_urls>`.
  - The always-on content script is split:
    - `src/content/console-bridge.ts` (the token handoff) runs only on `app.kaihuman.com`.
    - The palette and article extraction (`src/content/index.ts`) are injected through the CRXJS
      `?script` import when the user acts on a tab. The shortcut, the popup and the context menu
      grant `activeTab`.
  - New `ENSURE_PAGE_SCRIPT { tabId }`: the popup calls it before extracting an article.
  - `optional_host_permissions: ['<all_urls>']` is requested only when it is needed:
    - Status pages the user adds: `checkServices` reports `needsAccess`. Clicking the grey light
      on the start page asks for that origin and checks it again.
    - Image download for read-later saved from the popup. If this is refused, or when saving from
      the palette, images keep their remote links.
  - The extension README has a Permissions section, and the privacy policy is updated to match.
- **Log files.** The CLI wrote `error.log` into the working directory when saving a note failed.
  It now shows the error in the status line. `apps/cli/error.log` and `apps/console/dev-dist/` are
  no longer tracked, and `.gitignore` ignores `*.log`.

## 2026-10-09 — Pre-launch fixes: extension token bridge, no built-in repository, license, privacy policy

- **Security: the extension takes a GitHub token only from the console.** The content script runs
  on every page. Before, it forwarded any page's `data-kaihuman-auth` attribute or
  `kaihuman-auth-update` event to the worker, and the worker stored it. So any website could put
  its own token and repository in place, and read-later and knowledge captures went to that
  repository. Now the bridge runs only when `location.origin` is the console. The worker also
  checks `sender.url` (`isConsolePage` in `apps/browser-extension/src/console.ts`).
- **No built-in repository.** The extension, the desktop palette and the console search used to
  fall back to `kaihuman-hq/kaihuman` (before the rename, `lifosy/monorepo`) when no repository
  was picked. Now a missing repository counts as "not connected":
  - Extension: the worker reports *Not connected — open the kaihuman console and pick a
    repository* and writes nothing.
  - Desktop palette: `Settings::repo()` is an `Option`. Requests and braindumps fail with *No
    repository selected*, and `login` without a repository from the console asks for `--repo`.
  - Native-host repository sync: if neither side has a repository, the answer is an empty one,
    which the extension ignores. The first side that has a repository passes it to the other.
  - Console: `SearchModal` skips the GitHub content search.
- The extension's console messages say `kaihuman:` instead of `LifeOS Extension:`, and the popup
  title is `kaihuman`.
- **License:** `LICENSE` holds the GNU AGPL v3.0 text. The root `package.json` declares
  `AGPL-3.0-only`, and the README has a License section.
- **Privacy policy** at `kaihuman.com/privacy` (`apps/landing-page-nextgen/src/pages/privacy.astro`).
  It covers what each app stores and where, what the extension reads, the optional third-party
  services, hosting and GDPR rights. The operator is Adam Urban, and the contact address is
  privacy@kaihuman.com. The landing footer and the console login screen link to it.

## 2026-10-08 — Local data moves from lifosy to kaihuman names

- Desktop palette: `$XDG_{CONFIG,CACHE,STATE,DATA}_HOME/lifosy` becomes `.../kaihuman`, moved
  the first time the palette looks there (a new directory that already exists is left as it
  is). The token and DeepL key move from keyring service `lifosy-palette` to `kaihuman-palette`
  on first read; logout removes both. The daemon rewrites native messaging host manifests named
  `com.lifosy.palette` as `com.kaihuman.palette` at start, for the same extensions, and
  `native-host install` removes the old one. Tauri identifier `com.kaihuman.palette`.
- Browser extension: native host `com.kaihuman.palette`. Until the desktop palette is updated
  and started once, repository sync falls back to the extension's own choice, as with no host.
- CLI: `ProjectDirs` qualifier `kaihuman`; on macOS `com.lifosy.cli` is moved to
  `com.kaihuman.cli` (Linux was already `~/.config/cli`).
- Console: saved passwords move from `localStorage['lifosy_saved_passwords']` to
  `kaihuman_saved_passwords` on load.
- Tests for each move: `adopt_old_dir` (desktop and CLI), native host `migrate`, and
  `password-store.test.ts` in the console.

Checks: `pnpm -r run build`, `check-types`, `lint` and `test` (all pass except the existing
`cargo fmt` findings in `apps/cli`), `cargo test`, `cargo clippy` and `cargo fmt --check` for the
desktop palette, `docspack eval`.

## 2026-10-08 — Code renamed from lifosy to kaihuman

- Package scope `@lifosy/*` is now `@kaihuman/*` (all workspace packages, imports, tsconfig
  `extends`, Vite externals, Tailwind preset, root script filters). `packages/ui/debug-storybook.log`
  is no longer tracked.
- Binaries: `kaihuman-palette`, `kaihuman-palette-toggle`, `kaihuman-kb-mcp`. The palette's layer
  namespace, braindump window title (`kaihuman-braindump`), socket (`kaihuman-palette.sock`) and
  development variables (`KAIHUMAN_GITHUB_TOKEN`, `KAIHUMAN_GITHUB_API`) follow. The desktop
  palette README has upgrade steps for compositor configs.
- User-facing text that still said Lifosy (extension name and description, "Open the kaihuman
  console", login messages, the MCP server name `kaihuman-kb`) now says kaihuman.
- Console ↔ extension bridge: the extension reads `data-kaihuman-*` and `kaihuman-auth-update`.
  The console writes both those and the old `lifosy` names, so extensions not yet updated stay
  logged in. The extension clears its context menu on install so the old item id does not linger.
- Unchanged here, moved with migrations in the next change: the desktop palette's XDG directories
  and keyring service, the native host name, the CLI's macOS config directory and the console's
  saved-passwords key. Unchanged on purpose: the Cloudflare Pages project names `lifosy-console`
  and `lifosy-landing` (not visible to users; Pages projects cannot be renamed), and history
  (this file, `docs/superpowers/`, `.agent/`).

Checks: `pnpm -r run build`, `check-types`, `lint` and `test` (all pass except the existing
`cargo fmt` findings in `apps/cli`), `cargo test` and `cargo fmt --check` for the desktop palette,
`docspack eval` 78/82 top-3.

## 2026-10-08 — Repository renamed to kaihuman-hq/kaihuman

- The default repository (browser extension, desktop palette `DEFAULT_REPO`, console search and
  repo fallback) is now `kaihuman-hq/kaihuman` instead of `lifosy/monorepo`. Stored choices are
  kept; GitHub redirects the old name.
- "View Source" links on both landing pages, the README title, the root package name and the
  docspack pages now name the new repository. Package scope `@lifosy/*`, binaries, config paths
  and the native host `com.lifosy.palette` are unchanged.

Checks: `tsc` for the extension and `packages/ui`, `vitest run` (all extension tests), Biome on
the changed files (no new findings), `docspack build` and `docspack eval`.

## 2026-10-08 — Last year's value in the consumption Recent table

- `.consumption.csv` widget, Recent tab: each cell now also shows the value of the same day one
  year earlier in brackets, in the muted colour, when that day has a value. Feb 29 has no match.
- New `sameDayLastYear` helper in `ConsumptionLogic.ts`, with tests; `packages/ui` gets a
  `test` script.

Checks: `tsc --noEmit`, `vitest run`, Biome, `vite build` for `packages/ui`.

## 2026-10-08 — Bigger service status lights

- The status lights from #145 were hard to see: the dots grew from 9px to 12px and got a 3px
  halo in their own colour (30% opacity), with a bit more space before the label.

Checks: `tsc -b`, `vitest run` (all extension tests), `vite build`, Biome on the changed file;
a screenshot of the new lights on the dark background.

## 2026-10-07 — Service status lights on the start page

- Before building: checked every provider for CORS. The extension needs no proxy — its
  `host_permissions: ['<all_urls>']` exempt the start page and the worker from CORS. GitHub,
  Claude and Cloudflare (Atlassian Statuspage) and GCP send `Access-Control-Allow-Origin: *`
  anyway; AWS's Health Dashboard feed sends none and is big-endian UTF-16, so it is decoded from
  its bytes rather than with `response.json()`.
- A strip under the start page header shows a light per service (operational, degraded, outage,
  maintenance, unknown); hover for the provider's text, click for its status page.
- Services come from `.kh/browser.status.json` (types `statuspage` with optional `components`,
  `aws` with `regions`, `gcp` with `products`), read along with the start page's own repo sync.
  Without the file: GitHub, Claude, AWS `eu-central-1`/`us-east-1`, Cloudflare, GCP.
- New `GET_SERVICE_STATUS` message; results cached in `serviceStatusCache` for five minutes and
  only checked when a start page asks. A failed check keeps the last answer, dimmed, for up to
  30 minutes.
- New `src/background/service-status.ts`, `src/newtab/ServiceStatus.tsx`; tests in
  `service-status.test.ts`, `service-worker.today.test.ts` and `StartPage.test.tsx`. Docs in the
  extension README and the docspack browser-extension and file-format pages, with an eval query.

Checks: `tsc -b`, `vitest run` (all extension tests), `vite build`, Biome on the changed files
(the two errors left in `service-worker.ts` were there before); a live run of the checker
against the five real status feeds.

## 2026-10-07 — Docs readable on the landing page at /docs/

- The docs from #141 could not be reached: the **Docs** nav link only scrolled to the
  "Documented for agents" section, whose install command names `@lifosy/docspack`, which is not
  on npm yet. And the live site never got that section, because the deploy for #141 failed on
  the lockfile and #143 (the fix) touched no path that triggers the deploy.
- The nextgen landing page now renders `packages/docspack/docs/*.md` as `/docs/` (an index of
  cards) and `/docs/<page>/` (one page per file, sidebar with all pages), through an Astro
  content collection, so there is one source for the site and the agent index. The nav **Docs**
  link opens `/docs/`, and the docs section has a **Read the docs →** link.
- The nav pill moved into `src/components/NavPill.astro` so the docs pages share it.
- `deploy-landing.yml` also runs on changes to `packages/docspack/docs/**`.
- Docs: new "Reading the docs on the website" section in `90-landing-pages.md`, with an eval
  question.

Checks: `astro build` (17 pages); `astro check` (only the existing `astro.config.mjs` Vite type
error); `docspack doctor --strict` and `docspack eval`; screenshots at 1440 and 390 px with no
horizontal scroll.

## 2026-10-06 — Find in the braindump window (⌃F)

- ⌃F in the braindump window opens a find bar above the status line, filled with the selected
  text if there is one. Every match is highlighted in the text, the current one in orange, with a
  count (`3/12`, `no matches`). ⏎ / ⇧⏎ go to the next / previous match, wrapping around, and
  scroll it into view; ⌃F again selects the query; Esc goes back to the text with the match
  selected (a second Esc hides the window as before). Matching is plain text, ignoring case.
- Tauri's webview has no find of its own, and a textarea cannot style part of its text (the CSS
  Custom Highlight API does not reach inside it). So the text is copied, with `<mark>`s, into a
  layer behind the now transparent textarea with the same font, padding, wrapping and width,
  scrolled with it. No new dependency.
- `findMatches` exported from `@lifosy/palette`; 9 new tests in `braindump-window.test.ts`.
  Checked by hand in Chromium against a stubbed Tauri bridge: wrapped lines and tabs line up, and
  a match far down scrolls into view.

## 2026-10-06 — Fix deploy workflows: lockfile entry for packages/docspack

- Both deploy workflows failed at `pnpm install` on main after #141:
  `ERR_PNPM_PACKAGE_MANAGER_NO_IMPORTER`, because `pnpm-lock.yaml` had no
  `importers["packages/docspack"]` entry. The package has no dependencies of its own, so
  `pnpm install --lockfile-only` leaves the lockfile alone and does not add it. Added
  `packages/docspack: {}`, which is how the lockfile lists other packages without dependencies
  (like `packages/formats`).

Checks: `pnpm install --frozen-lockfile` ok; `pnpm -r run build` ok.

## 2026-10-04 — Docs follow the code; console views documented

- Fixed docs that disagreed with the code: the CLI config dir is `~/.config/cli` on Linux
  (`~/Library/Application Support/com.lifosy.cli` on macOS); the AI prompt sends on `Enter`;
  `Ctrl+S` in the CLI editor commits and pushes; `n` writes
  `.lifeos/quicknotes/quicknote-<ts>.md`; knowledge-note front matter; the console dev server is
  on port 4300; `pnpm check` and `pnpm -r test` replace the `turbo check` / `turbo test` tasks that
  do not exist; the console editor is `@cascivo/editor`; the extension popup has three buttons.
  Touched `README.md`, `doc/documentation.md` and the cli, console, kb-mcp and extension READMEs.
- New `packages/docspack/docs/32-console-views.md` (`# Console views`): knowledge graph, commit
  history and per-file history, the LifeOS Copilot AI panel and its local server, the `/new` quick
  dump editor compared with `/quick-note`, push notifications for overdue milestones and the Todo
  Reminders workflow, zen mode. 8 new eval questions.

Checks: docspack build 243 chunks (~56k tokens), `doctor --strict` ok, `eval` top-3 77/80 (96 %).

## 2026-10-04 — Everything documented as a docspack package

- New package **`packages/docspack`** (`@lifosy/docspack`): kaihuman's documentation for AI agents,
  built with [docspack](https://docspack.dev). 14 Markdown files in `docs/` — overview, development,
  terminal CLI, desktop quick capture, web console and its widgets, browser extension, command
  palette, desktop palette, knowledge base, KB MCP server, repo file formats, shared packages and
  landing pages — written one `##` heading per question. `cmdspec.yaml` describes the `cli`
  binary (`server`, `capture`), one chunk per command.
- `pnpm --filter @lifosy/docspack build` writes the `.llms/` payload (git-ignored, a turbo build
  output); `lint` runs `docspack doctor --strict`; `test` runs `docspack eval` over 72 questions in
  `eval/queries.json` and fails below 90 % in the top 3. `prepublishOnly` rebuilds and checks.
- `docspack` 1.3.1 added to the root `devDependencies`.
- Landing page (nextgen): a **Documented for agents** section (`#docs`) with the install / sync /
  ask commands, and a **Docs** link in the nav pill.
- Found while writing (documented as the code behaves, not changed): the CLI config dir is
  `~/.config/cli` on Linux, not `~/.config/com/lifosy/cli/`; `n` writes
  `.lifeos/quicknotes/quicknote-<ts>.md`; the AI prompt sends on `Enter`; the console dev server
  runs on port 4300; `turbo.json` has no `test` or `check` task.

Checks: docspack build 232 chunks (~54k tokens), `doctor --strict` ok, `eval` top-3 69/72 (96 %),
top-1 54/72; landing page `astro build` ok, checked at 1440 px and 390 px.

## 2026-10-04 — `>o a: …` searches the whole file system

- `>o` still searches only the home directory. A leading `a:` searches the whole file system
  instead: every top-level folder but the virtual `/proc`, `/sys`, `/dev` and `/run`. It combines
  with `c:` in either order (`>o a: c: …`), and stops after 30 s instead of 10 s.
- `SEARCH_LOCAL_FILES` takes `everywhere`.

Checks: palette biome, tsc and vitest 262/262; desktop-palette biome and tsc; Rust fmt, clippy
`-D warnings` and `cargo test` 95/95 (2 new), the search tests also with `find` + `grep` and with
`fd` + `rg`.

## 2026-10-04 — Search files on this computer from the desktop palette

- New prefix **`>o`**: ⏎ searches the home directory for files and folders whose name holds what
  is typed, ignoring case. `>o c: …` searches the contents too; content hits come after the
  names, under their own heading, with the first matching line.
- Uses what the desktop has: `fd` (else `find`) for names, `rg` (else `grep -r`) for contents.
  Hidden files and `node_modules` are skipped. At most 25 hits per kind; the search stops after
  10 s with what it found.
- ⏎ on a hit opens it with `xdg-open` (its default app; a folder in the file manager). ⇥ offers
  the folder it is in in the file manager or in a `ghostty` window.
- New requests `SEARCH_LOCAL_FILES` and `OPEN_LOCAL_FILE` (desktop only), answered by
  `src-tauri/src/files.rs`.

Checks: palette biome, tsc and vitest 261/261 (8 new); desktop-palette biome and tsc; Rust fmt,
clippy `-D warnings` and `cargo test` 93/93 (9 new). The Rust search tests also passed with only
`find` + `grep` and with `fd` + `rg` on the `PATH`.

## 2026-09-30 — Delete braindumps from the desktop palette

- In `>d`, **⇥** (or **→**) on a braindump offers **Open in the braindump window** and
  **Delete…**. Delete asks you to type `DELETE`, as deleting a tab group does, then deletes the
  braindump here and syncs at once, so the repo follows.
- If the sync fails (offline), the palette says the repo will follow on the next sync.
- The sync's rules apply: only the version this machine last saw is deleted, and an edit made
  elsewhere since comes back.
- Old local dumps get **Delete…** too, on this machine only.

Checks: palette tsc, biome and vitest 253/253 (5 new). The built desktop palette was driven in
Chromium with a stubbed Tauri bridge: `>d` → `bank` → ⇥ → Delete… → `DELETE` → ⏎ → "Deleted Call
the bank", with `SAVE_BRAINDUMP` (empty) then `SYNC_BRAINDUMPS`.

## 2026-09-30 — Braindumps phase 4: the list on the new tab page

- **Braindumps** on the start page, above the capture box. It shows the ten newest files in
  `.kh/braindumps/` with their title, the next two lines and how long each has waited. A click
  opens the whole text, and **open** takes it to the console.
- **delete** asks once more, then removes the row at once and the file from the repo. Only the
  version shown is deleted: when the desktop has written more since, nothing is deleted and the
  page shows the new text (`DELETE_BRAINDUMP { path, sha }` re-reads the file first). A failed
  delete puts the row back with the reason.
- `today.ts` reads the braindump folder in the same tree sync as the widget files.
- New `REFRESH_TODAY`: a start page draws from the cache, then the worker checks the repo if its
  data is over a minute old. That costs a 304 when nothing changed, so a braindump written a
  minute ago shows up.
- `githubDeleteFile` in the worker; the path must be a braindump's own file.

Checks: extension tsc clean and vitest 299/299 (11 new). biome is clean on the files that were
clean before; `StartPage.tsx` and `service-worker.ts` already failed biome before this change and
were not reformatted. The built start page was driven in Chromium with a stubbed `chrome`: list →
expand → delete? → delete.

## 2026-09-30 — Braindumps phase 3: the braindump window, `>d`, and one repository

- **Braindump window.** A second window in the desktop palette's daemon, created hidden, so
  `lifosy-palette-toggle braindump` (bind it to a key) shows it at once with the cursor in a new
  braindump. It is a normal window, not an overlay, and its title is always `lifosy-braindump` for
  a Hyprland float rule (in the README).
  - It saves 400 ms after the last key, on this machine.
  - It syncs to the repo when hidden (Esc) or when switching braindumps, after 30 s without typing,
    at least every 2 minutes while typing, on start, and a minute after a failure.
  - Keys: ⌃N new, ⌃O its own filtered list, ⌃⏎ copy all and hide. A sync that took an edit made
    elsewhere shows it, unless something was typed since.
  - The logic is `createBraindumpWindow` in `packages/palette`, tested with fake timers. The desktop
    page only connects it to Tauri.
- **`>d`** now lists **New braindump** and the braindumps, and ⏎ hides the palette and opens the
  choice in the window (`OPEN_BRAINDUMP`). Old local dumps are listed below under *Old dumps — on
  this machine only*: still editable, never created again, never sent anywhere.
- **One repository for the extension and the desktop palette.**
  - `palette.json` records when its repository changed.
  - `lifosy-palette` answers Chrome native messaging (`SYNC_REPO`); the newer choice wins.
    `lifosy-palette native-host install <extension id>` registers it.
  - The extension (`background/repo-sync.ts`, new `nativeMessaging` permission) stamps every
    change of its repository and tells the desktop at once. It asks hourly and when a start page
    opens (at most every 30 s), and the page reloads when the repository changed.
  - Without the host installed, nothing changes.
- **Fix found by a test**: the extension's repository-name check accepted `../x`; it now refuses
  `.` and `..` parts, as the desktop does.

Checks: palette tsc, biome and vitest 248/248 (21 new); extension tsc and vitest 288/288 (6 new);
desktop tsc and biome clean, `cargo test` 84 passed (9 new), clippy and fmt clean.
- The real binary answered framed `SYNC_REPO` messages and wrote a host manifest in a scratch
  profile.
- The built braindump window was driven in Chromium with a stubbed Tauri bridge: new → type →
  saved → ⌃O → filter → ⏎ → Esc.
- Not checked here: Hyprland itself, and native messaging from a real Chrome.

## 2026-09-30 — Braindumps phase 2: desktop sync to GitHub

- New `braindumps.rs` in the desktop palette. Braindumps are saved on this machine at once
  (`SAVE_BRAINDUMP`), one directory per repository under `$XDG_DATA_HOME/lifosy/braindumps/`.
  `SYNC_BRAINDUMPS` sends what changed to `.kh/braindumps/<id>.md` in the active repo, then takes
  what changed there: new ones from another machine, edits made elsewhere, deletes made elsewhere.
  `LIST_BRAINDUMPS` lists them with a `synced` flag. All three are in `PaletteProtocol`.
- Nothing typed is lost. A write GitHub refuses is resolved by reading its copy: a stale version
  is retried, and an edit made elsewhere too becomes a braindump of its own, so both versions
  survive. A delete never throws away an edit made elsewhere. Offline, everything waits for the
  next sync.
- `github.rs` gains `put` (answers the new sha), `delete` and `folder`.
- Plan: `>d` will list braindumps and open them in the braindump window (phase 3).
- No window yet, so nothing calls these requests; phase 3 adds the window and the `>d` rework.

Checks: desktop `cargo test` 75 passed (14 new, against an in-memory GitHub), clippy and fmt
clean; palette tsc, biome and vitest 233/233; extension tsc and vitest 282/282.

## 2026-09-30 — Braindumps phase 1: the shared file format

- `@lifosy/formats` gains `braindumps.ts`: braindumps are `.kh/braindumps/<created-ms>.md`, one file
  each, named once and never renamed. `braindumpIdOf(path)` is the one way from a path to a
  `BraindumpId` (branded, digits only), so a path from a page or webview can never reach another
  file. `braindumpTitle(text)` is the first non-empty line without heading marks, up to 60
  characters. The new tab page and the braindump window both build on these.
- Plan revised (`doc/braindump.md`): braindumps are not part of the command palette. They get a
  dedicated window opened by its own key (`lifosy-palette-toggle braindump`), with its own list on
  ⌃O. The palette and its `>d` dumps are unchanged.

Checks: formats vitest 76/76 (8 new), tsc and biome clean; the palette, extension, desktop and
console typecheck against the new export.

## 2026-09-30 — Braindumps: study and plan

- New `doc/braindump.md`: a proposal (nothing implemented) for turning the desktop palette's local
  `>d` dumps into repo-backed braindumps. One file per braindump in `.kh/braindumps/<ms>.md`, a
  second floating Tauri window opened by its own key, local-first saving with a debounced push to
  GitHub, and a list with delete on the new tab page. Ends with a phased plan and open questions.

## 2026-09-30 — Favourite tab groups on the start page

- Each chip under **Tab groups** has a star. **☆** makes the group a favourite, **★** takes that
  back. Favourites come first (the popup's order holds within each part) and have a green fill and
  green name. The group loaded in this window keeps its bright outline.
- The mark is stored as `"favorite": true` on the group in `.kh/browser.pinnedtabs.json`
  (`setGroupFavorite` in `background/pinned-tabs.ts`), and left out when false, so files without
  favourites do not change. New worker message `FAVORITE_PINNED_TAB_GROUP` re-reads the file,
  commits and answers with the updated list; `LIST_PINNED_TAB_GROUPS` now reports `favorite`.
- The star changes at once; if the commit fails it goes back and the page says why.
- The popup's **Pinned Tabs** panel has the same star before each group name. Favourites there get
  a green background and a bold green name, but stay in the file's order, because that panel is
  where ↑/↓ arrange the groups.

## 2026-09-30 — New Tab page redesign

- The start page follows the new design: dark `#050505`, Noto Sans Mono, no rounded corners, and
  the full width of the screen (up to 1240px). Header → search → two columns; below about 920px the
  right column moves under the left one.
- **Header**: the logo and "kaihuman" (a link to the console), the date with its ISO week (`Wed 30 Sept · W40`), the world clocks, the repo name and
  the sync status (`synced 3m ago`).
- **Search** is a real field now. Typing filters the pinned and recently used bookmarks (title or
  host, any case); ⏎ opens the palette with the text in it (new `open(query)` on the shared
  palette); `/` focuses the field and Esc leaves it. The extension shortcut still opens the palette.
- **Left column**: Pinned (numbered cards, keys 1–9 open them), Tab groups (chips), Recently used
  (rows with a DEV / INT / PROD tag), Read later (with the total unread count).
- **Right column**: Doing (in-progress and overdue todos, plus the time-tracking total with
  start/stop; green with seconds while it runs), Coming up, Trackers (a check box, a 7-day strip and
  the streak per habit), and the capture box (Ctrl/⌘+Enter saves, last five entries per kind kept
  in `chrome.storage.local`).
- Environment tags come from a `dev`/`int`/`prod` bookmark tag, else from that word in the title
  (`bookmarkEnvironment` in `background/bookmarks.ts`). `startPageBookmarks` now returns the pinned
  and recent lists separately and takes the search query.
- The Today summary has two more fields: `week` per habit (last seven days) and `unreadCount`.
- The font is bundled (`src/newtab/fonts`, latin and latin-ext, SIL OFL), because Manifest V3
  blocks Google Fonts.

## 2026-09-30 — Home-screen icon readable with iOS dark icons

- With iOS set to dark icons, the kaihuman home-screen icon turned almost black. iOS darkens
  what it takes for an icon's background. The yellow "K" runs off all four edges of the opaque
  `apple-touch-icon.png`, so iOS took the yellow for the background and darkened it.
- New `apps/console/public/apple-touch-icon-dark.png`: the same logo, pixel for pixel, but the
  near-black areas are transparent. iOS fills transparent areas with its own dark background and
  keeps the "K".
- `apps/console/index.html` points the `apple-touch-icon` link at the dark file when the system
  is in dark mode (`prefers-color-scheme: dark`). In light mode the opaque icon stays, because iOS
  fills transparent areas with white there.
- iOS saves the icon when you add the app to the home screen. To get the new icon, switch the
  iPhone to dark mode, remove the app from the home screen and add it again from Safari.

## 2026-09-29 — New logo

- The new kaihuman logo (yellow "K" on near-black) replaces the old one everywhere:
  - **Console**: favicon (`logo.svg`), PWA icons (`pwa-192x192.png`, `pwa-512x512.png`) and a
    new `apple-touch-icon.png` (180×180), linked from `index.html`.
  - **Browser extension**: `icon.svg` and the toolbar/store icons (`icon-16/32/48/128.png`). The
    logo now sits next to "kaihuman" in the popup header and on the New Tab page title.
  - **Landing pages**: `favicon.svg` and `favicon.ico` for both sites.
  - **Desktop palette**: the Tauri `icons/icon.png`.
- The PNGs are rendered from the SVG. The SVG is the one supplied, minus its C2PA metadata block.

## 2026-09-28 — Desktop palette: `>w` Wi‑Fi; GitHub work moves to `>gw`

- **`>w` Wi‑Fi** (`wifiMode` in `packages/palette/src/wifi.ts`, desktop only; `src-tauri/src/wifi.rs`
  drives NetworkManager through `nmcli`). The first row shows whether Wi‑Fi is on, and ⏎ turns it on
  or off. The networks in range follow, one row per SSID: connected first, then by signal, each
  with its bars, security, and whether a profile is saved. ⏎ connects. A secured network with no
  saved profile first asks for its password, typed masked. The last scan shows at once, and a fresh
  one (`--rescan yes`) replaces it when it arrives. While Wi‑Fi is on, a **Refresh networks** row
  (second) scans again without leaving `>w`.
- New requests `LIST_WIFI { rescan? } → { enabled, networks }`, `SET_WIFI { enabled }` and
  `CONNECT_WIFI { ssid, password? }`. If a new profile fails to connect (for example, a wrong
  password), it is deleted, so the next try asks for the password again. `nmcli` takes the password
  as an argument, so it is visible in the process list while `nmcli` runs.
- `ModeItem.reloads`: choosing such an entry loads its mode's list again and then refreshes it,
  and the palette stays in the mode.
- `PromptStep.secret`: that step's input is a password field, and the note that lists the answers
  so far leaves it out.
- **GitHub work** moves from `>w` to `>gw` on both surfaces. `>g` now waits for a space, because
  `>gw` starts with it. `gw` joins `BUILT_IN_PALETTE_PREFIXES`.
- The docspack pages (`30-console.md`, `50-command-palette.md`, `51-desktop-palette.md`) name
  `>gw` for GitHub work and list `>w` Wi‑Fi and its requests.

## 2026-09-25 — Bookmarks widget: edit title and link

- Each row in the focused Bookmarks widget has an **Edit** (pencil) button next to pin and delete.
  It opens an inline form for the title and URL; ⏎ or **SAVE** writes, Esc or **CANCEL** discards.
  It works on the filtered list, so search, then edit or delete what matches.
- New `updateBookmark` in `BookmarksLogic.ts`: same URL rules as adding (http(s) only, no
  duplicate of another bookmark); keeps tags, pin state and usage counts; an empty title falls back
  to the URL. A rejected edit shows its message inline and the form stays open.

## 2026-09-24 — `>u`: pace for monthly budgets

- **Monthly spend** and **Extra credits** rows now show a pace too: how much of the calendar month
  has passed, in local time (`monthPace` in `packages/palette/src/claude-usage.ts`), since those
  budgets always run for the full month. Before, only windows with a `resets_at` had one.

## 2026-09-24 — Palette: `>q` knowledge capture

Follow-up to the knowledge-capture work (`cli capture`, `/quick-knowledge`): the browser and desktop
palettes capture too.
- **`>q` Capture** (`paletteModes`, both surfaces): ⏎ saves what is typed as
  `.kh/raw/<epoch>-<slug>.md` — first line as the title, the whole text as the body, the same
  frontmatter `cli capture` writes (`knowledgeNote` in `packages/palette/src/knowledge.ts`). It is a
  submitting mode, so any text typed into the main search is also offered as **Capture “…”**. The
  row left afterwards opens the new file in Kaihuman.
- New request `CAPTURE_KNOWLEDGE { path, content } → { url }`. The service worker and the desktop's
  Rust backend create the file without a `sha` (GitHub refuses to overwrite) and refuse any path but
  a file directly in `.kh/raw/` (`isKnowledgePath` / `is_knowledge_path`).
- `q` joins `BUILT_IN_PALETTE_PREFIXES`, so a settings tool can no longer take it.

## 2026-09-24 — Palette: lengths ⇄ pixels

- `10 cm to px` (any length unit) shows the pixels at 80, 150 and 300 dpi (`DPIS` in
  `packages/palette/src/units.ts`); `1000 px` shows cm at each, `1000 px to in` inches. Pixels
  only come up when `px` is typed, so `10 cm` alone still converts to inches.

## 2026-09-24 — Palette: metric ⇄ US units

- **Units** (`packages/palette/src/units.ts`), in the main search's Convert group and in `>k`:
  length, mass, volume (US measures), area, speed and temperature, each unit into the other
  system's closest ones (`5 km` → `3.1069 mi`, `1 l` → quarts and gallons), or into the unit named
  after `to`/`in` (`5 km in ft`). Heights read as `5'11"` or `5 ft 11 in` and a metric length
  under 10 ft is also shown in feet and inches. Five significant digits; a decimal comma works.

## 2026-09-24 — Palette: converters, `>w` GitHub work, prefixes that share a start

- **Converters** (`packages/palette/src/convert.ts`, both surfaces, no requests): a color
  (`#hex`, `rgb()`, `hsl()`), a `0x`/`0b`/`0o` number, arithmetic (own parser — `+ - * / % ^`,
  parentheses, no `eval`) or a timestamp typed into the main search shows a **Convert** group above
  Web; ⏎ copies. `>k` converts anything: plain integers into other bases, letter case for text,
  `lorem [n]` for filler.
- **`>s` symbols** (`symbols.ts`): arrows, math, currency, typography, keys, marks, emoji and
  kaomoji by name; ⏎ copies.
- **`>w` GitHub work**: pull requests waiting for your review, issues and pull requests assigned to
  you, and your pull requests with failing checks, grouped and each listed once. New request
  `LIST_GITHUB_WORK { filter }`; the backends (service worker, Rust `Client::work`) run the fixed
  issue search for the filter (`GITHUB_WORK_QUERIES`) and refuse any other.
- **Prefixes**: a prefix is entered as it is typed unless a longer one starts with it; then it
  waits for a space (`>l ` next to `>le`), and the hint says so.
- `w k s` join the palette's own prefixes, so a tool cannot take them.

## 2026-09-24 — Palette: `>a` asks an AI, more default link tools

- **`>a`** (both surfaces): the typed question, one row per assistant — ChatGPT, Claude, Gemini,
  GitHub Copilot and Perplexity by default. ⏎ opens a new chat with the question in the link and
  copies it too, since Gemini's and Copilot's web chats do not read a question from the URL. The assistants are a
  new `assistants` list in `.kh/command-palette.settings.json` (same shape as the search engines;
  `a` joins the palette's own prefixes). Palette modes gained a `links` kind for several entries
  per query.
- **Default engines**: Yahoo and Qwant join them.
- **Default tools**: `>e` LEO (German ⇄ English), `>m` Google Maps, `>n` npm, `>i` IMDb.
- **`{query}` in a URL path** is now percent-encoded (`%20`); the query string keeps the form's `+`.
- **Console widget**: an AI assistants section edited like the engines, and buttons to add back
  default tools a settings file no longer has.
- `doc/vicinae-recommendations.md`: what Vicinae's extensions suggest for the palette.

## 2026-09-24 — Palette settings: more default search engines, a plain Tsuga default

- **Default engines**: Bing, Brave Search, Startpage, Wikipedia, YouTube, GitHub and Stack Overflow
  join the defaults, after the ones the palettes had.
- **Default `>l` Tsuga logs**: now just Tsuga's explorer searching for what is typed — no team
  filter, extra columns or cluster id. Anything team-specific belongs in
  `.kh/command-palette.settings.json`.

## 2026-09-24 — Command palette settings: search engines and link tools from the repository

- **Settings file**: `.kh/command-palette.settings.json` sets the palettes' web search engines and
  their link tools behind a prefix (`>l`), in the order the palette shows them. Each is a URL with
  `{query}` for what is typed, plus parameters added in order — with an optional value for when
  nothing is typed, which is how Tsuga's `… AND "{query}"` link is expressed. Without the file, the
  palettes use the defaults: the engines they had, plus **Amazon.de**, and `>l` Tsuga logs.
  Format and checks live in `packages/formats/src/palette-settings.ts`.
- **Palettes** (extension pages, start page, desktop): `loadSettings` reads it on every open
  (`GET_PALETTE_SETTINGS`, cached for five minutes by the service worker and the Rust backend).
  Engines and tools that break a rule — no name, a non-http(s) URL, a prefix the palette already
  uses or one taken by an earlier tool — are left out. `SEARCH_ENGINES` and `tsugaUrl` are gone.
- **Console**: a **Command Palette Settings** template (suggests `.kh/command-palette`) and widget —
  a summary on the dashboard, and in focus an editor to add, remove and reorder engines and tools,
  edit their parameters, preview each link, and see what will be left out. Edits are a draft until
  **Save**, since the console commits every change.

## 2026-09-24 — Popup: read it later button

- **Browser extension popup**: a clock icon next to the pin and star adds the current tab to the
  repo's `.readitlater.json` (the same `READ_LATER_ADD` message the palette's *Read later: this
  page* sends). Unlike pinning, it stores only the link and title.
- **Fix**: GitHub read/write failures said only `Failed to write <path>:` — GitHub answers over
  HTTP/2, which has no status text. The error now carries the status code and GitHub's own
  message, and a 404 on a write (GitHub's answer when a token may not write) says to check the
  token's write access.
- **Fix**: saving for later (and the start page's other writes) failed with `422 "sha" wasn't
  supplied` when GitHub read a file the synced tree lists back as 404: the write then went out as
  a new file. It now falls back to the synced copy's sha and content — if that is stale, GitHub
  answers 409 rather than the list being overwritten. Reads that feed a write also skip the
  browser's HTTP cache (GitHub marks them cacheable for a minute).

## 2026-09-24 — Read it later: clear the whole list

- **Console**: the Read it later widget's reading list has a **CLEAR ALL** button; it asks for
  confirmation, naming how many unread and read items go, then empties the list (`deleteAll` in
  `packages/formats/src/read-later.ts`). The Archive tab's **DELETE ALL** still removes only read
  items.
- **Fix**: opening a read-later file crashed the console (`Cannot read properties of undefined`)
  since `parseReadItLater` gained an empty-file check: the console hands a widget `undefined`
  until its file has loaded. It reads that as an empty list again.

## 2026-09-24 — Palette: recent entries per prefix, cached `>u` usage

- **Recent per prefix** (both palettes): every mode keeps the last 10 entries chosen in it and,
  while nothing is typed, lists them first under **Recent** — prompts copied in `>p`, commands in
  `>x`, repositories in `>r`/`>g`/`>c`, files in `>f`, dumps in `>d`, bookmarks in `>b`; a link
  mode (`>l`) keeps the terms searched. Listing an entry's children is not a use; opening one is.
  `>t` keeps its own 20-text history; `>u` opts out (`recents: false`).
- **Protocol**: `GET_MODE_RECENTS` / `ADD_MODE_RECENT`, kept by the extension in
  `chrome.storage.local.modeRecents` and by the desktop in `$XDG_STATE_HOME/lifosy/mode-recents.json`;
  `withModeRecent` (palette) and `with_mode_recent` (Rust) keep the same ten.
- **`>u` cached** (desktop): `GET_CLAUDE_USAGE { cached: true }` answers from
  `$XDG_CACHE_HOME/lifosy/claude-usage.json`; a fetch with any usage in it replaces the cache. The
  mode shows the cache at once with a status row — its age and a dot: green under 15 min, yellow
  up to 60, red beyond — and syncs in the background only when it is 5 min old or older, swapping
  in the fresh rows (“Usage synced just now”). A failed sync keeps the cached rows and says why.
  With no cache yet, the first load waits for the endpoint.
- **Palette core**: a loading mode may `refresh` behind what it loaded; a mode entry may carry a
  `tone` (good / warn / bad), drawn as a coloured dot before its title.

## 2026-09-24 — Start page reads and writes through `@lifosy/formats`

- **Moved** from `packages/ui` into `packages/formats` (history kept): the habit, time-tracking,
  timezone and read-later formats. `packages/formats` now holds every format the start page touches.
- **Start page** (`background/today.ts`): its own todo, milestone, event, habit, time-tracking,
  clock and read-later parsers are gone; it parses with `parseTodos`, `parseEvents`,
  `getUpcomingEvents`, `parseHabitData`/`calculateStats`, `parseTimeTracking`, `parseTimezones` and
  `parseReadItLater`, and keeps only what it shows (the 7-day window, today's closed minutes, clock
  labels, unread items). Its writes use `checkIn`, `toggleStartStop`, `markReadItLaterRead` and
  `addReadLaterEntry` — the console's own.
- **Shared functions gained a clock** where the start page needs one: `now` on `toggleStartStop`,
  `calculateStats`, `getUpcomingEvents` and `markAsRead`.
- **Fixes in the shared code**: `getUpcomingEvents` rounds day counts instead of ceiling them, so an
  event after the clocks go back is no longer a day further away; an empty read-later file reads as
  empty without a warning; `markReadItLaterRead` and `addReadLaterEntry` refuse to write over a
  list that is not valid JSON (the console's widget still reads such a list as empty).
- **Behaviour now matching the console**: a habit check-in drops `date;` rows that were not
  reached; a read-later write keeps only `items`; an event row with fewer than four columns is
  skipped.
- `packages/ui/src/utils/date.ts` removed — its only user moved.

## 2026-09-24 — `@lifosy/formats`: one implementation for adding widget entries, in every app

- **New package** `packages/formats` (no dependencies): the todo, action log, events, prompts and
  commands formats moved here from `packages/ui/src/LifeOS/Organisms/Widgets/*Logic.ts` (history
  kept), with their tests from `apps/console` and the palette.
- **One add per format** (`src/entries.ts`): `addTodoEntry`, `addActionLogEntry`, `addEventEntry`,
  `addPromptEntry`, `addCommandEntry` — file text in, file text out, the widget's parse and
  serialize in between. They take `#tags` typed into the text, and refuse what the file cannot hold
  (no text, a `;` in an event name, dates not `YYYY-MM-DD`, an end before the start).
- **Every app uses them**: the console's Add forms (MainApp todos and events, Action Log widget and
  view, Kanban, Prompts, Commands) and quick-add pages; the extension's popup and start page
  (`ADD_ACTION_LOG`, `ADD_TODO`); both palettes (`>f`, repo-search hits, **Add a note…** on a
  widget file).
- **Palette** reads prompts and commands through the package too; its own copies of the parsers
  are gone.
- **Behaviour changes**: the start page, popup and palettes now write entries exactly as the
  console does — a todo gets the `::updated::` stamp, and the file is re-serialized in the widget's
  format rather than only appended to. `ADD_ACTION_LOG` in the extension only writes
  `.actionlog.md` files inside the repository.
- **Desktop**: `ADD_ACTION_LOG` and its Rust formatter (`action_log_line`, and with it `chrono`)
  are gone; the palette writes action logs through `READ_ENTRY_FILE`/`WRITE_ENTRY_FILE`.

## 2026-09-24 — Palette: add entries to widget files (`>f`), as the console's Add forms do

- **Flow** (both palettes): ⏎ on a repo file whose widget has an Add form now lists **Open …
  in Kaihuman** and **Add a todo…** / an action / an event / a prompt / a command, instead of
  opening it at once. Files come from the ⇥ repo search or the new **`>f`** mode, which lists them
  all. Any other file still opens straight away.
- **Formats** (`packages/palette/src/entries.ts`): `.todos.md` (`- [ ] text #tags` +
  `::created::`), `.actionlog.md` (`- YYYY-MM-DD HH:mm:ss text #tags`), `.events.csv`
  (`name;type;start;end`, header for a new file, one-day birthdays), `.prompts.md` and
  `.commands.md` (`## Title #tags` sections, the command in a `sh` block). Each only appends, so the
  file is otherwise left as it was. The start page's `appendTodo` moved here.
- **Protocol**: `LIST_ENTRY_FILES`, `READ_ENTRY_FILE`, `WRITE_ENTRY_FILE`. The palette reads the
  file, adds the entry and writes over the `sha` it read, so a change made in the console
  meanwhile fails the write instead of being lost. Both backends only touch files with those
  endings inside the repository (`ENTRY_SUFFIXES`, mirrored in `src-tauri/src/entries.rs`).
- **Extension**: a write to a file the start page shows updates its cache too.
- **Desktop**: `github::Client::write`, which `add_lines` now uses; a 409 says the file changed.
- **Not covered yet**: bookmarks, timezones, budget, data collection, stocks and other widgets whose
  Add form needs a picker or computed columns.

## 2026-09-23 — Start page: today view, trackers, read later, clocks, capture targets, sync status

- **Worker** (`background/today.ts`): a `todayCache` of the repo's `.todos.md`, `.events.csv`,
  `.habit.csv`, `.timetracking.csv`, `.timezones.json` and `.readitlater.json` files, plus the
  action log paths. One tree listing replayed with its `ETag`, a read only for blobs whose sha
  changed; refreshed by the hourly `repoSync` alarm and by **Sync now**, served cache-first.
- **Messages**: `GET_TODAY` (the summary the page draws), `GET_SYNC_STATUS`, `TODAY_CHECK_IN`,
  `TODAY_TOGGLE_TIMER`, `READ_LATER_DONE`, `READ_LATER_ADD`, `ADD_TODO`. Each write re-reads the
  file, commits on top of it and answers with the new summary; a message may only write a file the
  page shows, of the kind the action is for.
- **Formats** mirror the console widgets: habit check-in and time-tracking start/stop serialize
  as `HabitTrackerLogic`/`TimeTrackingLogic` do; a todo is appended (`- [ ] text #tags` +
  `::created::`) rather than the file re-serialized.
- **Start page**: Coming up / Doing cards, Trackers, Read later, world clocks (ticking every 30 s),
  a Note / Todo / Log switch on the capture box, and the sync status under the repo name.
- **Palette** (content script): **Read later: this page**.

## 2026-09-23 — Palette: `{{name}}` command parameters, `>g` GitHub search, `>l` Tsuga logs

- **Commands** (`.commands.md`): parameters are `{{name}}`, asked for by name (`port`) in the
  palette and given a named field in the console, once per name in order of first use. Every `$` is
  now the shell's, which fixes `` sudo kill -9 `sudo lsof -t -i:\$1` ``: `\$1` was the escape for a
  literal `$1`, so nothing was asked for. Names only, so docker's `{{.Name}}` stays as written.
  `$1`…`$9` are no longer parameters — rewrite them as `{{…}}` (doc/commands-format.md).
- **`>g`** (both surfaces): the `>r` repositories; ⏎ lists Issues and Pull requests, ⏎ on one asks
  for the search term and opens `github.com/<repo>/issues?q=is:issue <term>` (or `pulls`, `is:pr`);
  no term opens the plain list. Remembered in Recent like any opened page.
- **`>l`** (both surfaces): one row for what is typed, opening Tsuga's explorer on
  `owner-team:console`, with `AND "<term>"` when there is one — the two links match the team's
  own exactly. (`>t` stays Translate.)
- **Palette core**: a third kind of mode, `link(query)`, whose one entry follows the input.

## 2026-09-23 — `.commands.md`: a command library, run from the desktop palette (`>x`)

- **Format** (`doc/commands-format.md`): `.prompts.md`'s grammar, the command being an entry's
  first fenced code block (or its text). `$1`…`$9` are parameters, filled in as typed; `\$1` is a
  literal `$1`.
- **Console**: New File → Commands; a Commands widget with search, tag filter, a field per
  parameter, a live preview (unfilled parameters stay `$n`) and Copy; ADD COMMAND appends one in a
  `sh` block. `CommandsLogic.ts` reuses PromptsLogic for reading and writing. Storybook story added.
- **Palette `>x`**: every `.commands.md` in the repository. ⏎ asks for each parameter with the
  command shown, then lists **Copy** (first, so a hasty ⏎ never runs), **Run in terminal**, **Run in
  the background**, and the finished command in full. The extension offers Copy only.
- **Desktop** (`commands.rs`): `RUN_COMMAND` runs `bash -c` from `$HOME` — in `ghostty -e` with the
  command passed as an argument (no quoting of its own), showing `$ command`, the output and the
  exit status until a key is pressed; or in the background, with a notification of how it ended.
  `LIST_COMMAND_FILES` shares the prompts' fetch and cache code, parameterised by suffix, on both
  backends (caches `commands.json` / `commandsCache`).
- **Palette core**: an action may end in `choices` (listed like a mode's entries), `closes` the
  palette after running, and opt out of Recent (`recent: false`); a pending action's subtitle shows
  under its first field.

Checks: palette tsc and biome clean, vitest 164/164 (16 new); extension tsc, vitest 216/216 (2
new); console tsc, vitest 123/123 (4 new); ui build green, biome clean on the touched files;
desktop `cargo test` 51 passed (4 new, including running bash for the notification text and the
terminal script's argument passing), clippy and fmt clean. `>x` driven in the built desktop UI and
the widget in Storybook, both in Chromium. Not run: a real ghostty window.

## 2026-09-23 — The palette's hint names the prefixes by letter only

The empty palette's hint wrapped to two lines on the desktop with eight prefixes. It now reads
`? help · >b >p >t >r >d >c >u`, and `?` says what each one is.

Checks: palette vitest 148/148, biome clean; checked in the built desktop UI.

## 2026-09-23 — Prefixes become `>p`, and `>b` lists bookmarks only

- **`>` and a letter** replace `p:`-style prefixes everywhere: `>p`, `>t`, `>r`, and on the desktop
  `>d`, `>c`, `>u`. The mode switches as soon as the letter is typed (`>p`), or with text after a
  space (`>p commit`); a longer word (`>prompt`) and the old `p:` stay plain search text.
  Backspace on an empty input gives `>p` back. The hint line, the `?` help and the
  "or type >t first" offer use the new form. `?` help and the `fr:` language prefix inside `>t`
  are unchanged.
- **`>b`** — bookmarks only, on both surfaces: no recents, actions, web search or translate offer,
  ranked by the main search's rules (title prefix, title, tags, URL) and opened the same way
  (counted, remembered, closed). It is built into the palette, since the bookmarks live there.

Checks: palette tsc and biome clean, vitest 148/148 (7 new); extension tsc and vitest; desktop
tsc, build and `cargo test`.

## 2026-09-23 — `c:` Claude Code and `u:` Claude usage in the desktop palette

Two more omarchy scripts move into the desktop palette.

- **`c:`** (`omarchy-claude-code`): the repositories in `~/.config/eee/history`
  (`$EEE_HISTORY_FILE`), most recent first, once each. ⏎ asks for the prompt in the input; ⏎ again
  opens `claude.ai/code?prompt=…&repo=…&branch=main` — encoded as the script does, `+` for spaces
  and the repo's slash kept — closes the palette and keeps it in **Recent**.
- **`u:`** (`omarchy-claude-usage`): per account from `~/.config/omarchy/claude-usage.conf`
  (default `~/.claude`), the OAuth usage endpoint's windows — the fullest first, with %, a bar, pace
  and reset time — then spend or extra credits, under a heading with the plan tier. One account
  failing shows its reason without hiding the others. An expired token is refreshed with Claude
  Code's client id and written back atomically with mode 600. ⏎ opens claude.ai's usage page.
- **Split**: Rust (`claude.rs`) reads the files, refreshes and fetches (`LIST_CLAUDE_CODE_REPOS`,
  `GET_CLAUDE_USAGE`); the palette formats (`claude-usage.ts`), so the numbers are tested in TS.
- **Palette core**: a `ModeItem` may carry an `action` (its prompts asked in the input), and an
  action may `opens` a page from its answers instead of `run` — opened, remembered as a recent,
  palette closed. The help's action rows now use `action` too. Row titles keep their spaces, so
  the usage meters line up.

Checks: palette tsc and biome clean, vitest 141/141 (15 new, also run with TZ set to
America/Los_Angeles and Asia/Kolkata); extension tsc and vitest 214/214; desktop `cargo test` 47
passed (6 new), clippy and fmt clean; `c:` and `u:` driven in the built desktop UI in Chromium
with a stubbed Tauri bridge.

## 2026-09-23 — `?` help in the command palette

- **`?`** at the start of the input opens **Help**, in three sections: the prefixes with a
  description each (⏎ switches to that mode), searching and keys (type to search, ⇥ repo search,
  web search, ↑↓⏎, ⇥/→, Esc, Backspace), and every action (⏎ runs it, prompts and submenus
  included). Typing after the `?` searches it, keeping each section under its heading; Backspace
  on an empty input gives the `?` back, as with any prefix. The empty palette's hint starts with
  `? help`.
- **Built from the handlers**, so each surface's help is exact: the desktop lists `d:` and
  "Log in with the Lifosy console", the extension its page and tab-group actions. `PaletteMode`
  gains a required `description`, so a new mode cannot arrive without its help line.
- **Palette core**: `ModeItem` gains `choose` (a custom action) and `group` (consecutive entries
  under one heading); help subtitles wrap instead of being cut off.
- **Fix**: ↑↓ now scrolls the selected row into view. Before, the selection could move below the
  visible rows of any long list — the help made it obvious.

Checks: palette tsc and biome clean, vitest 126/126 (10 new); extension tsc green, vitest 214/214;
desktop UI built and driven in Chromium with a stubbed Tauri bridge (`?`, scroll to the last
action, `? dump` → ⏎ switches to `d:`).

## 2026-09-23 — `d:` dumps: a scratch editor in the desktop palette

For text that only needs somewhere to sit for a moment — paste it, edit it, copy it on.

- **`d:`** lists **New dump**, then the last 25 dumps (most recently edited first, searched by
  their text). ⏎ opens one in an editor that takes the palette's list area.
- **Saving** happens as you type (400 ms after the last key, and on Esc or close), only when the
  text changed, one save at a time and in order — across dumps too, so reopening one while its
  save is on its way cannot write stale text. Clearing a dump deletes it; an untouched new dump is
  never created.
- **Keys**: Esc back to the list, ⌃⏎ copies everything and closes, ⌃S asks for a path (prefilled
  `~/Documents/dump-<date>.txt`) and writes a copy — directories created, existing files never
  overwritten.
- **Palette core**: a `ModeItem` may carry `edit`, an `EditableText` (title, text, `save`,
  optional `saveAs`) the palette opens in its editor; any mode can use it.
- **Desktop only**: `LIST_DUMPS`, `SAVE_DUMP`, `EXPORT_DUMP` in Rust (`dumps.rs`); files are
  `$XDG_DATA_HOME/lifosy/dumps/<created-ms>.txt`, ids are digits only, and the 26th least recently
  edited is removed on save. The extension does not offer `d:`.

Checks: palette tsc and biome clean, vitest 116/116 (18 new); desktop `cargo test` 41 passed (5
new), clippy and fmt clean; the built desktop UI driven in Chromium with a stubbed Tauri bridge
through new dump → type → autosave → ⌃S → Esc → list → ⌃⏎.

## 2026-09-23 — Desktop palette reads the DeepL key from `~/.config/envvars/deepl.env`

The daemon is started once, by the first toggle or by the compositor, so a key only in an
interactive shell never reached it. It now reads the omarchy env file itself, on every
translation, so editing the key takes effect without a restart:

1. `DEEPL_AUTH_KEY` in the environment, as before;
2. `$XDG_CONFIG_HOME/envvars/deepl.env` — `DEEPL_AUTH_KEY` or `DEEPL_API_KEY`, parsed like a
   shell would read it (`export`, quotes, comments, last assignment wins), never executed;
3. the Secret Service, as before. The "no key" message now names the file.

Checks: desktop `cargo test` 36 passed (1 new), clippy and fmt clean.

## 2026-09-23 — Translation history in the palette's `t:` mode

- `t:` with nothing typed lists the last 20 translated texts, newest first; ⏎ (or a click) puts one
  back in the input and translates it again. Texts are kept as typed, so `fr: …` asks for French
  again; translating a text again moves it to the top instead of listing it twice.
- Recorded after a successful translation only; a failure to record never hides the answer.
- Generic: a submitting `PaletteMode` may declare `history()`, read on entering the mode and again
  after each submit. The list rule is `withTranslationText` (`packages/palette/src/translate.ts`),
  mirrored in Rust.
- Persisted by each backend through two new requests, `GET_TRANSLATION_HISTORY` and
  `ADD_TRANSLATION_HISTORY`: extension local storage (`translationHistory`) and the desktop's
  `$XDG_STATE_HOME/lifosy/translations.json`.

Checks: palette tsc and biome clean, vitest 98/98 (10 new); extension tsc and build green, vitest
214/214 (2 new); desktop `cargo test` 35 passed (1 new), clippy and fmt clean; history listed and
re-submitted in the built desktop UI in Chromium with a stubbed Tauri bridge.

## 2026-09-23 — Palette prefix modes: prompts, translate, repos (from omarchy)

Follow-up to the desktop palette ([#124](https://github.com/lifosy/monorepo/pull/124)): three menus
from the omarchy dotfiles — `omarchy-show-prompts`, `translate_manager.py` and
`omarchy-show-repos` — now live in `@lifosy/palette`, so the desktop overlay and the browser
extension both have them.

- **Prefix modes** (`PaletteMode` in `command-palette.ts`): typing `x:` switches the input into a
  mode's own list, with a breadcrumb; Esc or Backspace on an empty input leaves it. A mode either
  *loads* its entries once and filters them locally, or *submits* on ⏎ only, for answers that cost a
  request. Entries open a URL, copy text (a new `copy` handler per surface), or list children on ⇥ /
  →. The empty palette's hint lists the prefixes.
- **`p:` prompts**: every `.prompts.md` on the repository's default branch (one tree listing, one
  read per file; cached five minutes, stale-while-refresh), parsed by the palette with the
  `doc/prompts-format.md` rules. ⏎ copies the body. Replaces omarchy's hard-coded path in a local
  clone.
- **`t:` translate**: DeepL, as `translate_manager.py`'s API mode — into EN-US and DE, dropping the
  language the text is already in (so German goes to English); `t: fr: …` asks for one language.
  Typed text outside any mode is offered as "Translate “…”". The key is set with the new
  **Set the DeepL API key…** action (extension storage; desktop keyring, or `DEEPL_AUTH_KEY`). The
  offline Argos mode is not carried over.
- **`r:` repos**: `GET /user/repos`, most recently pushed first; ⇥ lists the same GitHub sub pages
  omarchy offers. The desktop also reads omarchy's `~/.config/eee/counts` and lists those first —
  the browser has no such file.
- **Protocol**: `LIST_PROMPT_FILES`, `TRANSLATE`, `SET_TRANSLATION_KEY`, `LIST_GITHUB_REPOS`,
  answered by the extension's service worker (`background/palette-modes.ts`) and the desktop's Rust
  backend (`prompts.rs`, `translate.rs`, `repos.rs`). The desktop copies through a `copy_text`
  command (`wl-copy`); the extension through `navigator.clipboard`, with an `execCommand` fallback.

Checks: palette tsc and biome clean, vitest 88/88 (30 new); extension tsc and build green, vitest
212/212 (12 new); desktop `cargo test` 34 passed (7 new), clippy and fmt clean; the built desktop UI
driven in Chromium with a stubbed Tauri bridge through `p:`, `t:` and `r:`.

## 2026-09-23 — Knowledge base: closing the gaps with the LLM-wiki pattern

Measured against Karpathy's "LLM wiki" gist (raw sources → LLM-maintained wiki → schema, with
ingest / query / lint), the `.kh/` knowledge base already had the layers but not the compounding.

- **`/kb-ask --save`** files an answer as a `type: question` wiki page, links it from the pages it
  cites, adds it to the index and logs it. Without the flag the command offers to file any answer
  that compares or connects pages.
- **`/kb-digest [period]`** (new) reads the tracked personal data — action logs, `dump.md`, todos,
  habit / data-collection / consumption / events CSVs, read-later and bookmarks — read-only, and
  writes a `tags: [digest, personal]` raw source for the period (default: since the last digest).
- **Conventions**: one log heading format, `## [YYYY-MM-DD] <op> | <title>`, used by every command;
  five page types (`source`, `entity`, `concept`, `topic`, `question`) with `type` and `sources`
  frontmatter, in `CLAUDE.md`, the schema template and the seeded index. `CLAUDE.md` is upgraded in
  existing repos with the skills; `schema.md` stays the user's and only new repos get the new one.
- **`/kb-ingest`** now discusses each source (takeaways, planned page changes, contradictions) and
  waits before writing; `--batch` keeps the unattended run, a filename ingests one source. It writes
  a `source` page per file and marks contradictions instead of overwriting.
- **`/kb-lint`** adds stale claims, missing pages, frontmatter checks and data gaps, and ends with
  questions and sources worth pursuing.
- **Extension capture**: pinned pages are converted to Markdown from their main content (article /
  main, without nav, footers, share and comment blocks) instead of `innerText`; up to 10 images
  (≤ 2 MB each) are downloaded to `.kh/assets/<stamp>/` and linked from the repo root, so the links
  survive the move to `raw/processed/`. A popup checkbox, "Save page images with pinned pages"
  (`kb_download_images` in extension storage, on by default), turns the downloads off; the palette's
  pin follows the same setting. Selection clips become their own `.kh/raw/` notes rather
  than going to the legacy `.lifeos/clippings.md`, so ingest sees them.
- **Wiki view**: `[[wikilinks]]` are clickable (by filename, slug or frontmatter title; missing
  pages shown in red), a "Linked from" backlinks list, the page's type and tags, a tag filter in
  the sidebar, and repo-stored images loaded with the token.
- **`apps/kb-mcp`** (new): a stdio MCP server over a local clone — `kb_search`, `kb_read` (with
  backlinks), `kb_list`, `kb_index`, `kb_log`, `kb_add_raw` — so Claude Code or any MCP client can
  use the knowledge base as a tool.
- KB skills bumped to 1.6.0, so opening the Knowledge Base page upgrades existing repos.

Checks: console tsc clean, vitest 116/116 (22 new), biome clean in console and ui; ui build green;
extension tsc + build green, vitest 233/233 (14 new); kb-mcp build, tsc and biome clean, vitest 42/42.

## 2026-09-23 — CLI login checks the console's `state`

- **The gap:** `apps/cli` sent no `state` to `/auth/cli` and took any callback carrying a token. Any
  website open in the browser could post its own token to the waiting CLI and log it in to the
  attacker's account.
- **The fix:** it now picks 128 random bits with `getrandom` (already in the lockfile) and adds them
  to the console URL. It takes only a callback carrying that `state`.
  - A missing, empty or wrong `state` gets a 400 and leaves the one-shot channel untouched, so the
    CLI keeps waiting for its own login.
  - The route moved into `callback_route` so it can be tested.
- **Console:** unchanged. `/auth/cli` has always sent the `state` it was given back, in the old
  redirect and in the new form, so the fix works with the console that is deployed now.

Checks: CLI tests 6/6, 3 new: a forged state, an empty or missing state, and a route test where a
forged post gets a 400 without ending the login and the real one then completes it. No clippy
warnings in `auth.rs`; the CLI's other warnings are unchanged.

## 2026-09-23 — Console login hands the token over by POST, not in a URL

The console's `/auth/cli` used to redirect to `http://localhost:<port>/callback?token=…`, which put
the token into the browser's history. That affected both the CLI and the desktop palette.

- **Console**: `src/lib/cli-callback.ts` builds a hidden form with `token`, `state` and `repo` and
  POSTs it to `http://localhost:<port>/callback`. The port must be a number from 1 to 65535, since
  it ends up in the form's action. `AuthCli.tsx` uses it in place of the redirect.
- **CLI** (`apps/cli/src/auth.rs`): the callback route takes a POSTed form, with the body capped
  at 16 KB, or the old query.
- **Desktop palette** (`console_login.rs`): reads the request's headers and body, capped at 16 KB,
  and takes a POSTed form or the old GET query.
- Old and new sides work in any combination, so the console and the local programs can be updated
  in any order. The leak ends when the new console is deployed.

Checks:
- console vitest 97/97 (3 new), tsc clean after building `@lifosy/ui`;
- CLI tests 3/3 (new, with `warp::test`), no new clippy warnings;
- desktop Rust tests 27/27, among them loopback POST, legacy GET and oversize tests, each run three
  times; biome clean.

Tried end to end in Chromium 141 through Playwright. `app.kaihuman.com/auth/cli` was intercepted
and served a page running the console's real `submitCliCallback`, compiled from source. It posted
to a real `lifosy-palette login`, which checked the state, validated the token against a mock
GitHub and stored it in gnome-keyring. The https page's form to `http://localhost` went through
without a warning, and no history entry contains the token.

## 2026-09-23 — Desktop palette: log in through the console; spike removed

- **`apps/desktop-palette-spike` deleted.** The palette passed on Hyprland, and phase 2 carries
  everything the spike proved.
- **Console login**, reusing the console's existing `/auth/cli` page, which the CLI already uses,
  so the console is unchanged.
  - `src-tauri/src/console_login.rs` listens on `127.0.0.1` on a random port and opens
    `/auth/cli?port=…&state=…` with 128 random bits of state.
  - It serves requests until `/callback` arrives with that state: stray requests get a 404, a
    forged state a 400, and it gives up after five minutes.
  - The token is checked against the repository and kept in the Secret Service. The repository is
    the one from `--repo`, else the console's, else the current one.
- **Entry points:**
  - `lifosy-palette login` now uses the console; `--paste` keeps the typed or piped way.
  - The palette's desktop-only action **Log in with the Lifosy console** hides the overlay for the
    browser and reports the outcome with `notify-send`.
  - The "Not logged in" message points to both.

Checks: Rust tests 29/29, among them a loopback test with a stray request, a forged state and the
real grant, and the timeout. Clippy, fmt, tsc and biome are clean. Tried end to end under
`dbus-run-session` with a real gnome-keyring and a fake `xdg-open` playing the console's redirect:
- `login` stored the token, `secret-tool` read it back, and `logout` removed it;
- in headless Sway, the palette action logged in and the reopened palette loaded bookmarks with
  the stored token.

## 2026-09-23 — Desktop palette, phase 2: `apps/desktop-palette`

- **The app**: a Vite UI that mounts `@lifosy/palette`, and a Tauri v2 daemon with two binaries.
  - It keeps phase 0's model: a full-output wlr-layer-shell overlay with keyboard mode exclusive, a
    Unix socket, and the libc-only `lifosy-palette-toggle` that starts the daemon when needed.
  - It falls back to an ordinary window when the compositor has no layer-shell.
- **Backend** (`src-tauri/src/requests.rs`): `PaletteProtocol` answered in Rust, with the requests
  as a serde enum tagged by `type`.
  - Bookmarks come from `.kh/browser.bookmarks.json`, parsed like the extension (only http(s)
    entries). They are cached in `$XDG_CACHE_HOME/lifosy` for an hour; a stale cache is refreshed
    in the background with `If-None-Match`.
  - Code search opens the console deep link. Quick-note targets come from the dashboard config.
  - `DUMP_NOTE` and `ADD_ACTION_LOG` use the extension's line formats and placement. Paths that
    climb out of the repo are refused.
  - Recents live in `$XDG_STATE_HOME`, `GET_REPOS` and `SET_REPO` in `palette.json`, and
    `SYNC_NOW` refreshes the bookmarks.
  - `OPEN_URL` runs `xdg-open` for http(s) only.
  - Browser-only requests reject with a message, and their actions are hidden on the desktop.
- **`lifosy-palette login [--repo o/r]`**: the token is read without echo (or piped), checked with
  `GET /repos/o/r`, and stored in the Secret Service. `logout` removes it. `LIFOSY_GITHUB_TOKEN`
  and `LIFOSY_GITHUB_API` exist for tests.
- **`@lifosy/palette`** gains three things:
  - `open()`;
  - `PaletteOptions.onClose`, called once per close;
  - `placement: 'center'`, a fixed-height centered panel.
- **Fix, also in the extension**: the **Web** group moved below **Actions**. It had been above
  them, so typing an action's name and pressing Enter searched Google instead of running the action.
  With nothing else matching, Enter still searches the web.
- **CSP**: Tauri adds nonces to the page's CSP, which makes browsers ignore `'unsafe-inline'`, so
  the palette's shadow-root `<style>` was blocked. `dangerousDisableAssetCspModification:
  ["style-src"]` keeps the policy as written.
- **Root devDependencies**: `vite`, for the new app's UI build.

Checks: Rust tests 24/24, clippy and fmt clean; the toggle client links only libc and libgcc.
Palette vitest 58/58, extension 184/184; tsc and biome clean. Tried end to end under headless
Sway, against a mock GitHub and a fake `xdg-open`:
- the overlay is centered and dimmed over a tiled terminal, and loads bookmarks with the
  `javascript:` entry dropped;
- Enter on a bookmark runs `xdg-open` and hides the overlay;
- a note is PUT to `.lifeos/dump.md`;
- web search and Tab repo search open the right URLs;
- switching repository writes `palette.json`;
- a second sync sends `If-None-Match` and gets a 304;
- toggling hands focus back to the terminal.

`login` was checked up to the keyring: the container has no Secret Service.

## 2026-09-23 — Desktop palette, phase 1: `@lifosy/palette`

- **New package `packages/palette`** (`@lifosy/palette`), consumed from source like `@lifosy/core`.
  It holds `command-palette.ts`, `web-search.ts` and the shared actions, moved from the extension
  with `git mv`, plus the `Bookmark` type and `searchBookmarks`. Tests moved with them.
- **`ActionPort` and `PaletteProtocol`** (`src/protocol.ts`) replace the direct
  `chrome.runtime.sendMessage`.
  - Each request name lists its fields and the response fields the palette reads. This is the
    contract the desktop app will implement.
  - `repoActions(port)` and `portHandlers(port)`, formerly `workerHandlers()`, take the port.
  - The old `as` casts on responses are gone.
- **Extension**: `src/palette/port.ts` holds `send` and `workerPort`. `console.ts` and
  `background/bookmarks.ts` re-export `CONSOLE_URL`, `Bookmark` and `searchBookmarks`, so the rest
  of the extension is unchanged.
- **Root devDependencies**: `vitest` and `@biomejs/biome`, as CLAUDE.md asks, so the new package can
  run its tests and lint.

Checks: palette tsc clean, vitest 53/53 (9 new for the actions against a fake port), biome clean;
extension `tsc -b` and `vite build` clean, vitest 184/184. `turbo run` cannot spawn tasks in this
container ("Exec format error", also for untouched packages), so each script was run directly.

## 2026-09-23 — Desktop palette: phase 0 passed on Hyprland, tiny toggle client

- Every point of the spike's checklist passed on Hyprland (Fedora) in the default `layer` mode, with
  no compositor rules. The decision is recorded in `doc/native-command-palette.md`: a full-output
  layer surface.
- **`lifosy-palette-toggle`**: a second binary that links only the socket protocol. The protocol
  moved to a Tauri-free `src/lib.rs`. The client needs only libc and libgcc, is 366 KB, and takes
  4–9 ms per call against ~30 ms for the Tauri binary. With no daemon running it starts
  `lifosy-palette-spike` from its own directory. Request parsing now accepts a bare
  `toggle` line, so `nc -U` works too.

Checks: `cargo test` 7/7 (4 new protocol tests in place of the one they replace), clippy and fmt
clean; `ldd` confirms the client links no GTK or WebKit. Tried under headless Sway: cold start
spawns the daemon, warm calls take 4–9 ms, and `quit` removes the socket.

## 2026-09-23 — Desktop palette, phase 0: the Tauri spike

- **`apps/desktop-palette-spike`**: a throwaway Tauri v2 app, and not a pnpm package, so the
  repo's build never needs the WebKitGTK headers. One resident daemon keeps the webview hidden;
  `toggle`/`show`/`hide`/`quit` are one line on a Unix socket in `$XDG_RUNTIME_DIR`, carrying the
  sender's clock so the palette reports command-to-pixels latency. Three modes:
  - `layer`: a full-output gtk-layer-shell overlay with the card centered by CSS.
  - `layer-card`: an unanchored overlay that the compositor centers.
  - `float`: a plain window placed by compositor rules.
- **Tried under headless Sway 1.9 with software rendering; not yet on Hyprland.**
  - Both layer modes center over a tiled terminal, take the keyboard, and on Esc hand focus back.
  - Warm opens take 31–36 ms in a release build.
  - The client binary itself costs ~30 ms to start, because it loads the full Tauri library set.
  - wtype's fresh virtual keyboards drop the first key in GTK and close the float mode through a
    focus-out.
  - PSS is roughly 112 + 237 + 22 MB under software rendering.
- The README has the Fedora build steps, a Hyprland 0.55 Lua config, and the ten-point checklist to
  run on the real machine.

Checks: `cargo test` 4/4, `cargo clippy --all-targets` and `cargo fmt --check` clean.

## 2026-09-23 — Native palette plan revised for Hyprland

- `doc/native-command-palette.md` is rewritten for Fedora with Hyprland, a tiling compositor, and
  with the shortcut left to the user's own config. The palette becomes a layer-shell overlay (Tauri
  plus gtk-layer-shell), which the compositor centers on the focused monitor. The fallback is a
  floating window with compositor rules.
  - Dropped: the GNOME Shell extension and the mutter centering setting.
  - Added: running a Secret Service yourself, because Hyprland does not start one.
  - The single-instance plugin replaces the custom D-Bus service.
  - A dmenu-style pipe mode is an optional last phase.

## 2026-09-23 — Study: a native command palette for the desktop

- `doc/native-command-palette.md`: research and a phased plan for a palette that opens in the
  center of the screen from any app on Fedora with GNOME on Wayland. Tauri v2 draws the palette and
  reuses the extension's code. A GNOME custom shortcut provides the hotkey, the mutter setting
  `center-new-windows` provides the placement, and a small Shell extension is the fallback if focus
  fails. The dmenu family (rofi, fuzzel, wofi) was ruled out because GNOME has no layer-shell.
  Nothing implemented.

## 2026-09-23 — Web search in the command palette

- **`src/palette/web-search.ts`**: `SEARCH_ENGINES`, a list of `{ id, name, url(query) }` —
  Google, DuckDuckGo, Ecosia, Amazon (`amazon.com`), Reddit. No API: each entry only builds the
  results-page URL, with the query encoded by `URLSearchParams`. Adding an engine is one entry.
- **Palette**: a **Web** group between Repo and Actions, one row per engine once something is
  typed (never inside a submenu or while an action asks for input). Opening a row goes through the
  same `open` handler as bookmarks — so the worker's scheme check applies and the start page reuses
  its tab — and lands in Recent as `Engine: query`. The placeholder and the start page's search
  field mention the web.

Checks: extension tsc clean, vitest 228/228 (7 new), biome clean on the touched files.

## 2026-09-23 — Pinned tabs on the start page

- **Start page** (`apps/browser-extension/src/newtab/StartPage.tsx`): a **Pinned tabs** section
  above **Pinned & recently used**, listing the saved groups from `LIST_PINNED_TAB_GROUPS`, the
  same message and cache the popup's panel reads. Cards use the bookmark grid (2 / 3 columns) but
  are a single short row: name, then the tab count. The window's active group is outlined in the
  accent colour; clicking a card sends `LOAD_PINNED_TAB_GROUP` and refreshes the list, one load at a
  time. Errors show under the heading.

Checks: extension tsc clean, vitest 221/221 (2 new), biome clean.

## 2026-09-22 — Pinned bookmarks on the start page

- **`pinned` joins the bookmark format** (`BookmarksLogic.ts` in `packages/ui`, `bookmarks.ts` in the
  extension): optional, only a literal `true` counts. Both parsers carry it across every rewrite —
  the extension's hourly sync rewrites the whole file from its parse, and dropping the field there
  would silently unpin everything the console pinned. Covered by round-trip tests on both sides.
- **Console widget**: a pin toggle next to delete on each row (focus view), filled in the accent
  colour when pinned. `setBookmarkPinned` keeps the file's order and stamps the bookmark.
- **Start page**: `startPageBookmarks` puts every pinned bookmark first, in file order, then the
  twelve most recently used of the rest — a pin is never cut to fit. Each card has a pin button in
  its corner (beside the card's own button, since a button cannot hold one). Pinning is optimistic:
  the card moves at once, and a failed commit moves it back and says why. One pin commits at a time,
  so two cannot race each other for the file's sha.
- **Worker**: `SET_BOOKMARK_PINNED` takes the state to set rather than a toggle, commits through
  `commitBookmarks` (re-read first, counted opens ride along), and answers with the committed list.
  An id the file no longer has — deleted in the console since — is an error, not a silent no-op.

Checks: extension tsc clean, vitest 219/219 (11 new); console tsc clean, vitest 94/94 (4 new), biome
clean in ui and console; extension and ui builds green. Smoke-tested in Chromium: pinned cards lead
the grid, and a pin whose commit fails moves back with the error shown.

## 2026-09-22 — Extension start page (New Tab) + the title opens the app

Follow-up to #122, both items from its review:

- **The popup's `kaihuman` title opens the app** (`apps/browser-extension/src/app.tsx`): a button
  that opens `https://app.kaihuman.com` in a tab, since a popup cannot follow a link without
  navigating itself.
- **Start page** (`newtab.html`, `src/newtab/`): `chrome_url_overrides.newtab` replaces Chrome's New
  Tab page with one of ours, which is what makes the palette reachable there at all — Chrome runs no
  content script on its own New Tab page, so the shortcut used to badge the icon and do nothing. The
  page holds the palette (search field or the shortcut), the twelve most recently used bookmarks, and
  a note box writing to `.lifeos/dump.md`. Bookmarks come from the existing cache, so a new tab costs
  no GitHub request; the quick-note list is deliberately *not* fetched here, since a new tab opens far
  too often to spend a request on it — the palette's **Add a note…** still reads it.
- **`OPEN_URL` gained `reuse`** (`src/background/service-worker.ts`): with it the worker navigates the
  sender's own tab (`chrome.tabs.update`) instead of creating another one, so opening a bookmark from
  the start page takes over the blank tab rather than leaving it behind. The scheme check stays in the
  one place it already was.
- **The shortcut relay handles extension pages** (`openPaletteInTab`): the targeted relay reaches the
  start page directly; while its listener is still coming up — and nothing can be injected into an
  extension page to cover the gap — the worker broadcasts instead, and only the visible start page
  acts on it. No more red `!` badge on a page where the palette works.
- **Palette wiring extracted** (`src/palette/`): `command-palette.ts` moved out of `content/`, since
  it now has two surfaces, and `palette/actions.ts` holds the `send` helper, the worker-only handlers
  and every action that needs no page around it. The content script keeps the three that read the
  page (bookmark, pin, clip) and spreads the rest.
- **`recentlyUsedBookmarks`** (`src/background/bookmarks.ts`): most recently opened first, then the
  file's own order (newest first) via a stable sort, so a repo nobody has opened a bookmark from
  still shows something.

Checks: extension `tsc -b` clean, biome clean on the new and moved files, vitest 208/208 (11 new),
`pnpm build` green. Smoke-tested in Chromium with the unpacked build: the page renders logged out and
logged in, the palette opens from the search field and from a relayed shortcut, and a bookmark click
navigates the same tab without opening a second one.

## 2026-09-22 — sync on demand, and a bookmark you can correct before saving

**Sync now.** `SYNC_NOW` takes a `force` flag that skips the hourly budget — asking
outright is not background traffic. It fetches, pushes whatever has been counted, and
brings the pinned-tab groups along, since the point of asking is to be up to date with
the repo rather than with one file of it. It is a button in the popup header and an
action in the palette. Writing the test for it turned up a real fault: a hand-broken
`browser.pinnedtabs.json` made the whole forced sync fail, taking the bookmarks with
it. The groups are best-effort now.

**A bookmark can be corrected before it is saved.** Both surfaces prefill from the page
and neither is stuck with it — a tracking-laden url or a site's boilerplate title is
worth fixing first.

The popup's star view grew editable **URL** and **Title** fields above the tags, with
**Skip tags** saving what is in them. In the palette, `prompt?: string` became
`prompts?: PromptStep[]` and `run` now takes the values in order, which turns a single
question into a walk: URL, then title, then tags. Each step's `initial()` prefills the
input and selects it, so `⏎` keeps what is there and typing replaces it. The breadcrumb
names the field and the position (`Bookmark this page · Title (2/3)`) and the row area
lists what has been answered, so a long walk stays reviewable.

`Esc` gained a step: inside a walk it goes *back a field*, restoring what was typed
there, and only cancels from the first one. That is the whole reason to walk rather than
ask once — a typo two fields back is fixable without starting over. The hint line says
which of the two `Esc` will do.

That made the separate "Bookmark this page with tags…" action redundant, so it is gone:
one action, three fields, and a fast path is still one keystroke per field.

Verified in Chromium as well as jsdom. The walk on a real page prefilled the canonical
url and the document title, showed `URL (1/3)` → `Title (2/3)` → `Tags (3/3)`, listed
the answers as they accumulated, and stepped back into the title field with the edited
text intact. The tags label is deliberately short because it doubles as the breadcrumb's
field name — the long version read `Tags, separated by spaces or commas (3/3)` there.

Checks: `tsc -b` clean; biome clean; extension vitest 194 of 194 (8 new for the walk,
2 for the forced sync); extension build green.

## 2026-09-22 — which bookmarks get used, counted locally and merged hourly

**The `bookmarks` permission is optional now.** It moved to `optional_permissions`,
so nobody who never imports has to grant "Read and change your bookmarks" on
install. The popup asks with `chrome.permissions.request` when the button is
pressed, and the import refuses with a message pointing there until it is granted
— `chrome.permissions.request` needs a user gesture in an extension page, which a
message from the palette is not, so the popup is the only surface that can ask.

**Usage counting.** Every bookmark carries a `useCount` and a `lastUsedAt`, and the
console's widget sorts by least used, marks never-opened ones and says "opened 12×,
last 3 Sep" on each row — which is the point: finding what is safe to delete.

The sync follows the shape proposed, with one correction worth stating. Taking
"GitHub is the leading system" literally would mean a fetch *replaces* the counts,
which discards everything counted since the last sync and makes two machines clobber
each other. So GitHub leads on everything that identifies a bookmark — which ones
exist, title, url, tags — and counts are additive instead:

1. Fetch. GitHub's list replaces the cache wholesale, so a console edit or delete
   wins.
2. Add the deltas to what GitHub holds; `lastUsedAt` takes the later of the two. A
   delta for a bookmark GitHub no longer has is dropped with it.
3. Push, but only when there is something to push: an hour with nothing opened costs
   one conditional GET and no commit.
4. Settle by *subtracting* the pushed deltas rather than clearing them, so an open
   counted while the commit was in flight is not lost.

The cache holds GitHub's numbers and never a locally adjusted copy; deltas are added
when the list is read. Keeping the two apart is what makes double counting
impossible, and it is what the "reads are stable" test pins down.

**The hourly budget.** `CACHE_TTL_MS` is 60 minutes and the `repoSync` alarm matches.
Opening the popup sends `SYNC_NOW`, which checks GitHub only if the cache is past its
hour — so opening it ten times costs nothing. Explicit actions (saving a bookmark,
importing, any pinned-tab group change) still commit immediately, and those commits
carry the pending counts along for free rather than waiting for the hour.

One trap this change had to avoid: `parseBookmarks` rebuilds every entry field by
field, in both apps. Without carrying the two new fields across, the console
rewriting the file — adding or deleting a bookmark — would have silently wiped
everything the extension had counted. Both parsers carry them now, a file written
before this reads back as never opened, and a console round-trip test pins it.

Verified in Chromium under Playwright as well as jsdom: `bookmarks` is not granted at
install; three counted opens on top of GitHub's 5 and 0 read back as 7 and 1, the same
on a second read, with the cache still holding 5 and 0 and the deltas held separately;
`SYNC_NOW` inside the hour answers `{ synced: false, reason: 'fresh' }` without
touching the network; and the import without the permission answers "Allow access to
your browser bookmarks from the popup first".

Checks: `tsc` clean in both apps; biome clean; extension vitest 186 of 186 (21 new,
across the merge rules and the sync cycle), console vitest 90 of 90 (8 new, for the
carried fields and the sort); extension and console builds green.

## 2026-09-22 — the palette does everything the popup does, and remembers what you did

Six changes, all on the extension side bar the first.

**The deep link names its repository.** `consoleFileUrl` now appends
`?repo=owner/name`, and the console honours it: `Dashboard` reads the parameter at
first render — before `MainApp`'s URL sync can rewrite the location — selects that
repository once the list is in, then strips the parameter so a later repo switch is
not undone by a stale link. `ProtectedRoute` keeps the query string alongside the
path in `lifeos_redirect`, or the repository would be lost on the way through
login. A hit found while the extension points at one repo no longer opens the
console's other repo's file of the same name.

**Pinned-tab groups are cached like bookmarks.** Same shape, same 15-minute TTL,
same ETag replay, and one `repoSync` alarm now refreshes both. Listing and loading
take the cached copy; saving, renaming, reordering and deleting always re-read
first, because a commit goes against the `sha` the file had a moment ago and
committing against a cached one would overwrite whatever changed since.
`githubWriteFile` hands back the new blob sha so a write refreshes the cache
without a second round-trip.

**The browser's own bookmarks can be imported.** `flattenChromeBookmarks` walks
`chrome.bookmarks.getTree()` depth-first; a bookmark inside a folder the user made
carries that folder's name as its tag, while the built-in roots do not become tags.
The import reuses the same `addBookmark` rules, so pages already in the file are
skipped rather than duplicated and a second run is a no-op, and the imported block
is appended so the existing list stays on top. One commit, whatever the count. This
needs the `bookmarks` permission, which Chrome surfaces as "Read and change your
bookmarks" on update.

**The palette grew actions, submenus and arguments.** A `PaletteAction` either opens
a list (`children`), asks for a line of text (`prompt`), or runs. That covers
everything the popup and the context menu can do: notes into the dump or any
quick-note file, action-log entries with `#tags` picked out of the text, clipping
the selection, every pinned-tab group operation, switching repository, the import,
and opening the console. Esc unwinds one step at a time — out of the argument, back
out of each list, then closed. Deleting a tab group asks for `DELETE` first, since
it is otherwise one keystroke away.

**Recent actions.** The worker keeps the last ten things the palette did, newest
first, one entry per id, in `chrome.storage.local`. Anything with a url is reopened;
an action is replayed by id, so a recent survives the action list being rebuilt.
They sit above the bookmarks, which makes `⏎` on a freshly opened palette repeat the
last thing rather than doing something new.

**The popup opens on two icons.** Pin-to-Knowledge-Base and bookmark, as small icon
buttons over the page title, with the read-it-later card and the old inline bookmark
form gone. The star opens a view of its own: tags and **Save**, or **Skip** to save
without them, plus **Import all browser bookmarks**.

Verified in Chromium under Playwright as well as in jsdom: the palette lists recents
above bookmarks above the ten actions; a submenu shows its crumb and swaps `esc
close` for `esc back`; Esc leaves a submenu without closing the palette; an argument
prompt takes over the input and Esc restores the rows; and running an action records
it in `recentActions`. That run also caught a cosmetic bug — a submenu whose title
already ends in an ellipsis rendered "Search Switch repository……" — now fixed and
pinned by a test.

Checks: `tsc -b` clean in the extension and `tsc --noEmit` clean in the console;
biome clean on every file touched; extension vitest 165 of 165 (35 new, across the
flattener, both caches, the import, recents, repo switching and the palette's new
modes); extension and console builds green.

## 2026-09-22 — a letter-key shortcut, and repo hits that open in the console

Two follow-ups on the palette.

**`Ctrl+Shift+K`** (`Command+Shift+K` on macOS) replaces `Ctrl+Shift+Space`.
Chromium binds either — `chrome.commands.getAll()` confirms the new one, as it
confirmed the old — but `Ctrl+Shift+Space` is a common input-method-switcher chord
on Windows and Linux, and when the OS claims it Chrome never sees the press and no
code can help. A letter key sidesteps that whole class of conflict. Chrome does not
use `Ctrl+Shift+K` itself (its DevTools console is `Ctrl+Shift+J`).

**Repo hits open in the console, not on GitHub.** `searchRepo` mapped
`item.html_url`; it now builds `https://app.kaihuman.com/files/<path>` through a new
`consoleFileUrl`. That is the console's own deep link: `parseUrlState` in `MainApp`
reads `/files/<path>` and opens the file, which is exactly what `WikiView`'s edit
handler already routes to. Each segment is percent-encoded with the slashes left as
separators, matching what the console decodes on the other side — a round-trip test
pins that down, since the console decodes the whole remainder after `/files/` in one
go. The base URL moved into `src/console.ts`, which `app.tsx`'s login link now shares
rather than repeating the literal.

Worth knowing: the deep link carries the path only, so the file opens in whichever
repo the console currently has selected. Searching one repo in the extension while
the console sits on another opens the wrong repo's file — the console has no repo
parameter to pass yet, so this is a real limitation, and the README says so.

Checks: `tsc -b` clean; biome clean; extension vitest 127 of 127 (4 new for the deep
link, including the encoding round-trip); extension build green; and the built
extension loaded into Chromium under Playwright reports the command bound to
`Ctrl+Shift+K`.

## 2026-09-22 — the palette shortcut did nothing in tabs that were already open

Reported as "loaded the extension, nothing happens on the shortcut", and the
cause was in our relay, not in Chrome.

Chrome runs a declared content script only when a page *loads*, so every tab that
was open when the extension was installed, reloaded or updated has none. The
relay's `chrome.tabs.sendMessage` therefore rejected with "Receiving end does not
exist" straight into a bare `catch {}` — a press on any pre-existing tab was
silently dropped. Since loading an unpacked extension leaves every open tab in
exactly that state, the first press was always the broken case.

`openPaletteInTab` now injects the content script with
`chrome.scripting.executeScript` when nothing answers, then retries the relay
while the injected module starts up (crxjs's loader pulls the real script in
through a dynamic `import`, so the listener lands a tick or two later). The file
list comes from `chrome.runtime.getManifest().content_scripts`, so the bundler's
hashed filename is never hard-coded. No tab reloading needed.

Silence is gone from the remaining failure too: a page no extension may touch
(`chrome://…`, the Web Store, the PDF viewer) now flashes a red `!` on the toolbar
icon and logs the URL, rather than looking like a broken extension.

The binding itself is now self-reporting. Chrome drops a `suggested_key` it cannot
honour — the OS, an input-method switcher or another extension already owns the
combination — and leaves the command unbound without a word, which looks identical
to this bug. `onInstalled` reads `chrome.commands.getAll()` and logs either the
binding it got or a warning pointing at `chrome://extensions/shortcuts`. The
README's new "When the shortcut does nothing" section walks the same three checks.

`Ctrl+Shift+Space` is kept as the suggested default; it is worth knowing that this
combination is a common input-method-switcher binding on Windows and Linux, and if
the OS takes it Chrome never sees the press. The shortcuts page is one click away
and now the logs say which case you are in.

Verified in a real browser, not just in jsdom: the built extension was loaded into
Chromium under Playwright. `chrome.commands.getAll()` reports the command bound to
`Ctrl+Shift+Space`, so the manifest side was never the problem. Against a tab
deliberately left without a content script (the declared `matches` narrowed to a
domain the page is not on — the same state a tab is in after the extension
reloads), the bare relay fails with "Could not establish connection. Receiving end
does not exist." and no palette appears, reproducing the report exactly; with the
new path it injects, relays on the first retry, and the palette opens focused with
the page title on the Bookmark-this-page row. A second press closes it rather than
stacking a second one, and injecting into a tab that already has the script does
not duplicate the listener — crxjs's loader imports the real module, and ESM module
caching makes the re-injection a no-op.

Checks: `tsc -b` clean; biome clean on every file touched; extension vitest 123 of
123 (the shortcut suite grew from 3 cases to 7: injection on a tab with no content
script, the retry while the module starts, the badge on both refusal paths, and
clearing a stale badge); extension build green.

## 2026-09-22 — bookmarking the current page, from the popup and the palette

The bookmarks mirror was read-only; both browser surfaces can now write to it.

`ADD_BOOKMARK` reads `.kh/browser.bookmarks.json`, prepends the page and commits
through the Contents API with the sha it just read, so the write is not a blind
overwrite. The extension's `addBookmark` mirrors the console's rules — openable
url, no duplicate page compared canonically, newest first — because both write
the same file. The result goes straight into the cache with `etag: null`, so the
new entry is visible immediately and the next sync does a full read.

**Popup → Bookmarks → Bookmark this page**, with optional comma-separated tags,
next to the existing Read It Later block. **Palette → Actions → Bookmark this
page**, no tags, for a one-keystroke save. The action is listed *below* the
bookmark rows on purpose: `⏎` on a freshly opened palette should open what you
were looking for, not write a file. Typing `bookmark` filters everything else
away and brings it to the top. On success the palette stays open, shows the
confirmation and reloads its list — the write is the feedback, closing would hide
it.

Both surfaces prefer the page's `<link rel="canonical">` over the address bar,
matching what Read It Later already does, so one page saved from either surface
lands on one URL.

Checks: `tsc -b` clean in the extension; biome clean on every file touched;
extension vitest 119 of 119 (19 new — the write path against a stubbed Contents
API, and the action row in jsdom); extension build green.

## 2026-09-22 — bookmarks: a repo file type, a cached mirror, and a palette on a shortcut

Bookmarks now live in the repo as a first-class file type and reach the browser
through the extension's own cache, so the palette opens instantly and syncs
behind the user's back.

**Console — `.bookmarks.json`.** A new template in the New File wizard, wired the
same way every other widget type is: `BookmarksLogic` (parse/serialize plus
`addBookmark`, `deleteBookmark`, `filterBookmarks`, `collectTags`),
`BookmarksWidget` for the four tile modes, and `BookmarkAddForm` behind the focus
view's ADD BOOKMARK tab. The compound extension is registered in the three places
that derive one from a path — `layout.store.getChildren`, and `MainApp`'s
`dashboardTiles` and `computedActiveTile` — plus `Dashboard`'s `renderFile`
allow-list, so the file behaves identically on the dashboard, in Files view and
in focus mode. The file is a JSON object: `{ bookmarks: [{ id, title, url, tags,
createdAt, updatedAt }], updatedAt }`, all timestamps ISO strings, matching its
`browser.pinnedtabs.json` sibling.

Only `http(s)` entries survive parsing, in both apps. The file is remote input
that ends up as a clickable link and, in the extension, as a tab — a
`javascript:` entry must never get that far. `addBookmark` also rejects a page
already in the file, comparing canonical URLs so `https://x.com` and
`https://x.com/` are the same page.

**Extension — a cache, not a fetch.** `GET_BOOKMARKS` answers from
`chrome.storage.local` and only blocks on GitHub when there is no usable cache;
a cache older than 15 minutes is served anyway and refreshed in the background,
and an alarm syncs every 15 minutes regardless. GitHub's own `ETag` is replayed as
`If-None-Match`, so an unchanged file answers 304 — which GitHub does not bill
against the rate limit. The cache carries the repo it came from, which is what makes a repo switch
in the popup self-invalidating; a new token drops it outright, since that can
mean a different account.

**Extension — the palette.** `Ctrl+Shift+Space` (`Command+Shift+Space` on macOS)
is an extension command, which only the service worker can hear, so it relays to
the active tab and the content script toggles the palette there. The palette is
plain DOM in a shadow root rather than a Preact island: nothing of the page's CSS
reaches it and none of ours reaches the page. Bookmark titles are set as
`textContent`, never markup.

Searching bookmarks is local against the cached list and ranks a title prefix
above a title substring, then tags, then the URL. Searching the repo is a
separate, explicit act: `Tab` on the typed query fires exactly one
`search/code` request. That endpoint's ~10 req/min budget punishes bursts, and
the console's `SearchModal` already pays for debounce-and-retry around it, so the
palette never calls it while typing at all. Typing again drops the previous
query's repo results rather than showing them next to fresh bookmark matches.

Opening a result goes through the worker (`OPEN_URL`), which re-checks the scheme
before creating a tab — the palette runs in the page, so the URL it sends is
page-influenced.

Demo mode seeds `.kh/browser.bookmarks.json` on the Reading dashboard, so the
widget is visible without a repo, and `demo.test.ts` guards that file's shape
against the parser like it does the other widget formats.

Checks: `tsc --noEmit` clean in `@lifosy/core`, `@lifosy/ui` and
`@lifosy/app-console`, `tsc -b` clean in the extension; biome clean in all three
packages and on every file added here; console vitest 82 of 82 (19 new, for the
bookmarks logic), extension vitest 100 of 100 (45 new, across the cache/search
module, the worker messages and the palette in jsdom); `@lifosy/ui`, console and
extension builds green. `turbo` itself cannot spawn child processes in this
sandbox ("Exec format error"), which is why the per-package scripts were run
directly — it fails the same way on `@lifosy/config`'s `echo`.

## 2026-09-16 — cascivo 1.3.0: the editor gutter stops drifting

`@cascivo/{charts,core,editor,react}` 1.2.0 → 1.3.0, `@cascivo/tokens` 1.1.0 → 1.1.1
(`@cascivo/i18n` follows transitively). `@cascivo/themes` is already at its
latest, 1.0.0.

The fix is in `CodeEditor`'s gutter. Until 1.2.0 the line numbers were a
separate flex column next to the scrolling `<pre>`, kept in step by JS
scroll-sync — which is what drifted. 1.3.0 folds them into the highlight
layer's own CSS grid, as a `position: sticky` first column over a
`--cascivo-editor-gutter-width` backdrop, so the browser keeps them aligned
and there is nothing left to sync. The current-line highlight splits in two
(`currentLine` plus a `currentLineGutter` band) and now tracks soft-wrapped
rows via `grid-row`, not just a `1lh` transform.

The public API does not move: the only `index.d.ts` change is a doc comment on
the gutter ref. `Editor` (`packages/ui`) and `CodeMirrorEditor`
(`apps/console`) carried no workaround for the old behaviour, so neither
needed an edit — both drive the same `applyEdit` / `onValueChange` /
`onSave` seam as before.

One wrinkle in landing it: pnpm 12 defaults `minimumReleaseAge` to 1440
minutes and the 1.3.0 tarballs were minutes old, so a cold-cache
`pnpm install` refused the lockfile with `ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION`
(reproduced against a fresh `XDG_CACHE_HOME` — the verification result is
cached globally, so a warm machine passes and hides it). `pnpm-workspace.yaml`
therefore carries a `minimumReleaseAgeExclude` list pinning those six exact
versions. It is dead weight once they age past the cutoff, on 2026-09-17 —
delete it then.

Checks: `tsc --noEmit` clean in `@lifosy/ui` and `@lifosy/app-console`; biome
clean in both; console vitest 63 of 63, plus the two cascivo spike suites
(5 of 5) that mount the real `CodeEditor` under Preact; `@lifosy/ui` and
console builds both green.

## 2026-09-16 — `apps/cli` gains a `fix` script

`fix` is `cargo fmt`, so the crate now takes part in the repo-wide `fix` task
instead of being skipped by it. The Rust toolchain has no equivalent of biome's
`--unsafe` lint fixes, so this is formatting only; `cargo clippy --fix` is a
different proposition and is not wired up.

This restores the symmetry with the JS packages across both entry points:

| | JS packages | `apps/cli` |
|---|---|---|
| `pnpm run lint` on drift | fails | fails |
| `pnpm run verify` on drift | `fix` repairs it, passes | `fix` repairs it, passes |

Before this, `verify` failed on unformatted Rust, because `fix` skipped the
crate and `lint`'s `cargo fmt --check` was the first step to see it. Verified
both ways against a deliberately unformatted function: standalone `lint` still
exits 1 and names the line, while `verify` exits 0 having rewritten the file.

Note that a `verify` run which repairs drift leaves the repair in the working
tree — the same as it has always done for the JS packages. Commit it.

## 2026-09-16 — `lint` checks Rust formatting

`apps/cli`'s `lint` is now `cargo fmt --check && cargo clippy`. `fmt --check`
runs first because it needs no compile, so drift is reported in well under a
second instead of after a clippy build. It names the offending file and line:
`Diff in apps/cli/src/main.rs:83`.

This is the piece that actually catches formatting drift — `cargo fmt` on its
own rewrites and exits 0. Together with the `rust-toolchain.toml` pin, the
check is meaningful: without a pinned rustfmt it would fail on contributors
whose stable formats differently.

Standalone `pnpm run lint` therefore fails on unformatted Rust. Inside
`pnpm run verify` it does not, because the `fix` step repairs it first — see
the entry above.

## 2026-09-16 — `cargo fmt` failures stop being swallowed

`apps/cli`'s `format` script was `cargo fmt || true`; it is now plain
`cargo fmt`, matching every other package, whose `format` is an unguarded
`biome check --write`.

What this does and does not buy: `cargo fmt` *writes*, so it exits 0 on
badly-formatted code — dropping `|| true` does not make `pnpm run verify` catch
formatting drift. What it catches is rustfmt failing outright: a parse error, a
missing component, a toolchain that will not resolve. Verified against a file
with an unclosed delimiter — `|| true` exits 0 and prints the error into the
void, without it the script exits 1.

Catching drift needs `cargo fmt --check` in `lint`, added in the entry above.

## 2026-09-16 — pin the Rust toolchain, normalise `cargo fmt`

`pnpm run verify` left nine `apps/cli/src/*.rs` files modified on every run: the
committed Rust had drifted from `cargo fmt`, and verify's `format` step
(`cargo fmt || true`) silently rewrote it each time. The files are now formatted,
so a clean tree stays clean.

The drift is only worth fixing alongside a pin. rustfmt's output changes between
releases and `apps/cli` had neither a `rustfmt.toml` nor a toolchain file, so the
formatting depended on whichever stable each contributor happened to have —
reformatting on one machine would just be undone on the next. `apps/cli/rust-toolchain.toml`
now pins `1.94.1` with the `rustfmt` and `clippy` components, which rustup
resolves and fetches automatically.

Formatting only; the diff is line-wrapping and `cargo test` passes unchanged.

## 2026-09-16 — `.prompts.md`: a prompt library in one searchable file

A new file type for storing reusable prompts. One file holds many prompts; each
has a title, tags and the prompt text. Format and the full search contract are
documented in [`doc/prompts-format.md`](prompts-format.md).

The format is one H2 per prompt with tags inline on the heading line:

```markdown

## Refactor to hooks #react #refactor

Convert the class component below into a function component using hooks.
```

The shape is driven by the requirement that a third-party service reading the
raw file can search it easily. Everything identifying a prompt — its title, its
tags, its position — sits on one line, so `grep -n '^## '` lists the whole
library in a single pass and `grep -n '^## .*#react'` filters by tag. No index
file, no JSON sidecar, no parser needed on the reading end. GitHub's code-search
API only reports *which file* matched, so an index-free line-greppable layout is
what actually makes the file searchable from outside.

Considered and rejected: a markdown table (one row per prompt greps perfectly,
but prompt bodies are multi-line and would need `<br>` and `|` escaping) and
fenced YAML blocks (needs a YAML parser, and smuggles a non-markdown format into
an `.md` file). Per-prompt YAML frontmatter is not an option at all — frontmatter
is document-scoped, so one file can only carry one block.

The single escaping rule: a body line starting with `## ` is written as `\## `,
a standard markdown escape that renders literally and round-trips losslessly.

- **`PromptsLogic.ts`** (`packages/ui`): `parsePrompts` / `serializePrompts` /
  `addPrompt`. Tags use the same `#([\w-]+)` convention as `.todos.md` and
  `.actionlog.md`, and are stripped from the title into a `tags` array on parse,
  then re-appended on serialize — the same split `TodoLogic` does.
- **`PromptsWidget.tsx`**: search across titles/bodies/tags, frequency-sorted
  tag cloud filter, click-to-expand bodies, and a copy button per prompt in
  every mode. `SMALL` lists the first 10, `FOCUS` is the full searchable view.
- **`PromptsAddForm.tsx`**: title, comma-separated tags, prompt body. Tags typed
  straight into the title are merged with the form's tags and deduplicated.
- Wired into the type-dispatch sites the other widget types use: the
  `NewFileWizard` template list, both extension ladders and the focused-tile
  flags in `MainApp`, the compound-extension mapping in `layout.store`, and the
  `renderFile` allowlist in the console's `Dashboard`.
- 20 parser tests in `apps/console/src/prompts-logic.test.ts` covering multi-line
  bodies, fenced code, CRLF, empty bodies, duplicate titles, the `\##` escape,
  and parse/serialize round-trip idempotence.

Scoped to the widget deliberately: no cross-file "Prompts" nav view, and the
existing one-file-per-prompt `ref:` link on todos (`TodoLogic`) is untouched.

## 2026-09-15 — cascivo 1.x

The six `@cascivo/*` packages move off 0.x: `core` 0.2.3, `react` 0.3.8,
`charts` 0.3.4 and `editor` 0.2.6 → **1.2.0**; `themes` 0.2.7 → **1.0.0**;
`tokens` 0.3.5 → **1.1.0**. `@cascivo/i18n` arrives as a new transitive
dependency of `react`, `charts` and `editor`.

Nothing this repo imports changed shape. The four wrappers in `@lifosy/ui`
(`Button`, `Input`, `StackedBarChart`, `DonutChart`) and the two `CodeEditor`
call sites compile and render untouched: `ButtonProps`, `InputProps`,
`StackedRow`, `PieChartDatum`, `toStackedSeries` and `CodeEditorProps` are all
additive across the jump (mostly new `ariaLabel`/`label` aliases and a `tooltip`
prop on `PieChart`). The two renames 1.x does ship — `Calendar*` →
`CalendarHeatmap*`, `Text`/`TextProps` → `ChartText`/`ChartTextProps`, and
`BarChart`'s `xTicks`/`yTicks` → `valueAxisTicks`/`categoryAxisTicks` — land on
exports the repo never used.

The Preact bridge survives intact, which was the real risk. `@cascivo/core`
still takes `signal`/`computed`/`effect`/`batch`/`useSignal`/`useComputed`/
`useSignalEffect` from `@preact/signals-react` and `useSignals` from
`@preact/signals-react/runtime`, so the alias onto `@preact/signals` plus the
no-op `useSignals` shim still covers the whole surface. Both spike suites pass
unchanged. The peer range tightened to `@preact/signals-react >=3.0.0`; the
console already pins `^3.10.2`.

**The one thing that did need a fix: `cascivo.reset`.** 1.x publishes a
canonical layer order (`@cascivo/tokens/src/layers.css`) and, for the first
time, ships content in its lowest layer — `box-sizing: border-box` on `*` and
`body { margin: 0 }`. Cascade layers rank by first appearance, and the console's
guard in `index.html` named only four cascivo layers, so the newcomer was being
appended *last*: the layer Cascivo documents as "the floor" was outranking
Tailwind's utilities and `cascivo.component`. Both the authoritative declaration
in `apps/console/index.html` and its mirror in `apps/console/src/index.css` now
name `cascivo.reset` first. No live regression today — the reset's two
declarations match Preflight's, and nothing in the app uses `box-content` — but
the next utility that fought it would have lost silently.

The rest of the CSS contract is unchanged: no `--cascivo-*` token was removed
(207 → 228, purely additive), `@cascivo/themes/dark.css` still wraps in
`@layer cascivo.theme`, and every stylesheet entry point the repo imports still
resolves. The brand bridge in `packages/ui/src/cascivo.css` is unlayered, so it
keeps winning regardless.

Verified: `@lifosy/ui` and `@lifosy/app-console` build, `tsc --noEmit` clean
across the workspace, Biome clean on the console, 43 unit tests and 5 spike
tests green.

## 2026-09-13 — turbo 2.10.12

`turbo` moves from `^2.9.18` to `^2.10.12`. The floor was the only thing that
moved: `^2.9.18` already resolved to 2.10.12, so the lockfile changes by exactly
the one specifier line.

`@turbo/codemod migrate` reports **no required codemods** for the jump. The one
transform it runs anyway rewrites `$schema` in `turbo.json` to the version-pinned
`https://v2-10-12.turborepo.dev/schema.json` — the form turbo has published the
schema in since 2.7.5. An editor now validates the file against the exact version
the repo pins rather than against whatever is current, which is the point: a key
that only exists in a later turbo stops reading as valid here.

Nothing else in the 2.7 → 2.10 notes reaches this repo. The daemon 2.9 removed
from `turbo run` and `turbo watch` was never configured; `--parallel`,
`turbo-ignore` and the web UI mode 2.10 dropped appear nowhere in the workspace
or in CI.

## 2026-09-13 — pnpm 12: install it before the first `pnpm install`

The pin alone is not enough, and the README prerequisites now say so. pnpm 12.4.1 cannot
be provisioned by an older pnpm: the bootstrap runs
`pnpm add pnpm@12.4.1 --allow-build=@pnpm/exe`, but the `preinstall`/`postinstall`
scripts belong to the `pnpm` package rather than to `@pnpm/exe`, so the allowance misses
the thing that actually builds. A pnpm that enforces build approval then refuses it and
the install dies with `ERR_PNPM_IGNORED_BUILDS` — reproduced verbatim against pnpm 10.11.0.

Verified working: `corepack enable` (fetches the pinned binary directly, no `pnpm add`
step) and `npm install -g pnpm@12.4.1`.

## 2026-09-13 — pnpm 12

`packageManager` moves from pnpm 10.28.0 to 12.4.1, and two things had to move
with it.

- **`onlyBuiltDependencies` → `allowBuilds`.** pnpm 11 removed the allowlist
  form. The replacement asks for an explicit `true`/`false` per dependency, and
  an unanswered build script now fails the install rather than being silently
  skipped. `@biomejs/biome`, `esbuild` and `sharp` all become `true`, so
  nothing that used to build stopped building.
- **turbo floor `^2.7.4` → `^2.9.18`** (resolving to 2.10.12). pnpm 12 writes
  the pinned package manager into the lockfile as a second YAML document
  holding `packageManagerDependencies` and the `@pnpm/exe.*` platform binaries.
  The locked turbo 2.8.x cannot read that: `deserializing from YAML containing
  more than one document is not supported`, after which it carries on with
  change detection and `turbo prune` degraded. It is a warning, never a
  failure, so it would have rotted unnoticed.

The dependency graph itself is untouched — no resolution moved.

Checks: `turbo build` 6 of 6; `pnpm check` (lint + check-types) 8 of 8 from a
cold cache; `pnpm format` 5 of 5. The workflows read the pnpm version from
`packageManager`, so `template-deploy-to-cloudflare.yaml` needed no edit.

## 2026-09-13 — Pinned tab groups: edit mode, full-height Load button

- **Load / Update** now fills the row: a fixed 96px wide button stretched to the card's content
  height (44px inside the card's `p-2`), instead of a 10px label in `py-1 px-2`. Verified in a
  headless render of the popup at its real 350px width.
- **Edit mode**: an Edit/Done toggle in the section header. By default a group row is only its
  name and that button. Rename, Delete, ↑/↓ and the `3 tabs · Sep 1, 2026` line are rendered
  only in edit mode, where the Load/Update button is not — the two sets never compete for the
  same row. Leaving edit mode also drops a half-finished rename or delete confirmation.
  **Save current** stays visible in both modes, since it creates a group rather than editing one.
- The delete confirmation moved from a second line inside the row to replacing the row, like the
  rename field already did; at 350px a name plus "Delete?" plus two buttons did not fit.
- **Tests**: 55 (was 51) — the first component tests in this app, rendering the panel against a
  stubbed `chrome.runtime` and asserting what each mode shows. `vitest.config.ts` gained explicit
  `esbuild.jsx` settings because vitest does not read `tsconfig.app.json`'s preact JSX config.

## 2026-09-09 — Fix "message port closed" on rename; reorder tab groups

- **Bug**: renaming a group failed with *"The message port closed before a response was
  received."*
  - **Root cause**: not the handler. A new `service-worker.test.ts` drives the real
    `onMessage` listener against a mocked `chrome`/`fetch` and shows it responds on every
    path — success, a failing GitHub read, a rejected fetch, an empty name. The failure is
    MV3 collecting the idle service worker (~30s) and the waking message losing the port in
    the teardown race. Rename is the flow that exposes it because it is the only one with a
    long human pause — click Rename, read, type a name — between the popup's previous
    message and the write.
  - **Fix**: the popup opens a `chrome.runtime.connect` port on mount and disconnects on
    unmount, and the worker accepts it via `onConnect`. An open port keeps the worker alive
    for the popup's lifetime, so no request can race its teardown.
  - Also fixed: pressing Enter in the rename field bypassed the emptiness check that
    disables the Save button, so it round-tripped to the worker just to fail validation.
- **Reorder**: each row gained ↑/↓ buttons; order is the group order in the repo file.
  `moveGroup` swaps with the neighbour and deliberately returns the *same config object* at
  either end of the list, which lets the worker skip the write and avoid an empty commit.
  The buttons are disabled at the ends, so that path is defensive only.
- **Tests**: 51 cases (was 37) — six for `moveGroup` (both directions, `updatedAt` stamping,
  the no-op identity return, non-mutation of the input, missing group) and seven driving the
  service worker's message listener end to end.

## 2026-09-09 — Pinned tab groups: rename and delete

- **Rename** edits a group's name in place from the popup row, keeping its id, tabs and
  `createdAt`. It reuses `putGroup`, so no new write path was needed.
- **Delete** removes the group from `.kh/browser.pinnedtabs.json` behind an inline two-step
  confirmation — the row turns into "Delete this group?" rather than firing on one click,
  since the write is destructive and lands in the repo. Deleting only forgets the entry; the
  window keeps whatever it currently has pinned.
- Deleting the group a window was running needs no extra cleanup: the session-stored active
  group is already validated against the group list before use, so it falls straight through
  to `matchGroup` on the next read.
- **New pure helpers**: `removeGroup` (throws, naming the group, when it is already gone) and
  `normalizeGroupName`, which now backs both "save as new" and rename so the two cannot drift
  on whitespace or empty-name handling. Tests grew from 34 to 37 cases.

## 2026-09-09 — Pinned tabs: multiple named groups per repo

- **Feature**: `.kh/browser.pinnedtabs.json` now holds *many* named groups instead of one
  flat list. The popup renders each group with its name, tab count and creation date, and
  marks the one the current window is running.
  - **Load** makes the window's pinned set *equal* the group — it opens what is missing and
    **unpins** (never closes) pinned tabs the group does not contain. Without this, switching
    from one group to another left the union pinned, which broke detection and made the next
    save write both groups' tabs into one.
  - **Update** writes the window's pinned tabs back into the loaded group, keeping its id,
    name and `createdAt`.
  - **Save current** stores the window's pinned tabs as a new, named group.
- **Detecting the loaded group** uses two tiers, because neither alone is sufficient:
  - `chrome.storage.session` remembers which group each window loaded. Chrome clears session
    storage on restart — the same lifetime as the window ids it is keyed by — so a remembered
    entry can never survive into a *reused* window id and point at the wrong group.
  - When there is no memory (after a restart, or a window loaded into by hand), `matchGroup`
    scores each group by the share of its tabs currently pinned and claims the best above 50%.
    This still identifies the group after the user has edited a pinned tab, which is exactly
    when the "update the correct group" requirement bites.
- **Migration**: `parsePinnedTabs` still accepts the previous `{ tabs: [...] }` shape and folds
  it into a single group (`id: "default"`, name "Pinned tabs"), so files written by the first
  release keep working untouched.
- **Schema**: groups carry `id` (a `crypto.randomUUID()`), `name`, `createdAt` and `tabs`; the
  file keeps a top-level `updatedAt`. Malformed groups throw an error naming the offending
  entry rather than being silently dropped.
- **Tests**: `pinned-tabs.test.ts` grew from 15 to 30 cases, covering v1 migration, group
  put/find, unpin selection, and the match scoring (including tie-breaking and empty groups).

## 2026-09-03 — Chrome pinned tabs synced through the GitHub repo

- **Feature**: the browser extension popup gained a **Pinned Tabs** section with
  *Load* and *Save current*, backed by `.kh/browser.pinnedtabs.json` in the active
  repo (matching the existing `.kh/<name>.<type>.<ext>` data-file convention).
  - *Save current* snapshots the pinned tabs of the current window and **replaces**
    the file, so unpinning a tab and saving again drops it.
  - *Load* opens every stored tab pinned in the current window, skipping URLs that
    are already open — repeated loads are a no-op rather than a duplicate storm.
- **Implementation**:
  - `src/background/pinned-tabs.ts` holds the pure logic (parse/serialize, tab
    projection, already-open de-duplication) so it is unit-testable without Chrome;
    `pinned-tabs.test.ts` covers it (15 cases, run under the extension's vitest).
  - `service-worker.ts` gained `LOAD_PINNED_TABS` / `SAVE_PINNED_TABS` handlers plus
    `githubReadFile` / `githubWriteFile`. The existing `githubUpsertFile` *appends*,
    which is wrong for a snapshot document, so the new helpers replace file contents
    whole. They also base64 round-trip through `TextEncoder`/`TextDecoder` instead of
    the deprecated `escape`/`unescape` pair, keeping non-ASCII tab titles intact.
  - `manifest.ts` adds the `tabs` permission — `activeTab` only exposes the URL of the
    tab the popup was opened from, not every pinned tab.
- **Safety**: the repo file is remote input, so `isOpenableUrl` restricts restored tabs
  to `http`/`https`; a `javascript:` or `file:` entry committed to the repo is dropped
  rather than navigated to.

## 2026-07-18 — `/kb-agent-capture`: agent-driven capture, auto-scaffolded into the KB repo

The payoff of the native-sdk automation server, delivered through the **same
scaffold mechanism as the other `/kb-*` commands** so it lives in the user's KB
repo (not this one) and auto-updates on version bump.

- **kb-skills.ts → v2.1.0**: new `KB_AGENT_CAPTURE_SKILL` added to both
  `getScaffoldFiles` and `getSkillOnlyFiles` as
  `.claude/commands/kb-agent-capture.md`, so `updateSkillsIfNeeded` writes it into
  every initialised KB repo. Teaches a Claude session to capture by *driving the
  `kh-capture` window* via the automation server (`native automate
  wait/assert/snapshot/widget-click`) — open, type, submit, assert `captured ✓` —
  framed as both an agent action and the app's end-to-end acceptance test.
  Self-contained; falls back to `cli capture`. Tests + KBCommandsModal +
  Cheatsheet Slash-Commands tab updated to match.
- **`apps/kh-capture-native/scripts/agent-capture.sh`**: the local reference
  driver / acceptance-test harness for the app, degrading gracefully to
  `cli capture` on any missing/failed automate step (each call `timeout`-guarded).
- Removed the earlier hand-placed `.claude/skills/kb-agent-capture/SKILL.md`
  (single source of truth is now the scaffold).
- Experimental: depends on the app compiling with `native build -Dautomation=true`;
  input-dispatch subcommand + assertion regex flagged `VERIFY(api)`.

## 2026-07-18 — Native-sdk capture app: self-contained (drop the `cli` dependency)

Next step for the native-sdk experiment: make it stand alone instead of shelling
out to `cli capture`.

- **Direct GitHub API** (`src/main.zig` rewritten): `initEffects` reads the CLI's
  `~/.config/cli/auth.json` via `fx.readFile` (path resolved from `$HOME` /
  `$XDG_CONFIG_HOME`, token + `active_repo` extracted with a small allocator-free
  JSON scanner); submit builds the OKF markdown + base64 JSON body and PUTs it to
  the contents API via `fx.fetch`. Capture builders (slug, `std.time.epoch` date,
  base64) are plain Zig std.
- **Offline interop**: on a failed push the note is written as markdown into the
  **CLI's own spool dir** (`fx.writeFile`), so `cli capture`'s existing flush
  picks it up next run — the two capture paths rescue each other; nothing is lost.
- **app.zon**: dropped `command` (no more spawn); added placeholder `net`/`fs`
  permissions (VERIFY — the docs don't publish exact strings for network/file
  effects).
- **README**: rewritten for the self-contained architecture; documents enabling
  the **automation server** (`native build -Dautomation=true` + `native automate`)
  as the differentiator, and refreshed the `VERIFY(api)` reconciliation table.
- Still doc-derived / not compiled here; the previous `fx.spawn` thin-shell
  variant remains in git history.

## 2026-07-18 — Experiment: native-sdk capture app (`apps/kh-capture-native`)

Stage 2, running in parallel with the shipped `cli capture` + wofi overlay — a
place to evaluate [native-sdk](https://native-sdk.dev) (Zig core).

- **Thin GUI over the tested CLI**: a native-sdk window (`src/app.native` markup +
  `src/main.zig` Zig core) that, on submit, spawns `cli capture <text>` via the
  `spawn` effect. The Rust CLI keeps ownership of auth + offline spool + retry, so
  the app inherits offline-safety and duplicates no push logic. Manifest in
  `app.zon`; always-on-top/float/center delegated to Hyprland window rules.
- **Honest status**: doc-derived, **not compiled** against a live toolchain (no
  Zig/native CLI in the environment). Uncertain symbol names are flagged inline
  with `VERIFY(api)` and tabulated in the app README with a one-command way to
  reconcile against `native init --template zig-core`.
- No workspace impact: Zig-core app has no `package.json`, so pnpm/turbo ignore
  it. Documented upgrade path: drop the CLI dependency by calling the GitHub API
  via `fx.fetch` + reading `auth.json` via `fx.readFile`; the automation server is
  the reason to prefer native-sdk over Tauri if it graduates.

## 2026-07-18 — Desktop quick-capture: `cli capture` + Hyprland overlay (offline-safe)

Stage 1 of OS-level capture on Linux/Hyprland — reuses the CLI's auth + push
instead of a new app (on Wayland the compositor owns the hotkey, so a native
framework wouldn't have helped the hard part anyway).

- **`cli capture` subcommand** (`apps/cli/src/capture.rs`, wired in `main.rs`):
  resolves text from args → piped stdin → `$EDITOR`. **Spools every capture to a
  local file _before_ pushing**, so an offline/failed push never loses a thought;
  the next capture flushes the whole spool to `.kh/raw/`, oldest first, with
  retry + backoff.
- **github.rs refactor**: extracted `build_kb_note(text) -> (filename, content)`
  (freezes capture-time timestamp/date so offline captures keep their real time)
  and a generic `put_file`; `create_kb_note` now composes them (TUI `k` behaviour
  unchanged).
- **Overlay** (`apps/cli/scripts/`): `kh-capture` (wofi → fuzzel → zenity, returns
  typed text and pipes to `cli capture`), `hyprland-kh-capture.conf` (`Super+K`
  bind + optional floating-terminal multi-line variant with window rules), and a
  `README.md` setup guide.
- Docs: README (subcommands, desktop-capture section, spool dir), documentation.md
  (`cli capture` usage), Cheatsheet Quick-Capture tab.

## 2026-07-18 — Knowledge base: capture-everywhere + journal-as-derived-artifact + cheatsheet

Reworked the knowledge base around low-friction capture and an auditable,
re-buildable wiki. Concept summary in the "How it works" section of the
Cheatsheet page (`/cheatsheet`).

- **Pipeline (KB skills → v2.0.0, `apps/console/src/lib/kb-skills.ts`)**:
  - `/kb-ingest` now appends every capture **verbatim** to a monthly journal
    `.kh/journal/YYYY-MM.md` (single `# YYYY-MM` heading, one
    `## [YYYY-MM-DD HH:MM] Title` section per capture) in addition to compiling
    the deduplicated wiki. The journal is the human-readable log; the wiki is the
    synthesized view.
  - **Raw captures are immutable**; ingestion only flips `processed` and copies
    the body into the journal — a bad compile is recoverable from git.
  - **Provenance**: every wiki page carries a `## Sources` section linking claims
    back to their journal entry / raw file. `/kb-lint` now flags missing sources
    and topic drift (near-duplicate pages).
  - **Canonical Topics** list in `schema.md` steers ingest toward merging rather
    than fragmenting. Schema frontmatter is OKF-aligned (`type` field on captures
    and wiki pages). Added `.kh/journal/.gitkeep` to the scaffold; refreshed
    `CLAUDE.md` template and documented running ingest/index on a routine.
- **Capture everywhere** (all write to `.kh/raw/` with `type` frontmatter):
  - CLI: new `k` — "New knowledge note" menu item + `create_kb_note`
    (`apps/cli/src/github.rs`, `app.rs`) writing an OKF-aligned file to
    `.kh/raw/`, zero required structure.
  - Console: `/quick-knowledge` page (`QuickKnowledgePage.tsx`) + PWA manifest +
    home-screen shortcut (QUICK_ROUTES, vite `shortcuts`). Free-text only; the
    first line becomes the title.
  - Extension `PIN_ARTICLE` and console `addRawNote` now stamp `type:`
    (`article` / `note`); `/kb-session` stamps `type: session`.
- **Cheatsheet page** (`CheatsheetPage.tsx`, `/cheatsheet`): tabbed reference —
  Knowledge Base (how the wiki works, required), Quick Capture, CLI Keys, Slash
  Commands. Reachable from the Magic Menu (`onCheatsheetClick` plumbed through
  `packages/ui/.../MainApp.tsx`).

## 2026-07-12 — Fix persistent cmd+k search CORS failures by cutting request volume

- **Root cause (confirmed)**: `SearchModal.tsx` fired two concurrent
  `/search/code` requests per debounced keystroke against GitHub's code-search
  endpoint, whose dedicated limit is ~10 req/min even when authenticated. Its
  limiter rejections arrive without CORS headers, so the browser reports an
  opaque "Failed to fetch" / CORS error instead of a 403. #113's trailing-space
  theory was invalid — the Fetch spec strips trailing whitespace from header
  values, so auth was never broken.
- **Fix**:
  - New pure `matchFilenames()` (`packages/ui/src/LifeOS/Organisms/search-filename-matcher.ts`)
    resolves filename matches locally from the already-loaded `githubFileStore`
    tree — zero API calls, instant, works while throttled. Prefix matches rank
    above substring matches.
  - `SearchModal.tsx` now issues a **single** content-search request per
    debounce (down from two), aborts the in-flight request when the query
    changes or the modal closes (via `AbortController`), and no longer needs
    `Promise.allSettled`. Removed the dangling trailing `%20` from the query.
  - Unit tests in `apps/console/src/search-filename-matcher.test.ts` (run under
    console's vitest, importing the matcher via relative path like
    `navbar-config.test.ts`).

## 2026-07-11 — Investigation + fix plan for persistent cmd+k search CORS failures

- **Symptom**: after both #112 and #113 the cmd+k search still fails — the
  content `/search/code` request returns data while the parallel
  `filename:` request is blocked by CORS ("No 'Access-Control-Allow-Origin'
  header").
- **Finding**: #113's premise was wrong — the Fetch spec strips
  leading/trailing whitespace from header values before sending
  (`new Headers({Authorization: 'Bearer abc '})` → `'Bearer abc'`), so the
  trailing space never reached the wire and auth was never broken. The real
  root cause is request volume: two concurrent `/search/code` requests per
  debounced keystroke against the code-search endpoint's dedicated
  10 req/min (authenticated) limit; GitHub's limiter rejections arrive
  without CORS headers and surface as opaque CORS errors.
- **Plan**: `docs/superpowers/plans/2026-07-11-searchmodal-cors-fix.md` —
  replace the `filename:` API request with local matching against the
  already-loaded `githubFileStore` tree, keep a single content-search
  request per debounce, and abort in-flight searches on query change.

## 2026-07-11 — Fix real root cause of cmd+k search failures: malformed auth header

- **Symptom**: after PR #112 the cmd+k GitHub code search still failed with the
  same CORS / "Failed to fetch" errors.
- **Root cause**: `SearchModal.tsx` built the auth header as
  `` `Bearer ${githubToken} ` `` — with a **trailing space** after the token.
  That makes the credential invalid, so GitHub ignores the token and treats
  every search request as *unauthenticated*. The Search API's unauthenticated
  quota is only ~10 requests/minute, but the modal fires two requests per
  debounced keystroke, so it exhausts the quota almost immediately and gets
  `403` secondary-rate-limit responses — which arrive without CORS headers and
  surface as the opaque CORS error. PR #112's `Promise.allSettled` + retry
  treated the symptom but couldn't help, because auth was permanently broken and
  every retry burned more of the tiny unauthenticated quota. Every other GitHub
  call in the repo (e.g. `apps/console/src/lib/github-kb.ts`) uses
  `` `Bearer ${token}` `` with no trailing space.
- **Fix**: `packages/ui/src/LifeOS/Organisms/SearchModal.tsx` — removed the
  trailing space so the token is sent correctly and requests use the
  authenticated Search API rate limit, eliminating the throttling that produced
  the CORS errors.

## 2026-07-07 — Harden cmd+k GitHub code search against CORS/rate-limit failures

- **Symptom**: the cmd+k search modal's GitHub code search (e.g.
  `filename:devto repo:urbanisierung/life-os`) started failing in the browser
  with a CORS error ("missing allow origin header").
- **Root cause**: `SearchModal.tsx` fires two direct `fetch()` calls per
  keystroke straight to `api.github.com/search/code` (content search + filename
  search) via `Promise.all`. GitHub's Search API sits behind a stricter
  abuse/rate-limit layer than the rest of the REST API (which the app's other
  GitHub calls go through via Octokit and don't hit this problem); throttled
  responses from that layer can come back without CORS headers, which the
  browser surfaces as an opaque CORS failure rather than a readable 403. Since
  the two searches were joined with `Promise.all`, one failing request wiped
  out both result sets.
- **Fix**: `packages/ui/src/LifeOS/Organisms/SearchModal.tsx` — switched to
  `Promise.allSettled` so a failure on one query no longer discards the other,
  and added `fetchGithubSearchWithRetry`, a single retry with backoff
  (honoring `Retry-After` on 403s, exponential backoff on network/CORS
  failures) before giving up on that query.

## 2026-06-26 — Configurable desktop bottom navbar

- **What**: the desktop bottom navbar items are now configurable from Settings
  instead of being hardcoded. Users choose which destinations appear and in what
  order; the choice is persisted to the repo's internal `.kh` settings file
  (`.kh/.dashboard.config.json`) alongside the rest of the dashboard config.
- **Config**: added `navbar?: NavItemId[]` to `DashboardConfig`
  (`packages/core/src/models/types.ts`) plus the `NavItemId` union. When unset it
  defaults to the historical items — Dashboard, Files, Board, Shortcuts.
- **Catalog**: `packages/ui/src/LifeOS/navbar-items.ts` defines `NAVBAR_ITEMS`
  (id/label/icon) and `DEFAULT_NAVBAR`. Beyond the four defaults it offers the
  other magic-menu destinations: Wiki, Knowledge Base, Action Log, Graph,
  Commits.
- **UI**: `StatusBar` now renders the desktop nav links from a resolved `navbar`
  prop; `MainApp` builds that list from config (mapping each id to its existing
  navigation handler and skipping unwired destinations); `SettingsView` gained a
  "Bottom Navbar" section with enable/disable + reorder controls that write back
  through the standard `onConfigChange` → GitHub persistence path.
- **Tests**: `apps/console/src/navbar-config.test.ts` covers the catalog
  invariants and the default set.

## 2026-06-25 — Fix editor padding/active-line drift (robustly) + per-file language

- **Symptom (recurrence)**: the markdown editor again rendered with no inner
  padding — text/line-numbers flush to the border, no gutter→text gap — and the
  active-line highlight sat one `space-3` (12px) below its row. Exactly the
  cascade-layer bug the 2026-06-24 fix targeted, but back in the production
  build.
- **Root cause**: cascade-layer priority is set by *first appearance*. The
  bundler hoists Cascivo's `@layer cascivo.component` CSS (pulled in as a
  component dependency of the editor) to the very top of the bundle — *before*
  the `@layer …` order declaration that lived in `index.css` (which landed
  ~60 KB later). So `cascivo.component` resolved as the **lowest**-priority
  layer and Tailwind's Preflight (`* { padding: 0 }` in `@layer base`) won,
  collapsing the editor's `padding`/`padding-inline`/`padding-block`. The
  active-line overlay positions via `top: var(--cascivo-space-3)` (a `top`, not
  padding — so *not* reset), while the text lost its matching `padding-block`,
  dropping the highlight by `space-3`. Verified against the real bundle: pre
  padding computed `0px` (broken) → `12px` (fixed).
- **Fix**: declare the cascade order in an inline `<style>` in
  `index.html`'s `<head>` — guaranteed to precede the bundled stylesheet, so it
  wins regardless of how the bundler orders the CSS. The `index.css` statement
  is kept as a (non-authoritative) mirror with an updated comment.
- **Per-file language**: the editor hardcoded `language="markdown"` for every
  file. Added `languageForPath` (`apps/console/src/components/editor/language.ts`)
  and wired it into `CodeMirrorEditor` so the grammar is derived from the file
  extension — `.md`/`.markdown` → `markdown` (so markdown highlighting is
  reliably set), plus `json`/`javascript`/`typescript`/`css`/`html`/`bash` using
  Cascivo's **registered** grammar names (short aliases like `ts`/`js` silently
  fall back to plaintext, so the long names are used); unknown/extension-less
  files default to `markdown` (this app is markdown-centric).
- *Verified*: console `tsc` + Biome clean; `vite build` green; full console
  suite 31/31 (incl. new `language.test.ts`); padding/highlight fix confirmed in
  a browser against the actual production CSS bundle (0px → 12px).

## 2026-06-25 — Nextgen is the default landing page + "try the demo" link

- Added a **"▶ Try the live demo — no signup"** call-to-action next to the
  screencast on both landing pages, linking to
  `https://app.kaihuman.com/demo` (the console's `/demo` deep link that seeds
  the in-memory demo) so visitors can play around themselves.
- **Made the nextgen landing page the production default.** The
  `[PROD] Deploy Landing Page` workflow (`deploy-landing.yml`, which targets the
  `lifosy-landing` Cloudflare Pages project) now builds and deploys
  `apps/landing-page-nextgen` and triggers on `apps/landing-page-nextgen/**`.
  The redundant `deploy-landing-nextgen.yml` (which deployed nextgen to the
  separate `kh-landingpage-nextgen` preview project) was removed. The old
  `apps/landing-page` app remains in the repo but is no longer auto-deployed.

## 2026-06-25 — Auto-generated product screencast on the landing pages

- The **nextgen landing page** demo section previously held a hand-built
  terminal mock + three placeholder "screenshot" panels marked *PLACEHOLDER*.
  Replaced them with a **real, auto-generated screencast** of the app, framed
  as an app window (title bar + `DEMO` badge), autoplaying muted on loop with a
  poster frame. The same player was added to the **original landing page**
  (`apps/landing-page`) right below the hero. Both consume the same asset.
- **Recorder (`apps/landing-page-nextgen/scripts/record-screencast.mjs`):** a
  Playwright script that drives the console's **demo mode** through a scripted
  storyline and records it to each landing page's `public/screencast.webm`
  (+ a first-frame `screencast-poster.jpg`). Run with
  `pnpm --filter @lifosy/landing-page-nextgen screencast` (it reuses a running
  dev server on :4300 or starts one itself).
- **Storyline:** Overview dashboard → Finance → Reading workspaces → Kanban
  board → todo analytics → action log → wiki → files browser + markdown editor
  → back to Overview. A synthetic on-screen cursor (the recorded video has no
  real pointer) glides and pulses on clicks for legibility.
- **Seamless loop:** the clip is recorded so it begins *and* ends on the exact
  same Overview frame (cursor centred, held a beat); ffmpeg then trims off the
  leading `/demo` load and re-encodes (VP8), so wrapping from the last frame
  back to the first is invisible. ffmpeg is auto-discovered (Playwright's
  bundled binary, `FFMPEG_PATH`, or `ffmpeg` on PATH); without it the raw clip
  is shipped un-trimmed.
- **Key constraint:** demo data lives only in memory and is wiped by a full
  page reload, so every transition after the initial `/demo` load is done
  client-side via `history.pushState` + a `popstate` event (which
  preact-router listens to) — never a fresh navigation.
- **Format:** VP8 WebM (≈3.7 MB, 1440×900, ~51 s). The poster image is the
  graceful fallback for browsers without WebM support.
- Added `playwright` as a root devDependency.
- *Verified*: both landing-page builds bundle the video + poster into `dist/`
  with correct `<video>`/`<source>` references and zero remaining placeholder
  markup; first and last video frames are the same Overview view; both built
  pages render the screencast playing in its frame.

## 2026-06-25 — Demo mode (in-memory, seeded data)

- Added a **demo mode** so the console can be shown (e.g. for a screen
  recording) with realistic data and no GitHub account. Entered via a **"View
  demo"** button on the login screen or the **`/demo`** deep link. All data is
  generated, lives only in memory, and disappears on refresh — edits and saves
  during the session operate on the temporary in-memory store.
- **Mechanism (no store/widget changes):** every read/write already funnels
  through the `githubService` singleton. It is now a small `Proxy` façade that
  routes each call to either the real Octokit-backed service or a new
  `InMemoryGithubService` (a seeded `Map<path,{content,sha}>` returning
  Octokit-shaped responses), based on a global `demoMode` signal
  (`packages/core/src/demo-mode.ts`).
- **Ephemerality:** durable writes are skipped while `demoMode` is on — the
  auth/profile persistence effects early-return, and the file store's
  IndexedDB handle is wrapped so `put`/`delete`/`get`/`getKey` become no-ops.
  No fake token or repo ever touches localStorage/IndexedDB.
- **Seed (`packages/core/src/demo/seed.ts`):** a fake repo + user and a virtual
  filesystem dated relative to "now", including a `.kh/.dashboard.config.json`
  wiring three workspaces (Overview / Finance / Reading) to one of every widget
  (todos + Kanban inbox, time-tracking, habits, events, action log, timezones,
  board overview, budget, stocks, consumption, data-collection, read-it-later,
  RSS) plus plain notes for the file browser.
- **Orchestration:** `enterDemoMode()` / `exitDemoMode()` in
  `stores/demo.store.ts`; console wires the login button and a `/demo` route
  (`pages/DemoEntry.tsx`).
- *Verified*: 28 console tests pass (seed integrity, format contracts,
  in-memory service round-trip); Overview, Finance, Board and Analytics all
  render via the real app with zero console errors. Added `fake-indexeddb`
  (root devDependency) so store-importing tests run under jsdom.

## 2026-06-25 — Switch to @cascivo/react 0.3.7 (per-component CSS, no monolith)

- `@cascivo/react@0.3.7` ships each component prebuilt with its CSS co-located
  (`button/button.js` → `button.module.js` → `import './button.css'`) and
  `sideEffects: ["**/*.css"]`. Importing a component now pulls in only that
  component's CSS automatically — the 252KB aggregate `styles.css` is only needed
  for no-bundler/CDN setups (per the library's own README).
- Reverted the interim copy-paste vendoring: deleted
  `packages/ui/src/components/cascivo/{button,input}.tsx` and
  `cascivo-components.css`, and pointed the `@lifosy/ui` Button/Input wrappers
  back at `@cascivo/react` (re-added as a `@lifosy/ui` dependency, `^0.3.7`).
  Dropped the corresponding `cascivo-components.css` imports (console
  `index.css` + Storybook) and the `./cascivo-components.css` package export.
- `InputProps` now extends `JSX.InputHTMLAttributes` (was `HTMLAttributes`) so
  `placeholder`/`value`/etc. type-check; still omits the numeric `size` (collides
  with Cascivo's `'sm'|'md'|'lg'`). Fixes a pre-existing story type error that
  the dts build never surfaced. The `Input` wrapper drops the unused `forwardRef`
  (no caller forwards a ref to it).
- Also bumped `@cascivo/editor` 0.2.1→0.2.2 and `@cascivo/charts` 0.3.0→0.3.1.
- **Bundle impact** (console, gzip): CSS still ~17KB (per-component tree-shaking
  matches the hand-vendored result), monolith gone.
- *Verified*: full build green (6/6); bundled CSS carries `_button_`/`_input_`
  and none of the monolith-only classes (accordion/carousel/data-table/dropdown
  = 0); `tsc` clean (ui + console); spikes (5/5) + console suite (20/20) green;
  Biome clean.

## 2026-06-25 — Drop the 252KB @cascivo/react CSS monolith (copy-paste model)

- `@cascivo/react/styles.css` shipped the CSS for all 254 component class-groups
  (252KB raw / ~33KB gzip) but we only used `Button` + `Input` from it.
- Switched those two to Cascivo's **copy-paste model**: vendored the components
  (`npx cascivo add button input`) into
  `packages/ui/src/components/cascivo/{button,input}.tsx`, adapted them to Preact
  types, and flattened their per-component CSS-modules into
  `packages/ui/src/cascivo-components.css` (~6KB, stable class names, kept in
  `@layer cascivo.component`). The `@lifosy/ui` Button/Input wrappers now point at
  the vendored components.
- Removed the `@cascivo/react` dependency (console + `@lifosy/ui`) and its
  `styles.css` import (main.tsx + Storybook); added `@cascivo/core` as a direct
  `@lifosy/ui` dep (the vendored components use `cn`/`Slot`/`useMachine`).
  Editor + charts (separate, already-small packages) are unchanged.
- **Bundle impact** (console, gzip): CSS **48.6KB → 17.1KB (−31.5KB)**; JS
  ~unchanged (345→342KB). Initial JS+CSS now ~359KB gz — **−33% vs the original
  pre-Cascivo `main`** (was 539KB gz), realizing the earlier "future win".
- *Verified*: console build green; no `@cascivo/react` refs remain; bundled CSS
  carries `cascivo-btn`/`cascivo-field` and none of the monolith classes; `tsc`
  clean; spikes (5/5) + suite (20/20) green; Biome clean.

## 2026-06-24 — Fix white active-line number in the editor gutter

- **Symptom**: the active line's gutter cell rendered as a solid white box over
  the line number.
- **Cause**: the previous theme fix set `--cascivo-editor-gutter-active:
  var(--los-fg)`, but that token is the *background* of the active gutter line
  (not the number's text color); `--los-fg` is near-white, so it painted a white
  block.
- **Fix** (`packages/ui/src/cascivo.css`): remove the override so the editor's
  own fallback applies — `var(--cascivo-editor-gutter-active,
  var(--cascivo-editor-current-line))` → the subtle
  `rgba(--los-accent-rgb, 0.06)` tint, matching the code area's active line.
- *Verified*: console build green; the white override is gone from the bundled
  CSS; suite (20/20) green; Biome clean.

## 2026-06-24 — Fix Cascivo editor layout (gutter gap + active-line drift)

- **Symptom**: vs the official demo, the editor had too much gutter→text gap and
  the active-line highlight sat ~half a line too low.
- **Root cause**: a cascade-layer ordering problem. Cascivo wraps its component
  CSS in `@layer cascivo.component`, which was imported *before* Tailwind in
  `main.tsx`, so it appeared first in the cascade — *earlier* layers lose. Thus
  Tailwind's Preflight (`* { margin:0; padding:0 }` in `@layer base`) overrode
  the editor's `padding-block`/`padding-inline`. The active-line/gutter overlays
  position via `top: var(--cascivo-space-3)` (a `top`, not padding — so *not*
  reset), while the text lost its matching `padding-block` → the highlight
  dropped by `space-3` and the gutter spacing collapsed.
- **Fix**: declare the cascade order so Cascivo's layers come *after* Tailwind's
  (`@layer theme, base, components, utilities, cascivo.tokens, cascivo.base,
  cascivo.theme, cascivo.component;` at the top of `index.css`) and import
  `index.css` *before* the Cascivo CSS in `main.tsx` so that order takes effect.
  Verified in the bundled CSS: `@layer base` now precedes `@layer
  cascivo.component`, so Cascivo's component styles win over Preflight.
- *Note for the library*: any Tailwind app that imports Cascivo CSS before
  Tailwind gets its components silently reset by Preflight. Worth documenting the
  required layer order (or shipping a guard).
- *Verified*: console build green; bundled layer order corrected; spikes (5/5) +
  suite (20/20) green; Biome clean.

## 2026-06-24 — Fix Cascivo editor rendering on a light background

- **Symptom**: the markdown editor rendered on a near-white background with a
  washed-out active-line band, despite the dark app theme.
- **Root cause**: `@cascivo/tokens` declares every `--cascivo-editor-*` at
  `:root` with a *light* fallback (e.g.
  `--cascivo-editor-bg: var(--cascivo-color-surface, oklch(0.985 …))`). The
  LifeOS bridge sets `--cascivo-color-*` on `.life-os-root` (and Cascivo's dark
  theme keys off `[data-theme="dark"]`, also on `.life-os-root`), so at `:root`
  those references are undefined → the editor tokens compute to their light
  fallbacks and inherit down. `.life-os-root` never re-declared them, so the
  editor stayed light.
- **Fix** (`packages/ui/src/cascivo.css`): re-declare the `--cascivo-editor-*`
  tokens (bg/fg/gutter/current-line/selection/border + the syntax palette) on
  `.life-os-root` so they re-resolve against the dark `--los-*` / accent / chart
  tokens. Active line is now a subtle `rgba(--los-accent-rgb, 0.06)` tint.
- *Note for the library*: editor tokens declared at `:root` referencing
  `--cascivo-color-*` will mis-resolve for any consumer that scopes the theme to
  a sub-element via `data-theme` (a documented pattern) — worth defining them
  alongside the theme tokens, or with theme-aware fallbacks.
- *Verified*: console build green; bundled CSS carries the `.life-os-root`
  editor-token overrides; spikes (5/5) + suite (20/20) green; Biome clean.

## 2026-06-24 — Cascivo charts migrated (DonutChart/StackedBarChart → @cascivo/charts)

- The charts feedback shipped in **`@cascivo/charts@0.3.0`** (a standalone
  package — `@cascivo/react` bundles only components; editor/icons/charts are
  separate). It ships a real `dist/` with per-datum/series `color`,
  `centerValue`/`centerLabel`/`thickness`/`size`/`emptyLabel`/`tooltipFormat`
  (pie) and `xLabelEvery`/`tooltip` + `toStackedSeries` (bar).
- Re-implemented `packages/ui/src/LifeOS/Charts/DonutChart.tsx` and
  `StackedBarChart.tsx` as thin wrappers over Cascivo's `PieChart`/`BarChart`,
  preserving their exact APIs so `TodoAnalytics` is unchanged: semantic per-slice
  / per-series colors, donut center value/label + size/thickness, `toStackedSeries`
  pivot (per-segment color preserved), the app's grid/axis colors applied via
  `--cascivo-chart-*` tokens, `plain`/`legend={false}` (callers own the legend).
- Wired `@cascivo/charts/styles.css` into `main.tsx` + Storybook; added a
  `Cascivo/Charts` story for visual verification. Added `@cascivo/charts` to
  `@lifosy/ui` (charts live there) and the console (for the CSS import).
- *Verified*: console production build green (full chain TodoAnalytics → wrappers
  → @cascivo/charts compiles/bundles); `tsc` clean; spikes (5/5) + console suite
  (20/20) green; Biome clean. **This completes the Phase 3 primitive migration.**

## 2026-06-24 — Cascivo Phase 4 DONE: CodeMirror → Cascivo CodeEditor

- `@cascivo/editor@0.2.1` shipped its build (prior empty-publish blocker fixed).
  Validation gate (`apps/console/src/spikes/cascivo-editor.spike.test.tsx`)
  mounts the real `CodeEditor` under Preact and verifies the imperative handle:
  markdown language, `onValueChange`, and `applyEdit`/`getSelection`/`undo`/
  `redo`/`openFind`/`focus` (selection-preserving sync confirmed).
- Ported both editors to Cascivo's `CodeEditor`:
  - `apps/console/src/components/editor/CodeMirrorEditor.tsx` — same external API;
    uncontrolled `defaultValue` + `ref.applyEdit` for store/prop external sync
    (echo-guarded); native `onSave` (Mod-S); `theme` for Zen mode; `.md` wrap;
    auto-save + save-button preserved. `bracketMatching` on; `virtualize` (auto)
    handles large docs.
  - `packages/ui/src/components/editor/Editor.tsx` (used by `DumpView`).
- Removed orphaned `docSync.ts` + `docSync.test.ts`; dropped all seven
  `@codemirror/*` deps from the console and `@lifosy/ui` (−24 packages). Wired
  `@cascivo/editor/styles.css` into `main.tsx` + Storybook preview.
- *Verified*: console build green; `tsc` clean; gates (5/5) + console suite
  (20/20, was 28 — the 8 docSync tests were removed with the helper) green;
  Biome clean; 0 CodeMirror source references remain.

## 2026-06-24 — Cascivo Phase 4 blocked (editor publish) + charts feedback

- **Phase 4 (editor swap) blocked**: `@cascivo/editor@0.1.1` ships no `dist/`
  (the published tarball contains only package.json/README/LICENSE despite
  `files: ["dist"]`), and the registry's `editor/code-editor` has `files: []` —
  so neither the npm package nor the copy-paste source is importable. The Preact
  bridge + migration target are ready; the swap can land once the package ships
  its build. Wrote `doc/cascivo-editor-package-feedback.md` with the root cause
  and fix.
- **Charts feedback**: wrote `doc/cascivo-charts-feedback.md` — a per-chart gap
  analysis (DonutChart→PieChart, StackedBarChart→BarChart) listing exactly what
  Cascivo's chart components need for a zero-downside swap. Headline blocker:
  per-datum/per-series `color` overrides (both charts encode meaning in color);
  plus donut center label/value, thickness, and tooltip/empty-state parity.
- No app code changed this round (investigation + docs only).

## 2026-06-23 — Cascivo migration Phase 3: remove unused Panel/Sidebar/SplitView/FileTree

- Confirmed `Panel`, `Sidebar`, `SplitView` (ResizablePanelGroup/Panel/Handle),
  and `FileTree` are unused exports (0 references anywhere). Removed the four
  component files + their `index.ts` exports, consistent with the earlier
  Dialog/DropdownMenu decision.
- Dropped the now-orphaned `react-resizable-panels` (SplitView's only dependency).
  `@dnd-kit` kept — still used by `MainApp`.
- Remaining Phase 3 item: the charts (DonutChart/StackedBarChart), the only
  *used* primitives, deferred for careful visual migration.
- *Verified*: console build green; `tsc` clean; spike (2/2) + console suite
  (28/28) green; Biome clean.

## 2026-06-23 — Cascivo migration Phase 3: remove unused Radix Dialog/DropdownMenu

- `@lifosy/ui`'s `Dialog` and `DropdownMenu` were full Radix-based compound
  components (10–12 sub-exports each) with **no consumers** anywhere in the repo.
  Rather than speculatively re-wrap 24 unused sub-components over Cascivo, they
  were removed: deleted `components/Dialog.tsx` + `components/DropdownMenu.tsx`,
  dropped their `index.ts` exports, and removed `@radix-ui/react-dialog` +
  `@radix-ui/react-dropdown-menu` (−39 packages) and the Radix `external` entry
  from the lib build. A Cascivo-backed Modal/Dropdown can be added when a real
  consumer needs one.
- *Verified*: console build green; `tsc` clean; spike (2/2) + console suite
  (28/28) green; Biome clean; 0 Radix references remain.

## 2026-06-23 — Cascivo migration Phase 3 (start): Button + Input primitives

- **Button** (`packages/ui/src/components/Button.tsx`): re-implemented as a thin
  wrapper over Cascivo's `Button`, preserving the existing `@lifosy/ui` API —
  `variant` (`outline`→ghost, `danger`→destructive), `size` (`icon`→md), and the
  `label` convenience. Console call sites (e.g. `AuthCli.tsx`) unchanged.
- **Input** (`packages/ui/src/components/Input.tsx`): wraps Cascivo's `Input`;
  `error` widened to `boolean | string` (the string form supplies Cascivo's
  message). Drops the bespoke Tailwind input styling.
- **Build wiring**: `@lifosy/ui` lib build now externalizes `@cascivo/*` and
  `@preact/signals-react[/runtime]`; the console app build aliases
  `@preact/signals-react → @preact/signals` and the `/runtime` `useSignals` to a
  no-op shim, so Cascivo runs under Preact in the real app (not just the spike).
  React-typed Cascivo components are bridged with an
  `as unknown as (props) => h.JSX.Element` cast (same pattern as the Radix
  wrappers).
- Fixed a latent type error in the Phase 2 `CascivoBridge` story (same cast).
- *Verified*: console production build green; `tsc` clean (no new errors beyond
  the pre-existing `packages/core` baseline); spike (2/2) + console suite (28/28)
  green; Biome clean.

## 2026-06-23 — Cascivo migration Phase 2: theme/token bridge

- **Bridge stylesheet** (`packages/ui/src/cascivo.css`, exported as
  `@lifosy/ui/cascivo.css`): remaps Cascivo's semantic color/font tokens
  (`--cascivo-color-*`, `--cascivo-font-*`) onto the live LifeOS palette
  (`--los-*`), so Cascivo components automatically follow the active LifeOS
  theme (nexus / light / amethyst). Declared unlayered to win over Cascivo's
  layered theme values.
- **data-theme**: LifeOS themes live on `<html>`; Cascivo's `dark.css` keys off
  `[data-theme='dark']`. Set `data-theme="dark"` on the inner `.life-os-root`
  (`apps/console/src/App.tsx`) so Cascivo's structural tokens (radius, shadow,
  ring, status, chart, fonts) apply without colliding with LifeOS switching.
- **CSS import order** (components → tokens+theme → brand overrides): wired in
  `apps/console/src/main.tsx` (+ `index.css` for the brand layer) and
  `packages/ui/.storybook/preview.ts`.
- **Storybook bridge** (`packages/ui/src/CascivoBridge.stories.tsx` +
  signals-react alias/shim in `.storybook/main.ts`): renders raw Cascivo
  Button/Input/Badge/Card under the bridge for visual verification.
- **Deps**: added `@cascivo/react` / `@cascivo/themes` / `@cascivo/tokens` to
  `@lifosy/ui`.
- *Verified*: console production build resolves+bundles the full Cascivo CSS
  chain; spike (2/2) and console suite (28/28) green; Biome clean.

## 2026-06-23 — Cascivo UI migration: plan + Phase 0 integration spike

- **Plan** (`doc/cascivo-migration.md`): full plan to migrate the console's UI
  (which lives in `@lifosy/ui`) onto Cascivo — a CSS-native, signal-driven,
  AI-first React design system. Includes the `@lifosy/ui` → Cascivo component
  mapping derived from the live registry (181 components), a phased rollout, and
  risks. Decisions: own the source (copy-paste model), Tailwind coexistence,
  editor migrated to `@cascivo/editor`.
- **AI tooling wired** (`.mcp.json`): added the Cascivo MCP server
  (`npx -y @cascivo/mcp`) so the migration is driven by `list_components` /
  `select_component` / `get_component` / `add_to_project`.
- **Phase 0 integration spike (green)**: proved Cascivo's React/`signals-react`
  components mount under Preact. Cascivo imports `@preact/signals-react` +
  `@preact/signals-react/runtime`; the bridge aliases `@preact/signals-react →
  @preact/signals` and stubs `useSignals` as a no-op
  (`apps/console/src/shims/signals-react-runtime.ts`). Spike test
  `apps/console/src/spikes/cascivo-preact.spike.test.tsx` (run via
  `vitest.spike.config.ts`) mounts a real Cascivo `<Button>` under Preact and
  confirms signal-driven re-render. Spikes excluded from the default suite.
- **Editor re-validated**: the upgraded `editor/code-editor` manifest now covers
  the previously-missing capabilities (markdown highlighting, find/replace, real
  undo/redo, `applyEdit`/`getSelection` for selection-preserving sync, `onSave`,
  live `theme`). Open item: large-document performance, to be measured before
  retiring CodeMirror.

## 2026-06-22 — Restore habit-tracker streak stats on the dashboard

- **Missing stats row** (`HabitTrackerWidget.tsx`): on the desktop dashboard, `.habit.csv` tiles render in `SMALL` mode, which showed the heat map and a line of muted motivational text but no icon-with-number stats — unlike the mobile views (`MOBILE_COLLAPSED`/`MOBILE_EXPANDED`), which display a `Flame` icon plus streak numbers. The dashboard tile was therefore "missing the icons with numbers below the heat map".
- **Fix**: added a compact stat row directly below the heat map in the shared `SMALL`/`FOCUS` render, showing `Flame` → current daily streak (days), `CalendarCheck` → weekly streak (weeks), and `Trophy` → total completions. Reuses the already-computed `stats` (`currentStreak`, `weekStreak`, `totalCount`) and the existing `--los-accent`/`--los-muted` styling; the motivational `streakText` line is unchanged.

## 2026-06-19 — Wiki previews for JSON, CSV, and plain-text files

- **JSON preview** (`WikiView.tsx`): `.json` files render syntax-highlighted via `highlight.js` (imported as `highlight.js/lib/core` + the `json` language only, to avoid pulling the full bundle). Falls back to raw text if highlighting throws.
- **CSV preview** (`WikiView.tsx`): `.csv` files render as a table. Added a minimal RFC-4180-style `parseCsv` (handles quoted fields with embedded commas, escaped `""` quotes, and CRLF/LF) instead of reusing the heavier `CsvTableView` widget, which carries sort/filter/pagination and the app's `--los-*` theme rather than the wiki's GitHub-dark palette.
- **Plain-text fallback**: all other non-binary files render their content as-is in a `<pre>`. Binary files (detected via NUL bytes or a high ratio of U+FFFD replacement characters) keep the "no preview / open in editor" message.
- The Markdown branch is unchanged; preview selection now keys off `isLoaded` (file present in `openFiles`) so empty files no longer show a perpetual "Loading…".

## 2026-06-19 — Wiki collapsed-by-default tree and edit-navigation fix

- **Lazy sidebar tree** (`WikiView.tsx`): `WikiTreeItem` now defaults `expanded` to `false` instead of `true`. The sidebar renders only the root folders/files on load; expanding a folder reveals just its direct children (each still collapsed), instead of rendering the entire repo tree fully expanded.
- **Edit navigation fix** (`WikiPage.tsx`): clicking "Edit" called `layoutStore.navigate(path)` then `route('/')`. Routing to `/` remounts `MainApp`, whose URL→State resolver reads pathname `/` and resets `activeTileId` to `null`, discarding the focus — so the editor never opened. Now routes to `/files/<encoded path>` so the resolver detects the file and opens it in the editor. Removed the now-unused `layoutStore` import.

## 2026-06-19 — Wiki magic menu link and empty-view fix

- **Wiki in magic menu** (`MainApp.tsx`): added an `onWikiClick` prop and a "Wiki" item to the `StatusBar` menu, following the same conditional-prop pattern as Knowledge Base / Board. Wired from `Dashboard.tsx` as `onWikiClick={() => route('/wiki')}`. The `/wiki` route existed but was unreachable from the app UI.
- **Empty Wiki view fix** (`WikiPage.tsx`): `WikiView` renders from `githubFileStore.tree`, which was only populated by the Dashboard. Direct navigation to `/wiki` left the tree empty, so no files rendered. Added a mount effect that calls `githubFileStore.loadTree()` when the tree is empty — the same pattern used by `QuickNotePage`/`QuickLogPage`/`QuickTodoPage`.

## 2026-06-14 — Fix editor cursor jumping to the top

- **Root cause** (`apps/console/src/components/editor/CodeMirrorEditor.tsx`): the store-sync paths replaced the whole document (`{ from: 0, to: doc.length, insert: content }`) whenever store content differed from the editor. Because `githubFileStore.openFiles` is mutated by background work (`openFile` network revalidation, `saveFile`), the store-connected `useSignalEffect` re-ran mid-edit and the full-document replace collapsed the caret to position 0 — the cursor "jumping to the top" on desktop and mobile.
- **`docSync.ts`** (new): `computeMinimalChange(current, next)` derives the smallest replacement by preserving the shared prefix/suffix, and `syncDocPreservingSelection(view, content)` dispatches only that minimal change so CodeMirror maps the existing cursor/selection through a localized edit instead of resetting it.
- **`CodeMirrorEditor`**: the late-`initialContent` sync and the same-path external-update sync now call `syncDocPreservingSelection`. The path-change branch keeps a full replace (a new file should reset the caret to the top).
- **`docSync.test.ts`** (new): regression tests for the minimal-diff logic and, via `EditorState` selection mapping, that an external content update keeps the caret in place rather than collapsing it to 0.

## 2026-05-05 — Board Overview dashboard widget

- **`BoardOverviewWidget`** (`packages/ui/src/LifeOS/Organisms/Widgets/BoardOverviewWidget.tsx`): new widget that reads all `.todos.md` files from `githubFileStore` and `layoutStore` (same file resolution as `KanbanBoard`) and displays three stats: inbox (backlog count), in-progress count, and overdue count (in-progress items with `updatedAt`/`createdAt` older than 7 days). Clicking any part of the widget calls `onNavigate` to jump to the Board view.
- **`MainApp` wired** (`renderRawTileContent`): added `.board-overview.json` extension case; passes `onBoardClick` through as `onNavigate`.
- **`Dashboard` wired** (`renderFile` isWidget check): `.board-overview.json` treated as a widget so it renders via `FileViewer` rather than the plain editor.
- **`NewFileWizard` template**: added "Board Overview" entry with `Kanban` icon and `.board-overview.json` extension; default content `{}`.

## 2026-04-21 — Knowledge Base navigation, 404 fix, and KB commands modal

- **`/knowledge` in command palette**: added "Open Knowledge Base" command (`SearchModal.tsx`); dispatched via `onOpenKnowledge` callback chain → `MainApp` → `Dashboard` → `route('/knowledge')`
- **`/knowledge` in magic menu**: added "Knowledge Base" item to `StatusBar` menu in `MainApp.tsx`; follows the same conditional-prop pattern as Board / Action Log / Shortcuts
- **Scaffold 404 fix** (`github-kb.ts`): `scaffoldKB` now calls `githubService.saveFile` directly (no SHA) instead of `upsertRepoFile`; eliminates 11 pre-check GET requests that all 404'd on first-time setup since none of the files exist yet
- **KB commands modal** (`KBCommandsModal.tsx`): new modal in `apps/console` showing the general flow and all four KB slash commands (`/kb-ingest`, `/kb-lint`, `/kb-ask`, `/kb-session`) with descriptions; triggered from command palette via "Knowledge Base Commands" entry

## 2026-04-11 — Quick Dump view modes (JSON, JSONL, CSV)

- **`DumpView` component** (`packages/ui/src/LifeOS/Organisms/DumpView.tsx`): replaces the plain editor in Quick Dump (`/new`) with auto-detecting view modes
- **Format detection**: detects `json_array`, `jsonl`, `csv`, or `raw` from pasted content; auto-switches to TABLE on first structured detection
- **TABLE mode**: per-column live filters, sortable columns, pagination (50 rows/page); reuses `CsvTableView` for CSV; converts JSON/JSONL objects to rows
- **LOG mode** (JSONL only): global search bar, reverse-chron order, level coloring (error/warn/info/debug), timestamp column first
- **`CsvTableView`**: extended with optional `data` prop for pre-parsed input
- **`LogView` component** (`packages/ui/src/LifeOS/Organisms/LogView.tsx`): standalone log table for JSONL entries

## 2026-04-02 — Board card inline editing + URL rendering

- **KanbanBoard / KanbanCard**: added EDIT button (pencil icon) on each card; clicking it opens an inline textarea pre-filled with the todo's current text; SAVE commits the change, CANCEL discards it; drag-and-drop is disabled while editing
- **TodoLogic**: added `updateTodoText` helper (same pattern as `setStatus`)
- **KanbanBoard**: todo card text now detects URLs (`http://`/`https://`) and renders them as clickable links that open in a new tab

- **KanbanBoard**: todo card text now detects URLs (`http://`/`https://`) and renders them as clickable anchor tags opening in a new tab

## 2026-03-28 — Action Log view, inbox, quick-log route

- **`ActionLogView` template** (`packages/ui`): single-column combined view of all `.actionlog.md` files from dashboard config; always includes `inbox.actionlog.md` if it exists; search input; clickable tag cloud (frequency-sorted); date separators (sticky, formatted); entry rows show file source + MOVE dropdown on hover; add-entry panel (collapsible) with file selector, description textarea, tags — creates inbox on first use; footer stats
- **Move between files**: removes from source, inserts into target maintaining chronological order; saves sequentially
- **`/action-log` route** + `ActionLogViewPage.tsx` wrapper
- **`inbox.actionlog.md`**: lives in `.kh/`, always surfaced on the view if it exists in the tree; add panel always offers it even if not yet created
- **`/quick-log` route** + `QuickLogPage.tsx`: focused quick capture to inbox; same pattern as quick-todo/quick-note
- **Shortcuts page**: added "Quick Log" (`/quick-log`) entry
- **Android manifest**: added "Quick Log" shortcut
- **Magic menu**: "Action Log" item wired via `onActionLogClick` prop
- **Command palette**: "Open Action Log" command added

## 2026-03-28 — Shortcuts in magic menu + command palette, /new route added

- **Magic menu**: added "Shortcuts" item (between Search and Board); routes to `/shortcuts`; conditional on `onShortcutsClick` prop being provided
- **Command palette** (`Ctrl+K`): added "Open Shortcuts" command to static commands list
- **`/new` added to shortcuts page** as "New File" entry with suggested name "KH New"
- Wired `onShortcutsClick` and `onOpenShortcuts` through `MainApp` → `SearchModal` → `Dashboard`

## 2026-03-28 — Shortcuts page, quick-note route, Android manifest shortcuts

- **`/quick-note` route**: new page for fast note capture to `.kh/dump.md`; prepends dated entries (`- YYYY-MM-DD text`) to the top of the file, auto-creates on first use
- **`/shortcuts` page**: platform-aware guide listing all quick-capture routes; auto-detects iOS/Android/desktop; shows step-by-step instructions per route and per platform; platform can be toggled manually; explains iOS icon limitation; notes Android long-press shortcut
- **Android manifest shortcuts**: `shortcuts` array added to `vite.config.ts` manifest so Android users get long-press shortcuts on the installed app icon without needing extra home screen icons
- `QUICK_ROUTES` registry in `ShortcutsPage.tsx` — single place to add future quick routes

## 2026-03-28 — Inbox todos, quick-todo route, move between files

- **`/quick-todo` route** (`apps/console`): new focused page for fast todo capture into `.kh/inbox.todos.md`; auto-focuses input, parses tags from space/comma-separated input, creates the inbox file if it doesn't exist yet
- **Inbox always on board** (`KanbanBoard`): `.kh/inbox.todos.md` is always included in the board's file pool if it exists in the repo tree, regardless of dashboard config entries
- **Move todo between files** (`KanbanBoard`): each card shows a "MOVE" dropdown on hover (only when ≥2 todo files exist); selecting a target file removes the item from the source and appends it to the target, preserving all fields (tags, timestamps, milestone, prompt)
- **`TodoLogic` exported** from `@lifosy/ui` so console app pages can use `parseTodos` / `addTodo` / `serializeTodos` directly

## 2026-03-19 — Setup64: CLI enhancements

- Added `git.rs`: clone / pull active repo into `~/.config/com/lifosy/cli/repos/` before any file action
- Added `files.rs`: recent-files list (`recent_files.json`), `dashboard.config.json` parser, flat repo file listing
- Extended `auth.rs`: exposed `config_dir()` helper
- New TUI screens in `app.rs` / `ui.rs`:
  - **AI Prompt** (`a`) — pipe a multi-line prompt to Claude, Copilot, or Gemini CLI via `-p`; Tab cycles provider; Ctrl+Enter submits
  - **AI Response** — scrollable response view; Esc/Enter returns to prompt
  - **File Browser** (`f`) — syncs repo, lists files with recently-used files (★) at top; Enter opens nano-like editor
  - **File Editor** — full `tui-textarea` editor; Ctrl+S saves to disk; Esc closes
  - **Dashboard View** (`d`) — syncs repo, parses `dashboard.config.json`, shows workspaces + primary files; Enter opens any file in editor
- Main screen shortcut bar updated to reflect new keys
