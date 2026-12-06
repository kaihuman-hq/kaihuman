# Security review — round 2 of 3 (verification, deeper pass, fix design)

Date: 2026-12-06. Scope as round 1 (`round1.md`): `apps/console`, `apps/mobile`, `apps/auth-worker`, `apps/share-worker`, `packages/core`, `packages/formats`, `packages/ui`, `.github/workflows`, dependencies.

**Method and limits.** Source reading only, by five parallel reviewers, one per area. No exploit was run, no test was written, no code was changed. "Confirmed" means the vulnerable data flow was read end to end in source; it does not mean a proof-of-concept was executed. The items for H1, H2, N1, N2, N3, N5, L9 and L15 were read a second time by the lead reviewer. Deployed Cloudflare settings (dashboard headers, WAF rules, the registered OAuth callback, the real D1 binding) and the generated native projects were still not inspected. `pnpm audit` ran against the registry; `cargo audit` did not run.

**Result.** Of 32 round-1 findings: 19 hold at their rating, 3 go up, 10 go down, and half of one (L15, maestro checksum) is wrong. 21 new findings: 0 high, 8 medium, 11 low, 2 info. The two highs stand. No secrets found in the repository.

Fix order: theme A (untrusted HTML and URLs), theme B (sign-in binding), then theme C (CSP), which limits everything else.

## 1. Verification of round-1 findings

Severity column: round 1 → round 2.

