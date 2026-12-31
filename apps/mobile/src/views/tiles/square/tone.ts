import type { Theme } from '../../../theme/theme.js';
import type { GlanceTint, GlanceTone } from '../glance/types.js';

export function toneColor({ colors }: Theme, tone: GlanceTone): string {
  switch (tone) {
    // Data is blue here as in the detail views; lime stays with the ＋ (brand rule: "new" or "act").
    case 'accent':
      return colors.accent;
    case 'info':
      return colors.info;
    case 'success':
      return colors.success;
    case 'warning':
      return colors.warning;
    case 'danger':
      return colors.danger;
    case 'muted':
      return colors.control;
    case 'label':
      return colors.label;
    case 'cat1':
      return colors.series[0];
    case 'cat2':
      return colors.series[1];
    case 'cat3':
      return colors.series[2];
    case 'cat4':
      return colors.series[3];
    default: {
      const unhandled: never = tone;
      return unhandled;
    }
  }
}

export function tintColors({ colors }: Theme, tint: GlanceTint): { fg: string; bg: string } {
  switch (tint) {
    case 'olive':
    case 'blue':
      return { fg: colors.onAccentSoft, bg: colors.accentSoft };
    case 'orange':
    case 'yellow':
      return { fg: colors.warning, bg: colors.warningSoft };
    case 'red':
      return { fg: colors.danger, bg: colors.dangerSoft };
    case 'green':
      return { fg: colors.success, bg: colors.successSoft };
    case 'purple':
      return { fg: colors.purple, bg: colors.purpleSoft };
    default: {
      const unhandled: never = tint;
      return unhandled;
    }
  }
}
