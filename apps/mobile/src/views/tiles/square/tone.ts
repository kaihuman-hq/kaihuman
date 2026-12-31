import type { Theme } from '../../../theme/theme.js';
import type { GlanceTone } from '../glance/types.js';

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
