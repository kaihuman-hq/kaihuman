// Contrast audit of the web preview: node scripts/contrast-audit.cjs [outDir] [route,...]
// Export first: npx expo export --platform web --output-dir dist
// Visits every route in demo mode (iOS and Android look, light and dark) and measures what is on
// screen: text and placeholders need 4.5:1, icons 3:1, against the background they really sit on.
// Also lists colours that are not in the theme. Exit code 1 when something fails.
// Steps after `@`: `label:X`, `testid:X`, `hold:testid`, `fill:Label=value`, or visible text.
// What iOS draws itself (Liquid Glass, native headers) is not visible here; check it on a device.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const dist = path.resolve(process.env.DIST || path.join(__dirname, '..', 'dist'));
const out = process.argv[2] ? path.resolve(process.argv[2]) : null;
const file = (f) => `/files/${f}`;
const STOCKS = file('.kh/portfolio.stocks.csv');
const METERS = file('.kh/utilities.consumption.csv');
const ALL = [
  '/login',
  '/onboarding',
  '/reminders',
  '/dashboard',
  '/dashboard@testid:menu-button',
  '/dashboard@label:Add',
  '/dashboard@hold:tab-dashboard',
  '/dashboard@label:Choose dashboard@Finance',
  '/dashboard@label:Choose dashboard@Tools',
  '/dashboard@label:Choose dashboard@Reading',
  '/dashboard@label:Choose dashboard',
  '/board',
  '/board@Tasks',
  '/board@label:Board',
  '/board@label:Board@label:Filter',
  '/tasks',
  '/capture',
  '/ideas',
  '/ideas@Weekly review template',
  '/more',
  '/more/settings',
  '/more/notifications',
  '/more/palette',
  '/more/usage',
  '/analytics',
  '/business',
  '/business/time',
  '/business/payment',
  '/braindumps',
  '/knowledge',
  '/wiki',
  '/wiki@clients',
  '/repos',
  '/scan',
  '/weekly-review',
  '/search',
  '/search?q=review',
  '/quick-todo',
  '/quick-todo@fill:Todo=Call the bank',
  '/quick-note',
  '/quick-log',
  '/quick-idea',
  '/quick-knowledge',
  '/quick-braindump',
  '/quick-inbox',
  '/files',
  ...[
    'notes/welcome.md',
    '.kh/news.rss.json',
    '.kh/projects.todos.md',
    '.kh/health.habit.csv',
    '.kh/work.timetracking.csv',
    '.kh/personal.events.csv',
    '.kh/daily.actionlog.md',
    '.kh/world.timezones.json',
    '.kh/reading.readitlater.json',
    '.kh/browser.bookmarks.json',
    '.kh/monthly.budget.csv',
    '.kh/metrics.data-collection.csv',
    '.kh/ai.prompts.md',
    '.kh/shell.commands.md',
    '.kh/trips.travel.json',
    '.kh/board.board-overview.json',
    '.kh/command-palette.settings.json',
    'data/reading-list.csv',
    'data/app-settings.json',
    '.kh/business/business.yaml',
    'notes/secret.md.enc',
  ].map(file),
  STOCKS,
  `${STOCKS}@Value`,
  `${STOCKS}@Change`,
  `${STOCKS}@Forecast`,
  METERS,
  `${METERS}@Years`,
  `${METERS}@Monthly`,
  `${METERS}@Compare`,
];
const routes = process.argv[3] ? process.argv[3].split(',') : ALL;
const types = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.ttf': 'font/ttf',
};