| ID | Verdict | Evidence | Exploit path or failing-test idea | Severity |
|---|---|---|---|---|
| H1 | Confirmed, wider | `packages/formats/src/rss.ts:93-110` decodes entities and passes CDATA through; `packages/ui/src/LifeOS/Organisms/Widgets/RssWidget.tsx:275-279` puts the result in `dangerouslySetInnerHTML`. `apps/console/src/components/FileViewer.tsx:84` always passes FOCUS mode. `RssLogic.ts:25-31` fetches through a third-party proxy with no checks. | Feed with `<description>&lt;img src=x onerror=…&gt;</description>` (or CDATA, or Atom `<summary>`). Runs in the console origin: reads the token and the saved passphrases. Test: parse that feed, render `RssWidget` in FOCUS, assert the DOM has no `onerror` attribute and no `<img>`. | High → High |
| H2 web | Confirmed | `packages/core/src/stores/auth.store.ts:219-250`; `apps/console/src/App.tsx:52`; `apps/auth-worker/src/index.ts:97-101` | Attacker completes `/login` themselves, sends the victim `https://app…/board?access_token=<attacker token>`. Any protected route calls `handleCallback()`; it overwrites an existing session with no nonce check. The victim then writes notes and todos to the attacker's repo. Test: with a session set and no pending login, `handleCallback()` with `?access_token=x` must return false and keep the old token. | High → High |
| H2 mobile | Confirmed | `apps/mobile/src/runtime/pending-url.ts:44-50`; `apps/mobile/app/login.tsx:41`; `app.json` has only `scheme: "kaihuman"`, no app links | (a) Fixation: any page or app opens `kaihuman://auth/callback?access_token=…`; Android shows no prompt. (b) Android: another app registers `kaihuman://` and receives the real access and refresh tokens from the auth session redirect. iOS: `ASWebAuthenticationSession` binds the callback to the session, so only (a) applies. Test: `handleUrl('kaihuman://auth/callback?access_token=evil')` with no login started must not call `setSession`. | High → High (Android), Medium (iOS) |
| M1 | Confirmed | No `_headers` file in the repo; `apps/console/public/` has only `_redirects`; `index.html` has no CSP meta and one inline script; deploy is `wrangler pages deploy` (`template-deploy-to-cloudflare.yaml:63-65`) | App can be framed (clickjacking of share, delete, sign-in). H1's inline handler runs. Test: build output contains `_headers` with `frame-ancestors 'none'` and a `script-src` without `'unsafe-inline'`. | Medium → Medium |
| M2 | Overstated | `auth-worker/src/index.ts:97-101` | `replaceState` rewrites the history entry; the redirect is `no-store` and `no-referrer`; the page loads no third-party resource. What remains: the request line at the Pages edge. Removed by the H2 fix. | Medium → Low |
| M3 | Confirmed, conditional | `auth-worker/src/index.ts:55` sends `scope=repo`; the comment at `:8` says GitHub App, the README says OAuth App | If the client is an OAuth App, every leak exposes all repos. If it is a GitHub App, `scope` is ignored and the installation decides. Which one is deployed is unverified. | Medium → Medium (if OAuth App) |
| M4 | Confirmed | `KaihumanSharedModule.swift:77-84`; `SharedTodoStore.swift:331-345`; `KaihumanSharedModule.kt:99-102`; `TodoCommit.kt:133` | Token in plaintext App Group defaults / SharedPreferences. iOS already has a shared Keychain group, so the fallback is not needed there. Test (iOS): after `setSharedToken`, the UserDefaults key is absent. | Medium → Medium (Android), Low (iOS) |
| M5 | Confirmed | `packages/core/src/stores/password.store.ts:13-42` | Keystream depends only on a constant and the repo name. Test: a 20-line decoder recovers the passphrase from the stored blob. Needs a localStorage read. | Medium → Medium |
| M6 | Overstated | `apps/console/src/lib/business/share.ts:80-110`; `SharedPage.tsx:54-93` | Only the settings input writes the override; only `https:` is accepted. A script that can write localStorage can read the token directly. Real residue: consent is not tied to a host, and the revoke paths (`IssuePage.tsx:111`, `ShareActions.tsx:153`) skip the consent check. | Medium → Low |
| M7 | Confirmed, one part moot | `packages/core/src/utils/crypto.ts:20-30,84` | 100k PBKDF2 and no version byte hold. `extractable` adds nothing. New: with no AAD, a repo writer can swap two `.enc` files or roll one back without the passphrase. Test: encrypt A and B, swap, both decrypt — must fail once the path is bound. | Medium → Medium |
| M8 | Partly overstated | `apps/mobile/src/search/documents.ts:45-47` excludes `.enc`; `widget-bridge.ts` sends only todo and tracker files | No decrypted `.enc` content reaches widgets or Spotlight. Titles are still plaintext with no file-protection class. | Medium → Low |
| M9 | Overstated | `pending-url.ts:53-62`; `KaihumanAppDelegate.swift:21-35` | Android: nothing writes `pending-url`. iOS: only our own App Group targets write it. Still worth dropping `auth-callback` and `demo` on this path. | Medium → Low |
| M10 | Overstated | `auth-worker/src/index.ts:30-31,128-152` | The refresh token is the secret; an Origin check does not stop a holder and would break mobile. No CORS headers, so browsers cannot call it cross-origin. Residue: no body cap, no rate limit. | Medium → Low |
| M11 | Confirmed | `apps/share-worker/src/auth.ts:36-38,69-97` | A token issued to any other OAuth app can list, revoke and `DELETE /api/account`. It cannot read content. Test: a token whose app id differs from ours gets 401. | Medium → Medium |
| L1 | Confirmed (missing check); execution unverified | `rss.ts:119-130`; `RssWidget.tsx:265,285` | `<link>javascript:…</link>` reaches `href`. `safeHref` exists (`TravelWidget.tsx:150-151`) and is not used here. See N3 for the stored variant. | Low → Low |
| L2 | Overstated | `auth.store.ts:94-125` | Both copies are same-origin. | Low → Info |
| L3 | Overstated | `auth.store.ts:270`; `logger.ts:12` | Level is ERROR in production builds. | Low → Info |
| L4 | Confirmed, value unverified | No plugin or `app.json` key sets `allowBackup` | If the template default is true, the widget token (M4) and the repo cache (N6) go into Android backups. | Low → Medium |
| L5 | Confirmed | `apps/mobile/src/navigation/routes.ts:98-130` | View mode only; no traversal out of the repo. Superseded by N4. | Low → Low |
| L6 | Confirmed | `notifications/scheduler.ts:15-22` | — | Low → Low |
| L7 | Confirmed, wider | `KaihumanSharedModule.swift:65-68`; `KaihumanSharedModule.kt:46-52` | iOS: `../x` leaves the container. Android: `name` shares the key space with `github-token`. Callers pass constants today. | Low → Low |
| L8 | Confirmed, understated | `apps/share-worker/src/files.ts:116-141` | N parallel uploads all pass the read-then-insert check, not "at most one file" over. Test: fake D1 with latency, 100 concurrent uploads at limit 30, assert ≤ 30 accepted. | Low → Low |
| L9 | Confirmed, raised | `apps/share-worker/src/download.ts:41-47` | `insertEvent` is awaited before the stream. A loop on one public link exhausts D1 writes; then every download fails for every user. Test: `insertEvent` throws → `/blob` still returns 200. | Low → Medium |
| L10 | Overstated | `auth-worker/src/index.ts:64,73` | Reflection is `text/plain`; the state is a random value the attacker never sees. `nosniff` still missing. | Low → Info |
| L11 | Overstated | `core/src/utils/crypto.ts:44-51,100-107` | GCM authenticates; no oracle. | Low → Info |
| L12 | Overstated | `password.store.ts:20-21,73,105` | Keys are prefixed `owner/repo:`; spread copies own properties only. No pollution. | Low → Info |
| L13 | Confirmed, quadratic | `rss.ts:119,132`; `RssLogic.ts:27-28` | 500 KB of unclosed `<item>` freezes the tab. Test: `parseFeedXml('<item>'.repeat(50000))` returns in under 1 s. | Low → Low |
| L14 | Confirmed | `release-binaries.yml:16-17`; `release-extension.yml:13-14`; `deploy-auth-worker.yml:26,34` | — | Low → Low |
| L15 wrangler | Confirmed, raised | `template-deploy-to-cloudflare.yaml:63-72` | `npm i -g wrangler@4.148.0` resolves transitive dependencies fresh, outside the lockfile and the release-age gate, in the step that holds the Cloudflare token. The lockfile already has the same version. | Low → Medium |
| L15 maestro | **Wrong** | `mobile-screenshots.yml:74-81` | A SHA-256 is pinned and checked. Drop. | — |
| I1 | Confirmed | `RssLogic.ts:25` | Delivery path for H1. | Info |
| I2 | Confirmed | `packages/formats/src/share/crypto.ts:25-41` | See N7: the sender controls these fields anyway. | Info |
| I3 | Confirmed | `apps/console/src/lib/business/receipt.ts:6-13,32-48` | Safe while the MIME allowlist excludes SVG and HTML. Test: `receiptMime('x.svg')` is `application/octet-stream`. | Info |
| I4 | Confirmed, stale | `pnpm-workspace.yaml:17-24`; `apps/share-worker/wrangler.jsonc:11` | The excluded versions are now older than the gate; remove the excludes. Share-worker has no deploy workflow (manual deploy). | Info |

