// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(here, rel), 'utf8');

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'fonts' ? [] : cssFiles(path);
    return name.endsWith('.css') ? [path] : [];
  });
}

// A CSS @import chain does not rebase url(); the entry that imports the font CSS must be JS.
describe('Inter font CSS', () => {
  const fonts = existsSync(join(here, 'fonts.css')) ? read('fonts.css') : '';

  it('declares exactly 6 faces at weights 400, 500, 600', () => {
    expect(fonts.match(/@font-face/g)?.length).toBe(6);
    const weights = [...fonts.matchAll(/font-weight:\s*(\d+)/g)].map((m) => m[1]);
    expect(weights.every((w) => ['400', '500', '600'].includes(w ?? ''))).toBe(true);
  });

  it('points every url at a file that exists', () => {
    const urls = [...fonts.matchAll(/url\("\.\/fonts\/([^"]+)"\)/g)].map((m) => m[1] ?? '');
    expect(urls).toHaveLength(6);
    for (const file of urls) expect(existsSync(join(here, 'fonts', file))).toBe(true);
  });

  it.each([
    ['main.tsx', "import './fonts.css'"],
    ['newtab/main.tsx', "import '../fonts.css'"],
    ['sidepanel/main.tsx', "import '../fonts.css'"],
  ])('%s imports fonts.css', (file, statement) => {
    expect(read(file)).toContain(statement);
  });

  it('is the only stylesheet that references the font files', () => {
    const others = cssFiles(here).filter((p) => !p.endsWith('/fonts.css'));
    for (const p of others) expect(readFileSync(p, 'utf8')).not.toContain('/fonts/inter');
  });
});