const server = http.createServer((req, res) => {
  const p = path.join(dist, decodeURIComponent(req.url.split('?')[0]));
  const f = fs.existsSync(p) && fs.statSync(p).isFile() ? p : path.join(dist, 'index.html');
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

/** Runs in the page: every text, icon, placeholder and SVG mark with its measured contrast. */
function measure() {
  const parse = (s) => {
    const m = /rgba?\(([^)]+)\)/.exec(s || '');
    if (!m) return null;
    const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).map(Number);
    return [r, g, b, a];
  };
  const over = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
  const lum = (c) => {
    const [r, g, b] = c.slice(0, 3).map((v) => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const hex = (c) =>
    `#${c
      .slice(0, 3)
      .map((v) => Math.round(v).toString(16).padStart(2, '0'))
      .join('')}`;
  // `elementsFromPoint` skips what ignores touches, such as icons and bar backgrounds.
  const style = document.head.appendChild(document.createElement('style'));
  style.textContent = '*{pointer-events:auto !important}';
  const stack = (el) => {
    const r = el.getBoundingClientRect();
    return document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  };
  const ground = (el) => {
    const layers = [];
    let opacity = 1;
    for (let e = el; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
    // What is painted under the middle of the element, siblings (bar backgrounds) included.
    const hit = stack(el);
    for (const e of hit.slice(Math.max(0, hit.indexOf(el)))) {
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c && c[3] > 0) layers.push(c);
      if (c && c[3] === 1) break;
    }
    const bg = layers.reverse().reduce((b, l) => over(l, b), [255, 255, 255, 1]);
    return { bg, opacity };
  };
  const shown = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    // Covered by something opaque (a sheet, the screen on top) or clipped: not on screen.
    const hit = stack(el);
    const at = hit.indexOf(el);
    return (
      at >= 0 &&
      !hit
        .slice(0, at)
        .some((h) => !el.contains(h) && parse(getComputedStyle(h).backgroundColor)?.[3] === 1)
    );
  };
  const rows = [];
  const add = (el, kind, text, color) => {
    const c = parse(color);
    if (!c || c[3] === 0) return;
    const { bg, opacity } = ground(el);
    const fg = over([c[0], c[1], c[2], c[3] * opacity], bg);
    const disabled = Boolean(el.closest('[aria-disabled="true"]'));
    rows.push({
      kind,
      text: text.trim().slice(0, 40),
      fg: hex(fg),
      raw: hex(c),
      bg: hex(bg),
      disabled,
      ratio: Math.round(ratio(fg, bg) * 100) / 100,
    });
  };
  for (const el of document.querySelectorAll('*')) {
    const s = getComputedStyle(el);
    if (el.closest('svg')) {
      if (el.tagName === 'svg' || !shown(el)) continue;
      const paint = s.stroke !== 'none' ? s.stroke : s.fill;
      const c = parse(paint);
      if (el.tagName === 'text') add(el, 'text', el.textContent, s.fill);
      else if (c && Number(s.fillOpacity) === 1 && ['path', 'rect', 'circle'].includes(el.tagName))
        add(el, 'mark', el.tagName, paint);
      continue;
    }
    const own = [...el.childNodes]
      .filter((n) => n.nodeType === 3 && n.data.trim())
      .map((n) => n.data)
      .join('');
    if (own && shown(el))
      add(el, /material|symbol/i.test(s.fontFamily) ? 'icon' : 'text', own, s.color);
    if (/^(INPUT|TEXTAREA)$/.test(el.tagName) && el.type !== 'checkbox' && shown(el))
      add(
        el,
        'text',
        el.value || el.placeholder,
        el.value ? s.color : getComputedStyle(el, '::placeholder').color,
      );
    // Childless filled boxes: bars, dots, meters. Reported, not judged (tracks are quiet on purpose).
    const b = parse(s.backgroundColor);
    if (b && b[3] === 1 && el.childElementCount === 0 && !own && el.parentElement && shown(el)) {
      const { bg } = ground(el.parentElement);
      rows.push({
        kind: 'box',
        text: el.dataset.testid || '',
        fg: hex(b),
        raw: hex(b),
        bg: hex(bg),
        ratio: Math.round(ratio(b, bg) * 100) / 100,
      });
    }
  }
  style.remove();
  return rows;
}

const MIN = { text: 4.5, icon: 3, mark: 3, box: 0 };

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  if (out) fs.mkdirSync(out, { recursive: true });
  const exe = '/opt/pw-browsers/chromium';
  const browser = await chromium.launch(fs.existsSync(exe) ? { executablePath: exe } : {});
  const all = [];
  const notes = new Set();
  // Same content three times in a row: loading and transitions are over, however busy the machine.
  const settled = async (page) => {
    let last = '';
    for (let same = 0, i = 0; same < 3 && i < 60; i++) {
      await page.waitForTimeout(120);
      const now = await page.evaluate(
        () => location.pathname + document.body.innerText.replace(/\d/g, ''),
      );
      same = now === last ? same + 1 : 0;
      last = now;
    }
  };
  const visit = async (d, scheme, queue) => {
    for (let entry = queue.shift(); entry; entry = queue.shift()) {
      const [route, ...steps] = entry.split('@');
      // A fresh context per view: the app remembers where it was, and one view must not shape the next.
      const ctx = await browser.newContext({ colorScheme: scheme });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => notes.add(`page error: ${e.message}`));
      await page.setViewportSize({ width: d.width, height: d.height });
      const url = route + (d.qs ? (route.includes('?') ? '&' : '?') + d.qs : '');
      if (route === '/login') await page.goto(base + url);
      else {
        // On a cold load the login guard sometimes wins over /demo; opening it again settles that.
        for (let left = 5; left > 0; left--) {
          await page.goto(`${base}/demo${d.qs ? `?${d.qs}` : ''}`);
          const tiles = page.locator('[data-testid^="square-"]').first();
          if (
            await tiles.waitFor({ timeout: 6000 }).then(
              () => true,
              () => false,
            )
          )
            break;
          if (left === 1) notes.add(`${d.name} ${entry}: demo mode did not load`);
        }
        await settled(page);
        await page.evaluate((r) => {
          history.pushState({}, '', r);
          dispatchEvent(new PopStateEvent('popstate'));
        }, url);
      }
      await settled(page);
      for (const step of steps) {
        const [, how, arg] = /^(label|testid|hold|fill):(.+)$/.exec(step) || [null, 'text', step];
        const o = { timeout: 8000 };
        const run = {
          label: () => page.getByLabel(arg).filter({ visible: true }).first().click(o),
          testid: () => page.getByTestId(arg).filter({ visible: true }).first().click(o),
          hold: () =>
            page
              .getByTestId(arg)
              .filter({ visible: true })
              .first()
              .click({ ...o, delay: 900 }),
          fill: () =>
            page
              .getByLabel(arg.split('=')[0])
              .filter({ visible: true })
              .first()
              .fill(arg.split('=')[1], o),
          text: () =>
            page.getByText(arg, { exact: true }).filter({ visible: true }).first().click(o),
        }[how];
        await run().catch(() => notes.add(`${d.name} ${entry}: step "${step}" found nothing`));
        await settled(page);
      }
      const h = await page.evaluate(() =>
        Math.max(
          innerHeight,
          ...[...document.querySelectorAll('div')]
            .filter(
              (el) =>
                el.scrollHeight > el.clientHeight + 4 &&
                /auto|scroll/.test(getComputedStyle(el).overflowY),
            )
            .map((el) => el.scrollHeight + innerHeight - el.clientHeight),
        ),
      );
      await page.setViewportSize({ width: d.width, height: Math.min(h, 5000) });
      await page.waitForTimeout(350);
      for (const row of await page.evaluate(measure))
        all.push({ ...row, where: `${d.name}/${scheme} ${entry}` });
      if (out) {
        const name = entry.slice(1).replace(/[^\w-]+/g, '_');
        await page.screenshot({ path: path.join(out, `${d.name}-${scheme}-${name}.png`) });
      }
      await ctx.close();
    }
  };
  const devices = [
    { name: 'ios', width: 393, height: 852, qs: '' },
    { name: 'android', width: 412, height: 915, qs: 'platform=android' },
  ];
  await Promise.all(
    devices.flatMap((d) =>
      ['light', 'dark'].map(async (scheme) => {
        const queue = [...routes];
        await Promise.all(
          [0, 1, 2].map(async () => {
            await visit(d, scheme, queue);
          }),
        );
      }),
    ),
  );
  await browser.close();
  server.close();

  const group = (rows) => {
    const seen = new Map();
    for (const r of rows) {
      const key = `${r.kind} ${r.fg} on ${r.bg}${r.disabled ? ' (disabled)' : ''} = ${r.ratio}`;
      const g = seen.get(key) || { n: 0, where: new Set(), text: new Set() };
      g.n++;
      g.where.add(r.where);
      g.text.add(r.text);
      seen.set(key, g);
    }
    return [...seen].map(
      ([k, g]) =>
        `${k}  x${g.n}  ${[...g.where].slice(0, 3).join(' | ')}  [${[...g.text].slice(0, 4).join(', ')}]`,
    );
  };
  const tokens =
    fs.readFileSync(path.join(__dirname, '../src/theme/tokens.ts'), 'utf8') +
    fs.readFileSync(path.join(__dirname, '../src/theme/theme.ts'), 'utf8');
  const known = new Set((tokens.match(/#[0-9a-f]{6}/gi) || []).map((c) => c.toLowerCase()));
  const failing = all.filter((r) => r.ratio < MIN[r.kind]);
  console.log(
    `${all.length} measured, ${failing.length} below minimum\n${group(failing).join('\n')}`,
  );
  console.log(`\nNot in the theme:\n${group(all.filter((r) => !known.has(r.raw))).join('\n')}`);
  if (process.env.VERBOSE)
    console.log(
      `\nBoxes under 3:1:\n${group(all.filter((r) => r.kind === 'box' && r.ratio < 3)).join('\n')}`,
    );
  if (notes.size) console.log(`\nNotes:\n${[...notes].join('\n')}`);
  // A step that found nothing means a view was not measured.
  process.exitCode = failing.length || notes.size ? 1 : 0;
})();