Round 1's "verified sound" list was attacked again and holds, with these caveats: share-worker body size is enforced but the quota check races (L8); the "server never sees the key" claim depends on the worker serving honest JavaScript (N15).

## 2. New findings

| ID | Sev | Finding | Where | Attack | Fix direction |
|---|---|---|---|---|---|
| N1 | Medium | Extension bridge publishes the live GitHub token in a `<body>` data attribute and a `window` event | `apps/console/src/components/ExtensionAuthBridge.tsx:19-47` | Any browser extension with page access to the console, or any script in the origin, reads the token from the DOM. No storage access needed. | Hand over on request only: extension sends a message, console answers after checking the extension id; or `externally_connectable` + `chrome.runtime` messaging. |
| N2 | Medium | `/auth/cli?port=P` posts the token to `http://localhost:P` with no click and no required `state` | `apps/console/src/pages/AuthCli.tsx:30-46`; `apps/console/src/lib/cli-callback.ts:24-36` | A link opened by a signed-in user sends the token to whatever listens on that local port (default 3000: a dev server, another user's process). | Require a button press that names the port; require `state`; refuse when `state` is empty. |
| N3 | Medium | RSS link is stored in the read-it-later file with no scheme check and rendered as `href` | `packages/formats/src/read-later.ts:23-29`; `ReadItLaterWidget.tsx:311,366` | Stored variant of L1: a `javascript:` link from a feed (or a hand-edited repo file) persists and is offered as a link on every load. Execution in current browsers is unverified. | Validate in `parseReadItLater` and at render with the existing `safeHref`. |
| N4 | Medium | Mobile: every expo-router file is a deep link, so the `parseDeepLink` allowlist is bypassed | `apps/mobile/app/quick-entry.tsx:14-31`; `apps/mobile/src/views/quick-entry-view.tsx:100` | `kaihuman://quick-entry?path=.github/workflows/x.yml` opens a normal-looking capture sheet; the user's "Add" writes to the link-chosen file. | `+native-intent` redirect that maps external URLs through `parseDeepLink` only; show and allowlist the target path. |
| N5 | Medium | `kaihuman://demo` signs the user out | `pending-url.ts:48`; `apps/mobile/src/runtime/token-sync.ts:70-80`; `packages/core/src/stores/demo.store.ts:20-34` | Any page or app opens the link; demo mode replaces the session and the sync effect removes the Keychain token and the widget token. Whether another stored copy survives is unverified. | Accept `demo` only when signed out, or only in CI builds. |
| N6 | Medium | Mobile repo cache is plaintext in the backed-up Documents directory | `apps/mobile/src/sync/expo-cache-fs.ts:5-8` | All cached notes, todos and business files go into iCloud/iTunes and Android backups. `.enc` files stay encrypted. | Move to a no-backup location; set file protection; Android backup exclusion rules. |
| N7 | Medium | Share landing page shows a sender-chosen business name on our domain | `apps/share-worker/src/landing.ts:134-145`; `files.ts` (business/label metadata) | Any GitHub account uploads any blob with business "Your Bank". The page on our domain says "Your Bank shared … with you". Content is end-to-end encrypted, so we cannot scan it. | Show the verified GitHub login; mark the name as unverified; add a takedown path by token. |
| N8 | Medium | Known advisories in shipped and build-time dependencies; nothing watches for them | `pnpm audit --prod`: 2 critical, 44 high, 56 moderate, 15 low | Shipped runtime: `@modelcontextprotocol/sdk` in `apps/kb-mcp` (4 high; relevant if the HTTP transport is used — unverified). Build-time in CI: astro (critical, image optimisation), sharp, svgo. Console bundle: zod only. No dependabot or renovate config. | Bump astro and the MCP SDK; add a scheduled `pnpm audit` job and a dependency-update bot. |
| N9 | Low | Share-worker makes one GitHub call per unknown Bearer value, before any limit | `apps/share-worker/src/auth.ts:69-85` | Random Bearer values force outbound calls from shared egress; GitHub throttling turns real users' requests into 502. | Token-shape check and per-IP limit before the subrequest. |
| N10 | Low | Web client stores a refresh token and never uses it | `auth.store.ts:281`; no `/refresh` call in `apps/console` or `packages/core` | After expiry the user is stuck signed in with a dead token; a long-lived secret sits in IndexedDB for no benefit. | Implement refresh in core, or do not store it on web. |
| N11 | Low | Logout clears local copies only | `auth.store.ts:189-203` | A token copied earlier (N1, XSS, shared computer) keeps working after logout. | Worker `/logout` that revokes the token at GitHub. |
| N12 | Low | State cookie has no `__Host-` prefix; `redirect_uri` is built from the request origin; `workers_dev` is not disabled | `auth-worker/src/index.ts:158-164`; both `wrangler.jsonc` | A sibling subdomain can set the cookie (login CSRF at the worker); a second hostname may serve the worker (unverified). | `__Host-` prefix, constant `redirect_uri`, `workers_dev: false`. |
| N13 | Low | `/refresh` parses a body of any size; worker responses lack `nosniff` | `auth-worker/src/index.ts:129` | Resource use only. | Content-Length cap; `X-Content-Type-Options`. |
| N14 | Low | Share key is saved next to the link in the repo | `apps/console/src/lib/business/share.ts:247-251` | Anyone with repo read access (collaborator, token leak under M3) decrypts every live share. | Document it; or store the link without the fragment. |
| N15 | Low | The server delivers the decrypt script | `apps/share-worker/src/landing.ts:94-131` | A compromised worker deploy can ship a script that sends `location.hash` out. The consent text says the server cannot read files. | Reword the claim; long term, a decrypt path the server does not serve. |
| N16 | Low | Expired share objects are never deleted and still count toward quota | `apps/share-worker/src/download.ts:20-25`; `db.ts` (`usedBytes`) | Storage grows; users must revoke by hand to regain quota. | Scheduled sweep. |
| N17 | Low | Document merge follows an own `__proto__` key from YAML | `packages/formats/src/business/documents.ts:98-108` | A repo file sets the prototype of one merged object (local, not global), injecting inherited template fields. Not executed; behaviour of the YAML library for `__proto__` keys is unverified. | Skip `__proto__`, `constructor`, `prototype`. |
| N18 | Low | Parsed repo JSON is spread or passed through without shape checks; one regex built from an unescaped name | `packages/formats/src/board-overview.ts:30`; `rss.ts:50-52`; `todos.ts:310` | Wrong types reach render; slow match on a long line. No pollution. | Field-by-field validation; escape the name. |
| N19 | Low | Deploy workflows have no environment protection; a dispatch from any branch deploys to production as `--branch=main` | `template-deploy-to-cloudflare.yaml:35,64`; `deploy-*.yml` | Anyone with write access deploys unreviewed code or reads the Cloudflare token from a branch. `persist-credentials` is left on while build code runs. | `environment: production` limited to `main`; `if: github.ref == 'refs/heads/main'`; `persist-credentials: false`. |
| N20 | Low | Widget GitHub URL takes repo name and file path unencoded; Keychain item is not device-only | `TodoCommit.kt:128`; `SharedTodoStore.swift:253`; `apps/mobile/src/runtime/secure-options.ts:15-18` | Host is a constant, so the token cannot go elsewhere; a tampered snapshot could change the path. The Keychain item can move with a backup. | Percent-encode; validate the repo name; `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`. |
| N21 | Info | CLI installer checks the tarball against a checksum file from the same release; document preview iframes allow remote images; passphrase is not Unicode-normalised; link scanners may record the URL fragment | `apps/landing-page-nextgen/public/install.sh:41-52`; `apps/console/src/pages/DocumentPage.tsx:123-127`; `core/src/utils/crypto.ts:10-14` | Release-write access replaces both files; remote image acts as a tracking beacon; composed vs decomposed passphrase locks the user out. | Build provenance; `img-src data:` in generated HTML; NFC with fallback. |

## 3. Themes: root cause, fix design, tests, risk

### A. Feed and file content is trusted as HTML and as URLs
Covers H1, L1, L13, N3, N17, N18, I1.

- **Root cause.** No single boundary where content from outside becomes a typed, safe value. `rss.ts` returns strings; each widget decides how to render them.
- **Fix design.** (1) `parseFeedXml` returns `description` as plain text: strip tags after decoding, never return markup. `RssWidget` renders it as a text node; delete the `dangerouslySetInnerHTML` line and its lint ignore. (2) A branded `SafeUrl` type in `packages/formats`, produced only by one function that accepts `http:` and `https:`. `link`, `comments` and read-it-later `url` have that type, so an unchecked string does not compile into `href`. (3) Cap feed size (for example 2 MB) in `RssLogic.ts` before parsing; replace the lazy `[\s\S]*?` item scan with an index-based scan. (4) Merge and config parsers skip `__proto__`, `constructor`, `prototype` and validate field types.
- **Defense in depth.** Theme C's CSP blocks inline handlers if a sink is missed. A Biome rule (or a CI grep) that fails on any new `dangerouslySetInnerHTML` outside an allowlist of two files.
- **Regression tests.** `rss.test.ts`: entity-encoded, CDATA and Atom payloads yield a description with no `<`. `RssWidget.test.tsx`: FOCUS render has no element with an `onerror` attribute. `read-later.test.ts`: a `javascript:` entry is dropped. Timing test for the unclosed-item input. `documents.test.ts`: `__proto__` in YAML does not add an inherited field.
- **Migration risk.** Feeds that relied on bold or links in descriptions show plain text. Existing read-it-later files with non-http links lose those entries on next save; log a count, do not fail the parse.

### B. Sign-in is not bound to the client that started it
Covers H2, M2, M9, N5, N10, N11, N12, N13, and narrows M3.

- **Root cause.** The worker returns bearer tokens in a URL that any party can construct, and the client accepts whatever arrives.
- **Fix design.** PKCE-style one-time code:
  1. Client creates a random `verifier`, stores it (web: `sessionStorage`; mobile: memory), sends `challenge = SHA-256(verifier)` to `/login`.
  2. Worker stores `challenge` in the state cookie (`__Host-` prefix).
  3. After GitHub's callback the worker stores the tokens for 60 s under a random `code` together with the challenge, and redirects to the app with `?code=…` only.
  4. Client POSTs `{code, verifier}` to `/token`; worker checks the hash, returns tokens in the body once, deletes the entry.
  5. Client ignores any callback when it has no stored verifier, and never accepts `access_token` from a URL.
  Mobile: the same flow removes the value of scheme hijack (the stolen `code` is useless without the verifier). Add Android App Links / iOS universal links later. `handlePendingUrl` and external links never route `auth-callback`; `demo` is accepted only when signed out. Add `/logout` (revoke at GitHub) and either implement refresh on web or stop storing the refresh token there.
- **Defense in depth.** Move to a GitHub App with per-repository installation (M3) so a leaked token reaches one repo. Constant `redirect_uri`; `workers_dev: false`; body cap and `nosniff` on the worker.
- **Regression tests.** Core: `handleCallback` with `?access_token=` returns false; with `?code=` and no verifier returns false; with a matching verifier it calls `/token` once. Worker: `/token` with a wrong verifier is 400; a second redeem is 400; the callback redirect `Location` contains no `access_token`. Mobile: `handleUrl` for `auth/callback` without a pending login leaves the session unchanged; `handlePendingUrl` drops `auth-callback` and `demo`.
- **Migration risk.** Worker and clients must change together. Keep the old `access_token` redirect for old mobile builds behind `client=mobile` for one release window, then remove it; the web console can switch in one deploy. Stored tokens keep working. The 60 s code store needs KV or a Durable Object (new binding). Moving to a GitHub App forces every user to sign in again and install the app.

### C. No browser-enforced policy on the console
Covers M1, I3, N21 (iframe images), and limits A, D.

- **Root cause.** Pages serves the SPA with default headers.
- **Fix design.** `apps/console/public/_headers` with: `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self' https://api.github.com https://auth.kaihuman.com <share origin> <rss proxy>; frame-ancestors 'none'; base-uri 'none'; form-action 'self' http://localhost:*`, plus `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`. Move the inline script in `index.html` to a file. Start with `Content-Security-Policy-Report-Only` for one release.
- **Regression tests.** A build test that reads `dist/_headers` and asserts the directives; a test that `index.html` has no inline `<script>` body.
- **Migration risk.** A self-hosted share URL (M6 override) is blocked by `connect-src` unless listed; decide whether to keep that feature. Remote markdown images keep working only with `https:` in `img-src`. The `/auth/cli` form post needs the `form-action` entry.

### D. The token is handed to places that cannot protect it
Covers N1, N2, M4, M6, L4, N14, N20, L3.

- **Root cause.** One long-lived, broad credential is copied to wherever a feature needs GitHub access.
- **Fix design.** Extension bridge: request/response over extension messaging with an id check, no DOM attribute. CLI hand-off: explicit click naming the port, `state` required. iOS widget: shared Keychain group only, delete the UserDefaults fallback. Android widget: wrap the value with an Android Keystore key; set `allowBackup=false` or exclusion rules through the config plugin. Share override: bind consent to the origin and check it on every path including revoke.
- **Defense in depth.** Theme B's per-repo GitHub App. Share-worker session credential (theme E) so the GitHub token never leaves `api.github.com`.
- **Regression tests.** `ExtensionAuthBridge.test.tsx`: after render with a token, `document.body` has no attribute containing it. `AuthCli.test.tsx`: no form is submitted before a click; empty `state` is refused. Plugin test: generated manifest has `allowBackup="false"`. Share: revoke with an override and no consent for that origin makes no request.
- **Migration risk.** The published browser extension reads the DOM attribute today: ship the extension update first and keep the attribute for one release. Removing the iOS fallback signs the widget out until the app is opened once. CLI versions that do not send `state` stop working; check `apps/cli` sends it before enforcing.

### E. Share service: identity, abuse and availability
Covers M11, L8, L9, N7, N9, N15, N16, I2, I4.

- **Root cause.** The worker uses "any valid GitHub token" as both identity and rate key, and does blocking writes on public paths.
- **Fix design.** Verify that the token belongs to our client id (GitHub's token-check endpoint, called by the worker with the client secret), then issue a short-lived signed session for the share API. Make the event write non-blocking (`ctx.waitUntil`) and tolerate its failure; dedupe per token and minute. Enforce quota with one conditional `INSERT … SELECT … WHERE used + ? <= quota` statement. Add a cron trigger that deletes expired objects. Cloudflare rate-limit rules on `/api/*` and `/d/*/blob`. Landing page shows the GitHub login and labels the business name as provided by the sender.
- **Regression tests.** `download.test.ts`: `insertEvent` rejects → 200 and body intact. `files.test.ts`: 100 concurrent uploads at limit 30 → at most 30 accepted. `auth.test.ts`: a token for another app id → 401; a malformed Bearer makes zero outbound fetches. `landing.test.ts`: page contains the login and the "unverified" marker. Sweep test with a fake clock.
- **Migration risk.** Old share links keep working: the URL format, key and blob layout do not change. Existing rows have no stored login; add a nullable column and show the numeric id or "GitHub user" for old rows. The session credential needs matching console and mobile releases; accept both for one window. The token-check call needs the OAuth client secret in the share-worker (new secret).

### F. File encryption format cannot evolve
Covers M5, M7, L11, L12, N21 (normalisation).

- **Fix design.** New header `kh1:` + KDF id + iteration count + salt + IV + ciphertext; 600k PBKDF2 (or Argon2id where available); file path as AAD; NFC-normalise the passphrase. Decrypt accepts the old three-part format and re-encrypts on next save. Stop persisting passphrases; if kept, wrap with a non-extractable AES key held in IndexedDB.
- **Regression tests.** Old-format fixture still decrypts. Swapping two v1 files fails to decrypt. Stored blob does not decode with the old djb2 routine. NFC and NFD forms open the same file.
- **Migration risk.** Highest in this review: a mistake locks users out of their own files. Mobile's polyfill (`crypto-polyfill.ts`) and the CLI must read v1 before any client writes it; ship readers one release ahead of writers. Path-as-AAD breaks on file rename unless rename re-encrypts; consider a random file id in the header instead. Saved passphrases cannot be migrated silently; users re-enter them once.

### G. Mobile data at rest and link surface
Covers M8, N4, N6, L5, L6, L7.

- **Fix design.** One external-URL gate (`+native-intent`) that maps through `parseDeepLink` and rejects everything else. Quick-entry accepts only allowlisted target files and shows the target. Cache moves out of backed-up storage with a file-protection class. Native `writeSharedFile` takes an enum, not a name.
- **Regression tests.** Route test: `kaihuman://quick-entry?path=.github/workflows/x.yml` resolves to no route. Native unit tests: `writeSharedFile("../x")` and `("github-token")` are rejected. Cache path test asserts a no-backup directory.
- **Migration risk.** Existing cache must be moved or dropped on first launch (a re-sync, slow on large repos). Home-screen shortcuts or Siri shortcuts that users built on undocumented routes stop working.

### H. CI and supply chain
Covers L14, L15, N8, N19, N21 (installer), I4.

- **Fix design.** `pnpm exec wrangler` in the template; `environment: production` restricted to `main` on deploy jobs; job-level `contents: write` only on the release job; SHA-pin first-party actions in jobs with secrets; `persist-credentials: false`; scheduled `pnpm audit --prod --audit-level high`; dependency-update bot; remove stale `minimumReleaseAgeExclude` entries; build provenance for CLI releases.
- **Regression tests.** A workflow lint test (script over `.github/workflows/*.y*ml`) that fails on: `uses:` without a 40-hex SHA in a job that references `secrets.`, `npm i -g`, workflow-level `contents: write`, a deploy job without `environment:`.
- **Migration risk.** Moving secrets into an environment needs a one-time settings change by a repository admin; deploys fail until then. Audit gating will fail on day one unless astro and the MCP SDK are bumped first.

## 4. Open items for round 3

- Run the proofs: H1 and L1/N3 in a real browser; H2 on an Android device with a second app holding the scheme; N5 and N17.
- Inspect deployed state: Pages response headers, the OAuth client type (decides M3), `workers.dev` routes, the real D1 binding, Android manifest from a prebuild (`allowBackup`).
- Not reviewed: `apps/kb-mcp` transport (decides N8), `browser-extension`, `desktop-palette`, `apps/cli`, `.github/scripts`, screenshot/app-switcher privacy, `cargo audit`, and whether pinned action SHAs match their tag comments.
