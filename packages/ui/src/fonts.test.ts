// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const dir = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(resolve(dir, 'fonts.css'), 'utf8');

describe('fonts.css', () => {
  it('declares exactly 6 @font-face rules', () => {
    expect(css.match(/@font-face/g)).toHaveLength(6);
  });

  it('uses only weights 400, 500 and 600', () => {
    const weights = [...css.matchAll(/font-weight:\s*(\d+)/g)].map((m) => m[1]);
    expect(weights).toHaveLength(6);
    for (const w of weights) expect(['400', '500', '600']).toContain(w);
  });

  it('points every url() at a file that exists', () => {
    const urls = [...css.matchAll(/url\("\.\/(fonts\/[^"]+)"\)/g)].map((m) => m[1] as string);
    expect(urls).toHaveLength(6);
    for (const u of urls) expect(existsSync(resolve(dir, u)), u).toBe(true);
  });
});
