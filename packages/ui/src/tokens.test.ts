// @vitest-environment node
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// CommonJS preset without types.
const preset = createRequire(import.meta.url)('../../config/tailwind-preset.js') as {
  theme: { extend: { fontSize: Record<string, unknown> } };
};
const dir = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(resolve(dir, 'brand-tokens.css'), 'utf8');
const derived = css.slice(css.indexOf('/* derived: not in brand repo */'));

describe('derived tokens', () => {
  it('has a derived block', () => {
    expect(css).toContain('/* derived: not in brand repo */');
  });

  it('defines the card shadow and the data ramp', () => {
    expect(derived).toContain('--k-shadow-card: var(--k-lift-1)');
    for (let i = 0; i <= 4; i++) expect(derived).toContain(`--k-data-${i}:`);
  });

  it('removes the card shadow in both dark selectors', () => {
    const dark = derived.match(/:root\[data-theme="[a-z]+"\][^{]*\{[^}]*\}/g);
    expect(dark?.length).toBeGreaterThan(0);
    for (const block of dark ?? []) expect(block).toContain('--k-shadow-card: none');
    const media = derived.match(/prefers-color-scheme: dark\)\s*\{[\s\S]*?\}\s*\}/g);
    expect(media?.length).toBeGreaterThan(0);
    for (const block of media ?? []) expect(block).toContain('--k-shadow-card: none');
  });
});

describe('type scale', () => {
  const fs = preset.theme.extend.fontSize;

  it('has the ten role keys', () => {
    expect(Object.keys(fs).sort()).toEqual(
      [
        'k-body',
        'k-chip',
        'k-display',
        'k-headline',
        'k-kbd',
        'k-meta',
        'k-row',
        'k-time',
        'k-title',
        'k-ui',
      ].sort(),
    );
  });

  it('matches the spec for meta and display', () => {
    expect(fs['k-meta']).toEqual(['13px', { lineHeight: '18px', fontWeight: '400' }]);
    expect(fs['k-display']).toEqual([
      '34px',
      { lineHeight: '40px', letterSpacing: '-0.6px', fontWeight: '600' },
    ]);
  });
});

describe('scrollbars', () => {
  it('has one rule set, 8px, in packages/ui styles', () => {
    const ui = readFileSync(resolve(dir, 'styles.css'), 'utf8');
    expect(ui).toContain('width: 8px');
    expect(ui).toContain('scrollbar-color: var(--k-line2) transparent');
    const con = readFileSync(resolve(dir, '../../../apps/console/src/index.css'), 'utf8');
    expect(con).not.toContain('::-webkit-scrollbar');
  });
});

// WCAG 2.x relative luminance and contrast ratio for #rrggbb.
const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
const hexTokens = (body: string): Record<string, string> =>
  Object.fromEntries(
    [...body.matchAll(/--k-([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1], m[2]]),
  );

describe('contrast (WCAG AA)', () => {
  const brand = css.slice(0, css.indexOf('/* derived: not in brand repo */'));
  const light = hexTokens(brand.match(/^:root \{([\s\S]*?)\}/m)?.[1] ?? '');
  const darkAttr = hexTokens(brand.match(/"amethyst"\] \{([\s\S]*?)\}/)?.[1] ?? '');
  const darkMedia = hexTokens(brand.match(/:root:not\(\[data-theme\]\) \{([\s\S]*?)\}/)?.[1] ?? '');
  const themes = { light, dark: { ...light, ...darkAttr } };

  // Surfaces text and icons sit on, including the raised and selected fills (dock, chip, tab-on).
  const surfaces = ['bg', 'pane', 'card', 'dock', 'paper2', 'chip', 'tab-on'];
  // Text roles: 4.5:1 (body text) on every surface.
  const text = ['fg', 'fg2', 'mut', 'acc', 'acc-text', 'ok', 'bad', 'warn', 'merged'];

  it('the system dark theme matches the explicit one', () => {
    expect(Object.keys(darkAttr).length).toBeGreaterThan(20);
    expect(darkMedia).toEqual(darkAttr);
  });

  for (const [name, t] of Object.entries(themes)) {
    describe(name, () => {
      it.each(text)('--k-%s reaches 4.5:1 on every surface', (fg) => {
        for (const bg of surfaces) {
          expect(
            contrast(t[fg] as string, t[bg] as string),
            `${name} --k-${fg} on --k-${bg}`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      });

      it.each([
        ['on-acc', 'acc'],
        ['ink', 'lime'],
        ['warn', 'warn-bg'],
        ['acc-text', 'acc-sub'],
        ['acc', 'acc-sub'],
      ])('--k-%s on --k-%s reaches 4.5:1', (fg, bg) => {
        expect(contrast(t[fg] as string, t[bg] as string)).toBeGreaterThanOrEqual(4.5);
      });

      it('the ring indicator reaches 3:1 on page and card surfaces', () => {
        for (const bg of ['bg', 'pane', 'card']) {
          expect(contrast(t['ring-mid'] as string, t[bg] as string)).toBeGreaterThanOrEqual(3);
        }
      });
    });
  }

  it('keeps --los-accent-rgb in step with --k-acc', () => {
    const los = readFileSync(resolve(dir, 'LifeOS/styles.css'), 'utf8');
    const rgb = [...los.matchAll(/--los-accent-rgb:\s*([\d, ]+);/g)].map((m) => m[1]);
    const toRgb = (hex: string) =>
      [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(', ');
    expect(rgb[0]).toBe(toRgb(light.acc as string));
    expect(rgb.slice(1)).toEqual([toRgb(darkAttr.acc as string), toRgb(darkAttr.acc as string)]);
  });
});

describe('cascivo bridge', () => {
  const bridge = readFileSync(resolve(dir, 'cascivo.css'), 'utf8');
  it('maps brand colours at :root too, so portals into <body> get them', () => {
    expect(bridge).toMatch(/:root,\s*\.life-os-root \{/);
  });
  it('maps the secondary surface onto a brand chip', () => {
    expect(bridge).toContain('--cascivo-color-secondary: var(--k-chip)');
  });
});
