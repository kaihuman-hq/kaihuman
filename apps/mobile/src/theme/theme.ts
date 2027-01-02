import { Platform, type TextStyle, useColorScheme } from 'react-native';
import * as tokens from './tokens.js';

/**
 * kaihuman native design tokens. Brand colours come from the logo (Volt on Ink, see
 * apps/console/public/logo.svg); everything else follows iOS HIG or Material 3 so the
 * app feels native. See doc/mobile-design.md.
 */

export type ColorScheme = 'light' | 'dark';
export type DesignPlatform = 'ios' | 'android';

export const brand = {
  /** Lime: unread marks and the one call to action per region (＋, send). */
  lime: tokens.brand.lime,
  /** Text and glyphs on lime. */
  ink: tokens.brand.ink,
} as const;

export interface Palette {
  /** Screen background. */
  background: string;
  /** Cards, list sections, sheets. */
  surface: string;
  /** Raised surfaces on top of `surface` (pressed rows, menus, track fills). */
  surfaceElevated: string;
  /** Control fills: text fields, segmented control track, neutral chips. */
  fill: string;
  /** Hairline for controls and outlines. Rows themselves carry no rules. */
  separator: string;
  /** Boundary of an input or control that must be found by its edge (WCAG 1.4.11: 3:1 on background and surface). */
  control: string;
  label: string;
  secondaryLabel: string;
  tertiaryLabel: string;
  /** Blue: selection, links, the selected tab. Never lime. */
  accent: string;
  /** Solid blue fill (selected checks, switch tracks, avatar discs). */
  accentFill: string;
  onAccentFill: string;
  /** Background of tinted buttons, selected chips, badges. */
  accentSoft: string;
  onAccentSoft: string;
  /** The one call to action per region: lime, with ink text. */
  cta: string;
  onCta: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  /** Android ripple / iOS pressed overlay. */
  pressed: string;
  /** Glyphs on a status-coloured icon tile. */
  onStatus: string;
  /** Text and icons on a `danger` fill. */
  onDanger: string;
  /** Shadow colour for raised items. */
  shadow: string;
  /** Unread dot: lime with a hairline edge that only light mode needs. */
  mark: string;
  markEdge: string;
  /** Floating dock / glass fill, and its hairline. */
  dock: string;
  edge: string;
  /** Active tab pill, and the grouped-background pane. */
  tabOn: string;
  pane: string;
  scrim: string;
  /** Empty part of a meter, an empty day cell. */
  track: string;
  /** Opaque tints behind a status glyph or label of the same hue, so the pair reads on any ground. */
  successSoft: string;
  warningSoft: string;
  dangerSoft: string;
  /** Fourth category hue next to the status colours (icon tiles only). */
  purple: string;
  purpleSoft: string;
  /**
   * Data series in fixed order (a year, a budget category). Neighbours stay apart for colour-blind
   * readers, and each is at least 3:1 on `surface`. Blue first, the hue single-series charts use.
   */
  series: readonly [string, string, string, string, string, string, string, string];
}

const fromBrand = (
  t: typeof tokens.light | typeof tokens.dark,
  extra: Pick<
    Palette,
    | 'onStatus'
    | 'onDanger'
    | 'pressed'
    | 'shadow'
    | 'successSoft'
    | 'dangerSoft'
    | 'purpleSoft'
    | 'series'
  >,
): Palette => ({
  background: t.bg,
  surface: t.card,
  surfaceElevated: t.paper2,
  // `chip` is a step lighter than `paper2` in dark mode, so fields and chips read on a card.
  fill: t.chip,
  separator: t.line2,
  control: t.ringMid,
  label: t.fg,
  secondaryLabel: t.fg2,
  tertiaryLabel: t.mut,
  accent: t.acc,
  accentFill: t.acc,
  onAccentFill: t.onAcc,
  accentSoft: t.accSub,
  onAccentSoft: t.accText,
  cta: brand.lime,
  onCta: brand.ink,
  success: t.ok,
  warning: t.warn,
  danger: t.bad,
  info: t.acc,
  mark: t.mark,
  markEdge: t.markEdge,
  dock: t.dock,
  edge: t.edge,
  tabOn: t.tabOn,
  pane: t.pane,
  scrim: t.scrim,
  track: t.ringLo,
  warningSoft: t.warnBg,
  purple: t.merged,
  ...extra,
});

