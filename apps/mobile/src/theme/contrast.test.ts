import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { type ColorScheme, makeTheme, type Palette } from './theme.js';

/** WCAG 2.x relative luminance of a `#rrggbb` colour. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r = 0, g = 0, b = 0] = channels.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

type Key = keyof Palette;
const grounds: Key[] = ['background', 'surface', 'fill', 'dock', 'tabOn'];

// Text needs 4.5:1 (WCAG 1.4.3); glyphs and control edges 3:1 (1.4.11).
const text: [Key, Key[]][] = [
  ['label', grounds],
  ['secondaryLabel', grounds],
  ['tertiaryLabel', grounds],
  ['accent', ['background', 'surface', 'fill', 'dock']],
  ['danger', ['background', 'surface']],
  ['success', ['background', 'surface']],
  ['warning', ['background', 'surface']],
  ['onAccentSoft', ['accentSoft']],
  ['onAccentFill', ['accentFill']],
  ['onCta', ['cta']],
  ['onDanger', ['danger']],
];
const ui: [Key, Key[]][] = [
  ['control', ['background', 'surface']],
  ['accent', ['accentSoft']],
  ['onStatus', ['success']],
];

describe.each<ColorScheme>(['light', 'dark'])('%s palette meets WCAG AA', (scheme) => {
  const c = makeTheme(scheme, 'ios').colors;
  const cases = (pairs: [Key, Key[]][], min: number) =>
    pairs.flatMap(([fg, bgs]) => bgs.map((bg) => [fg, bg, min] as const));

  it.each([...cases(text, 4.5), ...cases(ui, 3)])('%s on %s ≥ %s:1', (fg, bg, min) => {
    expect(contrast(c[fg], c[bg])).toBeGreaterThanOrEqual(min);
  });
});

describe('screens use theme colours', () => {
  const root = fileURLToPath(new URL('../..', import.meta.url));
  // Chart series and the square-tile tones are data colours, picked per scheme in their own module.
  const allowed = new Set([
    'src/views/tiles/stocks-body.tsx',
    'src/views/tiles/consumption-body.tsx',
    'src/views/tiles/square/tone.ts',
  ]);
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return files(path);
      return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
    });
  const dirs = ['app', 'src/screens', 'src/navigation', 'src/ui', 'src/views', 'src/editor'];
  const sources = dirs.flatMap((d) => files(join(root, d)));
  const raw = /['"`](#[0-9a-fA-F]{3,8}|rgba?\(|white|black)['"`]/;

  it('has no raw colour literals outside the theme', () => {
    const offenders = sources
      .map((p) => relative(root, p))
      .filter((p) => !allowed.has(p) && raw.test(readFileSync(join(root, p), 'utf8')));
    expect(offenders).toEqual([]);
  });
});
