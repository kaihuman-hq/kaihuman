# Security review — round 1 of 3 (study, threat model, findings)

Date: 2026-12-06. Scope: `apps/console`, `apps/mobile`, `apps/auth-worker`, `apps/share-worker`, and the secret/crypto/parsing parts of `packages/core`, `packages/formats`, `packages/ui`, plus `.github/workflows` and the lockfile. Read-only review of source; no code changed. Nothing was run against production, and deployed Cloudflare settings (headers, secrets, D1 id, WAF rules) were not inspected.

**Result: 0 critical, 2 high, 11 medium, 15 low, 4 info. No secrets found in the repository — nothing to rotate.**

Fix first: H1 (RSS XSS) and H2 (unbound sign-in callback). Together with M1 (no CSP) and M3 (`repo` scope) they decide how bad any other bug becomes.

## Threat model

### Assets

| Asset | Where it lives | Worth |
|---|---|---|
| GitHub access + refresh token (scope `repo`) | Web: localStorage `lifeos_gh_token` + IndexedDB. Mobile: Keychain/Keystore, plus plaintext copy in App Group UserDefaults / SharedPreferences | Read/write to **all** of the user's private repos |
| Repo content (todos, notes, business docs) | GitHub; decrypted copies in browser memory, mobile widget and Spotlight files | Personal and business data |
| File passphrases (`.enc` files) | User's head; optionally "remembered" in localStorage | Decrypts encrypted repo files |
| Share-link key (256-bit) | URL fragment only | Decrypts one shared blob |
| Share ciphertext + metadata (label, business name, events) | R2 + D1 on share-worker | Low alone; metadata is plaintext |
| OAuth client secret, Cloudflare API token | Worker secrets, GitHub Actions secrets | Mint tokens / deploy code |

### Actors

- **Remote web attacker**: gets the victim to open a link or page.
- **Content author**: controls an RSS feed, a markdown file, or an imported file the victim loads.
- **Third-party infrastructure**: the RSS proxy (`fly.urbanisierung.dev`), npm packages, GitHub Actions.
- **Malicious app on the same device** (mainly Android): can register the `kaihuman://` scheme.
- **Device/backup holder**: lost phone, extracted backup, shared computer.
- **Share-link recipient** and **anyone holding a share token**.
- **Abusive signed-in user**: any GitHub account can use the share service.

### Trust boundaries

1. Browser ⇄ auth-worker ⇄ GitHub OAuth (token crosses in a redirect URL).
2. Console origin ⇄ untrusted content rendered inside it (RSS, markdown, attachments).
3. Console/mobile ⇄ share-worker (GitHub token sent as Bearer; server must never see share keys).
4. Share landing page ⇄ anonymous recipient.
5. Mobile app ⇄ OS (deep links, widgets, shared containers, backups, notifications).
6. Repo ⇄ CI ⇄ Cloudflare (deploy credentials).

## Findings

Severity is impact × likelihood for this app as built today. "Unverified" marks what could not be confirmed from source alone.

### High

| ID | Finding | Where | Attack | Fix direction |
|---|---|---|---|---|
| H1 | Stored XSS: RSS `<description>` rendered as raw HTML. Comment claims "sanitized HTML"; no sanitizer exists in the repo. | `packages/ui/src/LifeOS/Organisms/Widgets/RssWidget.tsx:278-279`; `packages/formats/src/rss.ts:78-95,141` | A feed author — or the third-party proxy the feed passes through (`RssLogic.ts:25`) — ships `<img src=x onerror=…>`. In FOCUS mode it runs in the console origin and reads the GitHub token (H1 → full repo access) and the saved passphrases (M5). | Render as text, or sanitize with a strict allowlist. Correct the comment. Add a regression test with an `onerror` payload. |
| H2 | Sign-in callback accepts any token with no proof the app started a login. Web: `/?access_token=…`. Mobile: `kaihuman://auth/callback?access_token=…` on a custom scheme. The worker's `state` check only covers GitHub → worker. | `packages/core/src/stores/auth.store.ts:220-250`; `apps/mobile/src/runtime/pending-url.ts:55-59`; `apps/mobile/src/screens/login-screen.ts:28-47`; `apps/mobile/app/login.tsx:23-27`; `apps/auth-worker/src/index.ts:24,97-101` | (a) Login fixation: attacker sends a link carrying *their* token; the victim is silently signed into the attacker's account and then commits notes, todos and captures to the attacker's repo. (b) Android: another app registers `kaihuman://` and receives the victim's real token. | Client generates a nonce (or PKCE verifier) before `/login`; worker returns a one-time code bound to it; client redeems it and rejects callbacks with no pending login. Mobile: https universal/app links instead of a custom scheme. |

