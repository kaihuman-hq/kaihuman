// Shoots the built extension pages with chrome.* stubbed, light + dark.
// Usage: node doc/layout-polish/scripts/shoot-ext.mjs <label>
//   LP_OUT=<dir> overrides the output folder.
// Pages: newtab.html (1440x900, viewport + full), index.html = popup (400x600), sidepanel.html (420x900).
// Prints one JSON line of metrics per page and theme; plan.md says which values each task must reach.
import path from 'node:path';
import { chromium } from 'playwright';
import { launchOptions, outDir, repoRoot, serve } from './serve.mjs';

const out = outDir(process.argv[2] ?? 'now');

// Runs in the page before any script: canned answers for the background worker.
const stub = () => {
  const now = Date.now();
  const iso = new Date().toISOString();
  const bm = (title, host, tags = [], pinned = false) => ({
    id: title,
    title,
    url: `https://${host}/x`,
    tags,
    createdAt: iso,
    updatedAt: iso,
    useCount: 3,
    lastUsedAt: iso,
    pinned,
  });
  const today = {
    events: [
      {
        name: 'Team Offsite',
        type: 'event',
        date: '2026-12-20',
        daysUntil: 4,
        path: '.kh/personal.events.csv',
      },
    ],
    inProgress: [
      { text: 'Implement demo mode', path: '.kh/projects.todos.md' },
      { text: 'Record the product video', path: '.kh/projects.todos.md' },
      { text: 'Plan the launch checklist with Nora', path: '.kh/work.todos.md' },
    ],
    overdue: [],
    inbox: { path: '.kh/inbox.todos.md', count: 12 },
    readLater: [],
    readLaterReasons: {},
    archive: [],
    unreadCount: 0,
    habits: [
      {
        path: '.kh/health.habit.csv',
        name: 'health',
        checkedToday: false,
        streak: 15,
        atRisk: true,
        week: [true, true, true, true, true, true, false],
      },
      {
        path: '.kh/read.habit.csv',
        name: 'read-10-minutes',
        checkedToday: false,
        streak: 0,
        atRisk: false,
        week: [false, false, false, false, false, false, false],
      },
    ],
    timers: [
      {
        path: '.kh/work.timetracking.csv',
        name: 'working-time',
        running: true,
        closedMinutes: 380,
        runningSince: '13:00',
      },
    ],
    clocks: [
      { zone: 'Europe/London', label: 'London' },
      { zone: 'America/New_York', label: 'New York' },
    ],
    business: null,
    actionLogPath: '.kh/daily.actionlog.md',
    braindumps: [
      {
        path: 'a.md',
        sha: '1',
        title: 'we already monitor our own apps',
        text: 'in context of the incident we could reuse the probes',
        createdAt: now - 864e5,
      },
      {
        path: 'b.md',
        sha: '2',
        title: 'Split the work in dedicated sessions',
        text: '',
        createdAt: now - 864e5,
      },
    ],
    braindumpCount: 14,
    resurface: [],
    fetchedAt: now,
  };
  const bookmarks = [
    bm('Control PROD', 'control.example.io', [], true),
    bm('Gemini', 'gemini.google.com', [], true),
    bm('Claude Code', 'claude.ai', [], true),
    bm('Control DEV', 'control.dev.example.com', ['dev']),
    bm('Control INT', 'control.int.example.com', ['int']),
    bm('ccma', 'github.com'),
    bm('Console Legacy Dev', 'console.dev.example.com', ['dev']),
    bm('Claude Design', 'claude.ai'),
    bm('[DEPLOY/PROD] Unified', 'github.com', ['prod']),
    bm('Kaihuman', 'app.kaihuman.com'),
    bm('Camunda Okta', 'okta.example.com'),
  ];
  const groups = [
    { id: 'a', name: 'business', tabCount: 8, favorite: true },
    { id: 'b', name: 'weeklyfoo', tabCount: 3, favorite: true },
    { id: 'c', name: 'personal', tabCount: 4, favorite: false },
    { id: 'd', name: 'u11g slack', tabCount: 1, favorite: false },
  ];
  const statuses = ['GitHub', 'Claude', 'AWS', 'Cloudflare', 'GCP'].map((name, i) => ({
    name,
    level: i === 3 ? 'degraded' : 'operational',
    description: '',
    link: 'https://x',
    checkedAt: now,
  }));
  const reply = (m) =>
    ({
      GET_BOOKMARKS: { bookmarks },
      LIST_PINNED_TAB_GROUPS: { groups, activeId: null },
      GET_TODAY: { today, ranking: {} },
      REFRESH_TODAY: { today },
      GET_SYNC_STATUS: { syncedAt: now - 6e4, pendingOpens: 0 },
      GET_AI_CARDS: { focus: 'set up bosun 0.14.0 in booster mode' },
      SYNC_REPO_WITH_DESKTOP: { changed: false },
      GET_SERVICE_STATUS: { statuses },
    })[m.type] ?? {};
  const ev = { addListener() {}, removeListener() {} };
  const data = { lifeos_token: 't', lifeos_repo: 'demo-user/life-os' };
  const get = (keys, cb) => {
    const r = {};
    for (const k of [].concat(keys ?? [])) if (k in data) r[k] = data[k];
    cb?.(r);
    return Promise.resolve(r);
  };
  window.chrome = {
    runtime: {
      sendMessage: (m, cb) =>
        new Promise((done) =>
          setTimeout(() => {
            cb?.(reply(m));
            done(reply(m));
          }, 5),
        ),
      lastError: undefined,
      onMessage: ev,
      getURL: (p) => p,
      id: 'x',
      connect: () => ({ onMessage: ev, onDisconnect: ev, postMessage() {} }),
    },
    storage: {
      local: {
        get,
        set: (_v, cb) => {
          cb?.();
          return Promise.resolve();
        },
        remove: () => Promise.resolve(),
      },
      session: {
        get: (_k, cb) => {
          cb?.({});
          return Promise.resolve({});
        },
        set: () => Promise.resolve(),
      },
      onChanged: ev,
    },
    permissions: {
      request: () => Promise.resolve(true),
      contains: (_p, cb) => {
        cb?.(true);
        return Promise.resolve(true);
      },
    },
    windows: { getCurrent: () => Promise.resolve({ id: 1 }) },
    sidePanel: { open: () => Promise.resolve() },
    tabs: { query: () => Promise.resolve([]), onActivated: ev, onUpdated: ev },
  };
};

