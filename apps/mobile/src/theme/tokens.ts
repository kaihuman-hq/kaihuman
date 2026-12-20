// kaihuman tokens for React Native (mobile v6, graphite + lime). Colour values mirror packages/ui/src/brand-tokens.css;
// change both together. src/theme/contrast.test.ts holds every text and control pair to WCAG AA.
// Same shape as kaihuman-hq/email mobile/src/theme/tokens.ts (Palette keys), plus a few extras (tabOn, chip, merged).

export const brand = {
  lime: '#E6FF4A',
  ink: '#0C0D0C',
} as const;
export const light = {
  bg: '#f7f7f6',
  pane: '#f0f0ef',
  card: '#ffffff',
  fg: '#191919',
  fg2: '#3d3d3d',
  mut: '#666664',
  line: '#ececea',
  line2: '#dcdcda',
  acc: '#2563c7',
  accSub: '#e9f0fc',
  accText: '#2459b3',
  onAcc: '#ffffff',
  ok: '#107539',
  bad: '#c62a2a',
  warn: '#8d4400',
  warnBg: '#ffe8b6',
  ringHi: '#3d3d3d',
  ringMid: '#8a8a88',
  ringLo: '#d6d6d4',
  scrim: 'rgba(0,0,0,0.22)',
  edge: '#e6e6e4',
  dock: '#ffffff',
  paper2: '#efefed',
  mark: '#E6FF4A',
  markEdge: 'rgba(12,13,12,0.55)',
  tabOn: '#e8e8e6',
  chip: '#efefed',
  merged: '#7a3fc8',
} as const;
export const dark = {
  bg: '#191919',
  pane: '#1f1f1f',
  card: '#232323',
  fg: '#f4f4f4',
  fg2: '#cfcfcf',
  mut: '#a6a6a6',
  line: '#262626',
  line2: '#373737',
  acc: '#72a7f7',
  accSub: '#1d2a40',
  accText: '#9cc0ff',
  onAcc: '#0a111f',
  ok: '#63ca84',
  bad: '#ff8580',
  warn: '#f2b966',
  warnBg: '#523709',
  ringHi: '#b0b0b0',
  ringMid: '#7a7a7a',
  ringLo: '#3a3a3a',
  scrim: 'rgba(0,0,0,0.55)',
  edge: '#3a3a3a',
  dock: '#2c2c2c',
  paper2: '#2a2a2a',
  mark: '#E6FF4A',
  markEdge: 'transparent',
  tabOn: '#323232',
  chip: '#3a3a3a',
  merged: '#c4a0ff',
} as const;
export type Palette = { [K in keyof typeof light]: string };

/** Inter via @expo-google-fonts/inter. */
export const font = {
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemi: 'Inter_600SemiBold',
} as const;

/** Type scale in pt (size / line height / weight / letter spacing). */
export const type = {
  display: {
    size: 34,
    line: 40,
    weight: 600,
    tracking: -0.6,
  },
  title: {
    size: 24,
    line: 30,
    weight: 600,
    tracking: -0.3,
  },
  numeral: {
    size: 28,
    line: 34,
    weight: 600,
    tracking: -0.4,
  },
  headline: {
    size: 17,
    line: 23,
    weight: 600,
  },
  lede: {
    size: 17,
    line: 24,
    weight: 400,
  },
  sender: {
    size: 16.5,
    line: 22,
    weight: 500,
    tracking: -0.1,
    unreadWeight: 600,
  },
  body: {
    size: 16,
    line: 25,
    weight: 400,
  },
  row1: {
    size: 15,
    line: 20,
    weight: 400,
  },
  ui: {
    size: 15,
    line: 20,
    weight: 500,
  },
  subject: {
    size: 14.5,
    line: 20,
    weight: 400,
    unreadWeight: 500,
  },
  row2: {
    size: 14,
    line: 19,
    weight: 400,
  },
  eyebrow: {
    size: 14,
    line: 18,
    weight: 400,
  },
  snippet: {
    size: 13.5,
    line: 19,
    weight: 400,
  },
  meta: {
    size: 13,
    line: 18,
    weight: 400,
  },
  time: {
    size: 12.5,
    line: 16,
    weight: 400,
    numeric: 'tabular-nums',
  },
  small: {
    size: 12,
    line: 16,
    weight: 400,
  },
  chip: {
    size: 11,
    line: 15,
    weight: 500,
  },
} as const;
export const space = {
  xs: 4,
  s: 8,
  m: 12,
  l: 16,
  xl: 24,
  xxl: 32,
  gutter: 22,
} as const;
export const gutter = 22;
export const radius = {
  chip: 6,
  row: 0,
  stack: 16,
  sheetItem: 18,
  tab: 18,
  sheet: 20,
  card: 22,
  drawer: 28,
  pill: 999,
} as const;
export const size = {
  hit: 44,
  tile: 40,
  round: 42,
  glass: 48,
  button: 48,
  tab: 50,
  tabWidth: 76,
  dock: 58,
  row: 84,
  unreadDot: 8,
  icon: 20,
  iconStroke: 1.6,
} as const;
export const motion = {
  spring: {
    damping: 24,
    stiffness: 240,
    mass: 1,
  },
  softSpring: {
    damping: 28,
    stiffness: 160,
    mass: 1,
  },
  listLayout: {
    damping: 26,
    stiffness: 260,
  },
  enter: {
    damping: 26,
    stiffness: 180,
    rise: 10,
    staggerMs: 45,
    maxStagger: 6,
    fadeMs: 220,
  },
  rowExitMs: 180,
  sheetCloseMs: 180,
  drawerOpenMs: 260,
  drawerCloseMs: 200,
  reduceMotion: 'fades only',
} as const;
export const swipe = {
  lockPx: 10,
  commit: 0.35,
  deleteAt: 0.7,
  flickMinPx: 30,
  flickSpeed: 0.5,
  parkX: -96,
} as const;

/** Paper depth (RN boxShadow string): 1 = card, 2 = floating dock / glass. */
export function lift(scheme: 'light' | 'dark', level: 1 | 2 = 1): { boxShadow: string } {
  const s = {
    light: {
      lift1: '0 1px 2px rgba(0,0,0,0.05), 0 6px 18px rgba(0,0,0,0.07)',
      lift2: '0 2px 6px rgba(0,0,0,0.06), 0 12px 32px rgba(0,0,0,0.12)',
    },
    dark: {
      lift1: '0 1px 2px rgba(0,0,0,0.4), 0 6px 18px rgba(0,0,0,0.35)',
      lift2: '0 2px 6px rgba(0,0,0,0.4), 0 12px 32px rgba(0,0,0,0.55)',
    },
  };
  return { boxShadow: level === 1 ? s[scheme].lift1 : s[scheme].lift2 };
}
