// Shoots the built console in demo mode, light + dark, 1440x900.
// Usage: node doc/layout-polish/scripts/shoot-console.mjs <label> [view ...]
//   label: output folder name (before, after-a4, ...). Views: default all.
//   LP_OUT=<dir> overrides the output folder. LP_FORCE_THEME=1 also sets <html data-theme>
//   (needed until task A2 lands: the demo seed pins the dark theme).
// Prints one JSON line of metrics per theme; plan.md says which values each task must reach.
import path from 'node:path';
import { chromium } from 'playwright';
import { launchOptions, outDir, repoRoot, serve } from './serve.mjs';

const [label = 'now', ...only] = process.argv.slice(2);
const out = outDir(label);
const ROUTES = [
  'stream',
  'ideas',
  'shortcuts',
  'business',
  'board',
  'tasks',
  'analytics',
  'knowledge',
  'clients',
];
const wants = (view) => only.length === 0 || only.includes(view);

const metrics = () => {
  const cs = (e) => getComputedStyle(e);
  const texts = [...document.querySelectorAll('.life-os-root *')].filter((e) =>
    [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()),
  );
  const sizes = {};
  for (const e of texts) sizes[cs(e).fontSize] = (sizes[cs(e).fontSize] ?? 0) + 1;
  const caps = texts
    .flatMap((e) =>
      [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()),
    )
    .filter((t) => t.length > 3 && /[A-Z]{3}/.test(t) && t === t.toUpperCase());
  const grid = [...document.querySelectorAll('.life-os-root *')].find(
    (e) => cs(e).display === 'grid' && e.children.length > 3,
  );
  const shell = document.querySelector('.kh-shell');
  return {
    htmlTheme: document.documentElement.getAttribute('data-theme'),
    rootTheme: document.querySelector('.life-os-root')?.getAttribute('data-theme'),
    interFaces: [...document.fonts].filter(
      (f) => f.family.includes('Inter') && f.status === 'loaded',
    ).length,
    under12px: Object.entries(sizes)
      .filter(([s]) => Number.parseFloat(s) < 12)
      .reduce((n, [, c]) => n + c, 0),
    caps: [...new Set(caps)].slice(0, 30),
    gridColumns: grid ? cs(grid).gridTemplateColumns : null,
    shellBg: shell ? cs(shell).backgroundColor : null,
    bodyBg: cs(document.body).backgroundColor,
  };
};

const server = await serve(path.join(repoRoot, 'apps/console/dist'), true);
const browser = await chromium.launch(launchOptions);
for (const theme of ['dark', 'light']) {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: theme,
    serviceWorkers: 'block',
  });
  const page = await ctx.newPage();
  const failed = [];
  page.on('requestfailed', (r) => failed.push(r.url()));
  page.on('response', (r) => r.status() >= 400 && failed.push(`${r.status()} ${r.url()}`));
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${server.url}/demo`);
  await page.waitForTimeout(3500);
  const shot = async (name, fullPage = false) => {
    if (!wants(name)) return;
    await page.waitForTimeout(1200);
    if (process.env.LP_FORCE_THEME) {
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      await page.waitForTimeout(300);
    }
    await page.screenshot({ path: path.join(out, `console-${name}-${theme}.png`), fullPage });
  };
  const go = (to) =>
    page.evaluate((t) => {
      history.pushState({}, '', t);
      dispatchEvent(new PopStateEvent('popstate'));
    }, to);
  const attempt = async (name, steps) => {
    try {
      await steps();
    } catch (e) {
      console.log(`${theme} ${name}: not shot (${String(e).slice(0, 120)})`);
    }
  };

  await shot('dashboard');
  await shot('dashboard-full', true);
  console.log(JSON.stringify({ theme, ...(await page.evaluate(metrics)) }));
  await attempt('files', async () => {
    if (!wants('files')) return;
    await page.getByRole('button', { name: /Files/ }).first().click({ timeout: 3000 });
    await shot('files');
    await page.keyboard.press('Escape');
  });
  await go('/');
  await page.waitForTimeout(800);
  await attempt('menu/settings', async () => {
    if (!wants('menu') && !wants('settings')) return;
    await page.getByText('kaihuman menu').first().click({ timeout: 3000 });
    await shot('menu');
    await page.locator('text="Settings"').last().click({ timeout: 3000 });
    await shot('settings');
    await page.keyboard.press('Escape');
  });
  for (const name of ROUTES) {
    if (!wants(name)) continue;
    await go(`/${name}`);
    await shot(name);
  }
  console.log(JSON.stringify({ theme, failed: failed.slice(0, 8), errors: errors.slice(0, 5) }));
  await ctx.close();
}
await browser.close();
server.close();
console.log(`shots in ${out}`);
