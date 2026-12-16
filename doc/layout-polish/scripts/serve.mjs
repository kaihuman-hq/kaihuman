// Static file server for built apps. `serve(root, spa)` resolves to { url, close }.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

export function serve(root, spa = false) {
  if (!fs.existsSync(path.join(root, 'index.html'))) {
    throw new Error(`No build in ${root}. Build the app first (see plan.md, shared header).`);
  }
  const server = http.createServer((req, res) => {
    let file = path.join(root, decodeURIComponent((req.url ?? '/').split('?')[0]));
    if (!file.startsWith(root)) {
      res.writeHead(403);
      return res.end();
    }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      if (!spa) {
        res.writeHead(404);
        return res.end();
      }
      file = path.join(root, 'index.html');
    }
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => {
    // Port 0: the OS picks a free one, so two tracks can shoot at the same time.
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ url: `http://127.0.0.1:${port}`, close: () => server.close() });
    });
  });
}

/** Output directory: LP_OUT, else <os tmp>/lp/<label>. Shots are not committed. */
export function outDir(label) {
  const dir = process.env.LP_OUT ?? path.join(process.env.TMPDIR ?? '/tmp', 'lp', label);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export const repoRoot = path.resolve(import.meta.dirname, '../../..');

/** Launch options. LP_CHROMIUM = path to a Chromium binary, for machines where the repo's
    Playwright version has no downloaded browser (else run `pnpm exec playwright install chromium`). */
export const launchOptions = process.env.LP_CHROMIUM
  ? { executablePath: process.env.LP_CHROMIUM }
  : {};
