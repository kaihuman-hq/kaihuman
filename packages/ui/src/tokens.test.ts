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
