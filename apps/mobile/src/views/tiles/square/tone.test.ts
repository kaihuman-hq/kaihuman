import { describe, expect, it } from 'vitest';
import { type ColorScheme, makeTheme } from '../../../theme/theme.js';
import { tintColors, toneColor } from './tone.js';

describe.each<ColorScheme>(['light', 'dark'])('tile colours, %s', (scheme) => {
  const theme = makeTheme(scheme, 'ios');

  // The detail views draw the same data in blue; lime is for the ＋ and new marks only.
  it('draws data in the accent, never in lime', () => {
    expect(toneColor(theme, 'accent')).toBe(theme.colors.accent);
    const tones = ['accent', 'info', 'cat1', 'cat2', 'cat3', 'cat4', 'muted'] as const;
    expect(tones.map((t) => toneColor(theme, t))).not.toContain(theme.colors.cta);
  });

  it('takes icon chips from the theme', () => {
    const c = theme.colors;
    expect(tintColors(theme, 'purple')).toEqual({ fg: c.purple, bg: c.purpleSoft });
    expect(tintColors(theme, 'red')).toEqual({ fg: c.danger, bg: c.dangerSoft });
    expect(tintColors(theme, 'olive')).toEqual(tintColors(theme, 'blue'));
  });
});
