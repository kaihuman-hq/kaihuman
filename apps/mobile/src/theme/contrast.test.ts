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

type Key = Exclude<keyof Palette, 'series'>;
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
  // Badges, icon tiles, the error banner.
  ['danger', ['dangerSoft']],
  ['success', ['successSoft']],
  ['warning', ['warningSoft']],
  ['purple', ['purpleSoft']],
  // An overdue tile keeps its normal text on the red tint.
  ['label', ['dangerSoft']],
  ['secondaryLabel', ['dangerSoft']],
  // Coloured figures in stat tiles.
  ['danger', ['fill']],
  ['success', ['fill']],
];
const ui: [Key, Key[]][] = [
  ['control', ['background', 'surface']],
  ['accent', ['accentSoft']],
  ['onStatus', ['success']],
  // A meter's filled part against its empty part; quiet data bars against the card.
  ['accent', ['track']],
  ['success', ['track']],
];

describe.each<ColorScheme>(['light', 'dark'])('%s palette meets WCAG AA', (scheme) => {
  const c = makeTheme(scheme, 'ios').colors;
  const cases = (pairs: [Key, Key[]][], min: number) =>
    pairs.flatMap(([fg, bgs]) => bgs.map((bg) => [fg, bg, min] as const));

  it.each([...cases(text, 4.5), ...cases(ui, 3)])('%s on %s ≥ %s:1', (fg, bg, min) => {
    expect(contrast(c[fg], c[bg])).toBeGreaterThanOrEqual(min);
  });

  it('draws every data series at 3:1 or more on a card', () => {
    for (const hex of c.series) expect(contrast(hex, c.surface), hex).toBeGreaterThanOrEqual(3);
    expect(new Set(c.series).size).toBe(c.series.length);
  });
});

describe('screens use theme colours', () => {
  const root = fileURLToPath(new URL('../..', import.meta.url));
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
      .filter((p) => raw.test(readFileSync(join(root, p), 'utf8')));
    expect(offenders).toEqual([]);
  });

  // `${colors.danger}26` has a different contrast on every ground; use the opaque `*Soft` tokens.
  it('mixes no alpha into a theme colour', () => {
    const offenders = sources
      .map((p) => relative(root, p))
      .filter((p) =>
        /\$\{c(olors)?[.[][^}]*\}[0-9a-f]{2}`/i.test(readFileSync(join(root, p), 'utf8')),
      );
    expect(offenders).toEqual([]);
  });

  it('uses the themed Switch, not the system-coloured one', () => {
    const offenders = sources
      .map((p) => relative(root, p))
      .filter((p) => p !== 'src/ui/switch.tsx')
      .filter((p) =>
        /import \{[^}]*\bSwitch\b[^}]*\} from 'react-native'/.test(
          readFileSync(join(root, p), 'utf8'),
        ),
      );
    expect(offenders).toEqual([]);
  });
});