const light = fromBrand(tokens.light, {
  onStatus: '#FFFFFF',
  onDanger: '#FFFFFF',
  pressed: 'rgba(12,13,12,0.06)',
  shadow: '#000000',
  successSoft: '#e4f2ea',
  dangerSoft: '#fbeaea',
  purpleSoft: '#f1eafb',
  series: [
    tokens.light.acc,
    '#c26a00',
    '#c2408f',
    '#7d7a12',
    '#0b7f9e',
    tokens.light.bad,
    tokens.light.merged,
    '#128a4b',
  ],
});

const dark = fromBrand(tokens.dark, {
  onStatus: brand.ink,
  onDanger: brand.ink,
  pressed: 'rgba(255,255,255,0.08)',
  shadow: '#000000',
  successSoft: '#21382a',
  dangerSoft: '#472a29',
  purpleSoft: '#372c4a',
  series: [
    tokens.dark.acc,
    '#cf8226',
    '#d76fae',
    '#a19b36',
    '#2fa3be',
    '#ea6a65',
    '#a57bf0',
    '#45ad6a',
  ],
});

export type TextVariant =
  | 'largeTitle'
  | 'title1'
  | 'title2'
  | 'title3'
  | 'headline'
  | 'body'
  | 'callout'
  | 'subheadline'
  | 'footnote'
  | 'caption1'
  | 'caption2';

type TypeStyle = Required<Pick<TextStyle, 'fontSize' | 'lineHeight' | 'fontWeight'>> &
  Pick<TextStyle, 'letterSpacing'>;

// One scale for both platforms: the brand type scale (Inter 400 / 500 / 600, tight display tracking).
// Variant names stay iOS-style so call sites do not change.
const brandType: Record<TextVariant, TypeStyle> = {
  largeTitle: { fontSize: 34, lineHeight: 40, fontWeight: '600', letterSpacing: -0.6 },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '600', letterSpacing: -0.4 },
  title2: { fontSize: 24, lineHeight: 30, fontWeight: '600', letterSpacing: -0.3 },
  title3: { fontSize: 20, lineHeight: 26, fontWeight: '600', letterSpacing: -0.2 },
  headline: { fontSize: 17, lineHeight: 23, fontWeight: '600', letterSpacing: 0 },
  body: { fontSize: 16, lineHeight: 25, fontWeight: '400', letterSpacing: 0 },
  callout: { fontSize: 15, lineHeight: 20, fontWeight: '400', letterSpacing: 0 },
  subheadline: { fontSize: 14, lineHeight: 19, fontWeight: '400', letterSpacing: 0 },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400', letterSpacing: 0 },
  caption1: { fontSize: 12, lineHeight: 16, fontWeight: '400', letterSpacing: 0 },
  caption2: { fontSize: 11, lineHeight: 15, fontWeight: '500', letterSpacing: 0 },
};

/**
 * Brand font is Inter (400/500/600). expo-font and @expo-google-fonts/inter are not dependencies yet,
 * so native falls back to the system font (SF Pro / Roboto); the web preview picks Inter when installed.
 */