### Medium

| ID | Finding | Where | Attack | Fix direction |
|---|---|---|---|---|
| M1 | Console ships no CSP and no security headers; no clickjacking protection. (Dashboard-set headers unverified.) | `apps/console/index.html`; `apps/console/public/` has no `_headers` | Nothing limits H1 or any future XSS: inline handlers run and data can be sent anywhere. The app can be framed. | Add `public/_headers`: `script-src 'self'`, tight `connect-src`, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy`. |
| M2 | Tokens travel in the URL **query** of the callback redirect. | `apps/auth-worker/src/index.ts:97-101` | Access and refresh tokens land in browser history and in request logs for the app host before `replaceState` runs. | Covered by the H2 fix (one-time code); at minimum use the fragment. |
| M3 | OAuth scope is `repo`: every private repo, read and write. | `apps/auth-worker/src/index.ts:55` | Any token leak (H1, H2, M4, M6) exposes all repos, not only the data repo. | GitHub App with per-repo `contents` permission, user picks the data repo. |
| M4 | Mobile mirrors the GitHub token in plaintext outside Keychain/Keystore for the widgets. | `apps/mobile/modules/kaihuman-shared/ios/KaihumanSharedModule.swift:77-84`; `targets/ios-widget/SharedTodoStore.swift:345`; `modules/kaihuman-shared/android/…/KaihumanSharedModule.kt:99-102`; `targets/android-widget/TodoCommit.kt:133` | Token readable from a device backup or a rooted device. | iOS: shared Keychain access group only. Android: Keystore-wrapped storage. Remove the plaintext fallback. |
| M5 | "Remembered" file passphrases are obfuscated with a hardcoded key and a djb2 keystream, in localStorage. | `packages/core/src/stores/password.store.ts:13-42` | Anyone with localStorage access (H1, shared computer) recovers every saved passphrase in one pass. | Don't persist; or wrap with a non-extractable WebCrypto key in IndexedDB. |
| M6 | Share-service URL can be overridden from localStorage; the raw GitHub token is sent there as Bearer. Whether the consent step blocks the first request is unverified. | `apps/console/src/lib/business/share.ts:84-90,130-143`; `apps/console/src/pages/SharedPage.tsx:54-93` | XSS or a social-engineered "self-hosted" setting redirects the `repo`-scoped token to an attacker's server. | Share-worker issues its own short-lived credential; never send the GitHub token to a non-default host. |
| M7 | Passphrase file encryption: PBKDF2-SHA256 at 100k iterations, no version byte, no AAD, derived key extractable. | `packages/core/src/utils/crypto.ts:20-30,84,94-102`; mirrored in `apps/mobile/src/runtime/crypto-polyfill.ts:42-79` | Encrypted files sit in a git repo; a weak passphrase is cheap to brute-force offline. The format cannot be upgraded without a break. | Versioned header carrying KDF + parameters; raise cost (≥600k or Argon2id); `extractable: false`; bind file path as AAD. |
| M8 | Decrypted content written in plaintext to widget/Spotlight shared files. Whether `.enc` notes are excluded is unverified. | `KaihumanSharedModule.swift:65-68,144-158`; `apps/mobile/src/adapters/widget-bridge.ts`; `apps/mobile/src/spotlight/spotlight.ts:96` | Todo and note titles readable from backups and system search. | Set file protection class; exclude encrypted/sensitive files from widget and Spotlight data. |
| M9 | The shared-container `pending-url` is fed to the same handler as real deep links, including the auth-callback branch. | `apps/mobile/targets/…/KaihumanAppDelegate.swift:21-35`; `apps/mobile/src/runtime/pending-url.ts:68-76`; `KaihumanSharedModule.kt:104-108` | A second path to H2: a queued URL can swap the signed-in account. | Allowlist routes accepted from `pending-url`; never `auth-callback`. |
| M10 | `/refresh` has no Origin check and no rate limit; it uses our client secret for any caller. | `apps/auth-worker/src/index.ts:128-152` | A stolen refresh token can be exchanged from anywhere, indefinitely. | Check `Origin` (web), rate-limit by IP, rotate refresh tokens. |
| M11 | Share-worker accepts any valid GitHub token, including ones issued to other OAuth apps; a revoked token keeps working up to 5 minutes. | `apps/share-worker/src/auth.ts:35-38,69-76` | A token harvested by an unrelated app can list, revoke and upload the user's shares. | Verify the token belongs to our client id (GitHub token-check endpoint), or use our own session (see M6). |

### Low

| ID | Finding | Where | Fix direction |
|---|---|---|---|
| L1 | RSS `link`/`comments` go into `href` with no scheme check (`javascript:` execution unverified). | `RssWidget.tsx:88,120,265,285` | Allow only `http:`/`https:`. |
| L2 | Token stored in both localStorage and IndexedDB; refresh token in IndexedDB. | `auth.store.ts:28,100-130` | Drop the localStorage copy; longer term keep the refresh token server-side in an HttpOnly cookie. |
| L3 | First 10 characters of the token logged at debug level. | `auth.store.ts:271` | Remove. |
| L4 | Android `allowBackup` not set (template default true, unverified); worsens M4. | `apps/mobile/app.json`, `plugins/with-kaihuman-widgets.ts` | `allowBackup=false` or data-extraction rules. |
| L5 | Deep links prefill content and take `path` straight from the URL; no write without a tap. | `apps/mobile/src/navigation/routes.ts:98-130`; `app/quick-entry.tsx:11`; `app/files/[...path].tsx:9-12` | Validate `path` against allowed prefixes, reject `..`, show the target before saving. |
| L6 | Notifications show todo text on the lock screen. | `apps/mobile/src/notifications/scheduler.ts:15-22` | "Hide content" setting. |
| L7 | `writeSharedFile(name)` does not sanitize `name` (callers pass constants today). | `KaihumanSharedModule.swift:65-68` | Reject separators in native code. |
| L8 | Share upload quota/rate check races; limit is per GitHub user only; no sweep of expired objects. | `apps/share-worker/src/files.ts:116-141` | Cloudflare rate-limit rule on `/api/files`; scheduled cleanup. |
| L9 | Public blob download writes a D1 event per GET with no limit. | `apps/share-worker/src/download.ts:36-52` | Rate-limit or dedupe per token. |
| L10 | Auth-worker reflects GitHub error strings; plain-text responses lack `nosniff`; `state` compared with `!==`. | `apps/auth-worker/src/index.ts:64,72-75,88,94,149` | Fixed messages, `nosniff`, constant-time compare. |
| L11 | Decrypt distinguishes format errors from wrong password; hex parsed with `parseInt`, no length cap. | `packages/core/src/utils/crypto.ts:44-51,100,107` | Validate up front, one generic error. |
| L12 | Saved-password map is a plain object keyed by file path (`__proto__` key pattern). | `password.store.ts:69,99-100` | `Map` or `Object.create(null)`. |
| L13 | RSS parsed by regex with no size cap. | `packages/formats/src/rss.ts:107-136` | Cap feed size before parsing. |
| L14 | Release workflows grant `contents: write` to the whole workflow, including install/build jobs; first-party actions pinned by tag in jobs holding the Cloudflare token. | `.github/workflows/release-binaries.yml:16-17`; `release-extension.yml:13-14`; e.g. `deploy-auth-worker.yml:26` | Scope write to the release job; SHA-pin actions in deploy/release jobs. |
| L15 | CI installs tools outside the lockfile: global `wrangler` in a job with Cloudflare secrets; maestro download with no checksum (partly unverified). | `.github/workflows/template-deploy-to-cloudflare.yaml:63`; `mobile-screenshots.yml` (~80) | Use the locked `pnpm exec wrangler`; verify sha256. |

### Info

| ID | Note | Where |
|---|---|---|
| I1 | RSS proxy is a third party that sees every feed URL and can alter content (feeds H1). Remote markdown images load without restriction. | `packages/ui/src/LifeOS/Organisms/Widgets/RssLogic.ts:25` |
| I2 | Share metadata (label, kind, business name) is plaintext on the server and not bound to the ciphertext as AAD; a server-side change only alters the displayed label/filename. | `packages/formats/src/share/crypto.ts:25-41` |
| I3 | Attachment tab opens a blob URL in the app origin without `noopener`. Safe with today's MIME allowlist; adding SVG/HTML would make it XSS. | `apps/console/src/lib/business/receipt.ts:32-48` |
| I4 | `minimumReleaseAgeExclude` bypasses the release-age gate for some packages, including a `0.0.0` one — confirm provenance. `share-worker/wrangler.jsonc` has a placeholder D1 id. Revoke returns 403 vs 404 for foreign tokens (128-bit, not enumerable). | `pnpm-workspace.yaml`; `apps/share-worker/wrangler.jsonc`; `apps/share-worker/src/files.ts:191-192` |

## Verified sound

- **Share links**: AES-256-GCM, fresh random 12-byte IV, per-share 256-bit key from `crypto.getRandomValues`, 128-bit token; key only in the URL fragment and never sent to the server; one generic decrypt error (`packages/formats/src/share/crypto.ts:19-71`).
- **Share landing page**: nonce CSP with `default-src 'none'`, `frame-ancestors 'none'`, `no-referrer`, `no-store`, `nosniff`; all untrusted values escaped; blob served as `application/octet-stream` (`apps/share-worker/src/landing.ts:30-51`, `respond.ts:6-33`, `download.ts:49-51`).
- **Share-worker API**: every `/api/*` route authenticated; every query bound and scoped by user id; exact-match CORS allowlist without credentials; token/label regexes prevent key traversal; expiry and revoke enforced (`index.ts:67-73`, `db.ts`, `cors.ts:10-28`, `files.ts:66-102`).
- **Auth-worker**: random `state` in an HttpOnly/Secure/SameSite=Lax path-scoped cookie; fixed redirect targets (no open redirect); secrets are Worker secrets; tokens not logged (`index.ts:48-58,72-74,97,158-185`).
- **Console**: markdown via react-markdown without raw HTML and with the default URL filter; preview iframe sandboxed without scripts; no `eval`, `postMessage` or `message` listeners; service worker does not cache API responses; no third-party scripts or analytics.
- **Mobile**: primary token in SecureStore; logout clears both copies; no WebView; no ATS exceptions; randomness from expo-crypto with no `Math.random` fallback; no token logging; no analytics SDK.
- **Supply chain**: lockfile committed and `--frozen-lockfile` everywhere; build scripts allowlisted; release-age gate on; every workflow has a `permissions:` block; no `pull_request_target`; PR workflows hold no secrets; no untrusted expression interpolation into `run:`; third-party actions SHA-pinned.

## Not covered in round 1

- Deployed configuration: Cloudflare headers, WAF/rate-limit rules, production `CONSOLE_ORIGINS`, registered OAuth callback URL.
- Generated native projects (Android manifest, iOS Info.plist) — not checked in.
- `apps/kb-mcp`, `browser-extension`, `desktop-palette`, `cli`.
- Import parsers in `packages/formats` beyond RSS, YAML and dashboard config.
- Dependency CVE scan (`pnpm audit`).
- Items marked unverified above: L1 execution, M6 consent gating, M8 `.enc` exclusion, L4 default, L15 maestro step.