const metrics = () => {
  const cs = (e) => getComputedStyle(e);
  const sizes = {};
  const borders = {};
  for (const e of document.querySelectorAll('body *')) {
    const c = cs(e);
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) {
      sizes[c.fontSize] = (sizes[c.fontSize] ?? 0) + 1;
    }
    if (Number.parseFloat(c.borderTopWidth) > 0 && c.borderTopColor !== 'rgba(0, 0, 0, 0)') {
      const k = `${e.tagName} r=${c.borderRadius}`;
      borders[k] = (borders[k] ?? 0) + 1;
    }
  }
  return {
    fonts: [...document.fonts].map((f) => `${f.family} ${f.weight} ${f.status}`),
    under12px: Object.entries(sizes)
      .filter(([s]) => Number.parseFloat(s) < 12)
      .reduce((n, [, c]) => n + c, 0),
    sizes,
    borders,
    heads: [...document.querySelectorAll('h1,h2,h3')]
      .slice(0, 10)
      .map((h) => `${h.textContent.trim().slice(0, 20)} ${cs(h).fontSize}/${cs(h).fontWeight}`),
  };
};

const PAGES = [
  { name: 'newtab', file: 'newtab.html', width: 1440, height: 900, full: true },
  { name: 'popup', file: 'index.html', width: 400, height: 600, full: false },
  { name: 'sidepanel', file: 'sidepanel.html', width: 420, height: 900, full: false },
];

const server = await serve(path.join(repoRoot, 'apps/browser-extension/dist'));
const browser = await chromium.launch(launchOptions);
for (const theme of ['dark', 'light']) {
  for (const p of PAGES) {
    const ctx = await browser.newContext({
      viewport: { width: p.width, height: p.height },
      colorScheme: theme,
    });
    await ctx.addInitScript(stub);
    const page = await ctx.newPage();
    const failed = [];
    page.on(
      'response',
      (r) => r.status() >= 400 && failed.push(`${r.status()} ${r.url().split('/').pop()}`),
    );
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await page.goto(`${server.url}/${p.file}`);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(out, `${p.name}-${theme}.png`) });
    if (p.full)
      await page.screenshot({
        path: path.join(out, `${p.name}-full-${theme}.png`),
        fullPage: true,
      });
    console.log(
      JSON.stringify({
        page: p.name,
        theme,
        failed,
        errors: errors.slice(0, 4),
        ...(theme === 'dark' ? await page.evaluate(metrics) : {}),
      }),
    );
    await ctx.close();
  }
}
await browser.close();
server.close();
console.log(`shots in ${out}`);