export const fontFamily = {
  system: Platform.select<string | undefined>({
    web: 'Inter, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, Inter, system-ui, sans-serif',
    default: undefined,
  }),
  /** Paths, code and YAML. Figures stay in the brand face with tabular digits. */
  mono: Platform.select({
    ios: 'Menlo',
    android: 'monospace',
    default: 'ui-monospace, SFMono-Regular, "JetBrains Mono", Menlo, Consolas, monospace',
  }),
};

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export interface Shape {
  /** Chips, small controls. */
  sm: number;
  /** Grouped list sections, text fields. */
  md: number;
  /** Cards, sheets. */
  lg: number;
  /** Filled/tinted buttons. */
  button: number;
  pill: number;
}

export interface Metrics {
  /** Minimum touch target: 44pt (HIG) / 48dp (Material). */
  hitTarget: number;
  /** Minimum list row height. */
  rowHeight: number;
  /** Large button height. */
  buttonHeight: number;
  /** Horizontal screen margin. */
  screenMargin: number;
  /** Left and right inset of a card; its title and its rows start on this line. */
  cardInset: number;
  /** Leading inset of row separators (icon + gap) on iOS. */
  separatorInset: number;
}

export interface Theme {
  platform: DesignPlatform;
  scheme: ColorScheme;
  colors: Palette;
  type: Record<TextVariant, TypeStyle>;
  fontFamily: typeof fontFamily;
  spacing: typeof spacing;
  shape: Shape;
  metrics: Metrics;
}

const shapes: Record<DesignPlatform, Shape> = {
  // Brand radii: chip 6, stack 16, card 22, pill buttons. Same on both platforms.
  ios: {
    sm: tokens.radius.chip,
    md: tokens.radius.stack,
    lg: tokens.radius.card,
    button: 999,
    pill: 999,
  },
  android: {
    sm: tokens.radius.chip,
    md: tokens.radius.stack,
    lg: tokens.radius.card,
    button: 999,
    pill: 999,
  },
};

const metrics: Record<DesignPlatform, Metrics> = {
  // `screenMargin` is the brand gutter (22); buttons are 48 high.
  ios: {
    hitTarget: 44,
    rowHeight: 52,
    buttonHeight: tokens.size.button,
    screenMargin: tokens.gutter,
    cardInset: 18,
    separatorInset: 0,
  },
  android: {
    hitTarget: 48,
    rowHeight: 56,
    buttonHeight: tokens.size.button,
    screenMargin: tokens.gutter,
    cardInset: 18,
    separatorInset: 0,
  },
};

const palettes: Record<DesignPlatform, Record<ColorScheme, Palette>> = {
  ios: { light, dark },
  android: { light, dark },
};

export function makeTheme(scheme: ColorScheme, platform: DesignPlatform): Theme {
  return {
    platform,
    scheme,
    colors: palettes[platform][scheme],
    type: brandType,
    fontFamily,
    spacing,
    shape: shapes[platform],
    metrics: metrics[platform],
  };
}

const themes: Record<DesignPlatform, Record<ColorScheme, Theme>> = {
  ios: { light: makeTheme('light', 'ios'), dark: makeTheme('dark', 'ios') },
  android: { light: makeTheme('light', 'android'), dark: makeTheme('dark', 'android') },
};

/**
 * Native platforms use their own conventions. The web build is a design preview, so it
 * shows iOS unless `?platform=android` is in the URL.
 */
export function designPlatform(): DesignPlatform {
  if (Platform.OS === 'ios' || Platform.OS === 'android') return Platform.OS;
  const search = (globalThis as { location?: { search?: string } }).location?.search ?? '';
  return /[?&]platform=android\b/.test(search) ? 'android' : 'ios';
}

/** Follows the system light/dark setting; dark when the system reports none. */
export function useTheme(): Theme {
  const scheme = useColorScheme() === 'light' ? 'light' : 'dark';
  return themes[designPlatform()][scheme];
}

/** Paper depth (RN boxShadow): 1 = card, 2 = floating dock and glass. Dark cards use tone, not shadow, at level 1. */
export function lift(scheme: ColorScheme, level: 1 | 2 = 1): { boxShadow: string } {
  return tokens.lift(scheme, level);
}
