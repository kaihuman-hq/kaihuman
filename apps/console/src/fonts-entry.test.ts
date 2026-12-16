// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (name === 'node_modules') return [];
    if (statSync(p).isDirectory()) return cssFiles(p);
    return p.endsWith('.css') ? [p] : [];
  });
}

describe('Inter font loading', () => {
  it('main.tsx imports the fonts from a JS entry', () => {
    expect(readFileSync(resolve(here, 'main.tsx'), 'utf8')).toContain("'@kaihuman/ui/fonts.css'");
  });

  it('no other stylesheet references the font files (nested @import does not rebase urls)', () => {
    const offenders = [here, resolve(here, '../../../packages/ui/src')]
      .flatMap(cssFiles)
      .filter((f) => !f.endsWith('fonts.css'))
      .filter((f) => readFileSync(f, 'utf8').includes('/fonts/inter'));
    expect(offenders).toEqual([]);
  });
});
