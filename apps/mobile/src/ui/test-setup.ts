import { createContext, createElement } from 'react';
import { vi } from 'vitest';

/** Row translation the swipeable stand-in reports; tests set it before triggering a swipe. */
export const swipeTranslation = { value: 0 };

// Native modules cannot load in jsdom; these stand-ins keep the markup observable.
vi.mock('expo-symbols', () => ({
  SymbolView: ({ name, accessibilityLabel, accessible, tintColor }: Record<string, any>) =>
    createElement('span', {
      'data-testid': `icon-${name.web}`,
      'data-tint': tintColor,
      'aria-label': accessible ? accessibilityLabel : undefined,
      'aria-hidden': accessible ? undefined : true,
    }),
}));

// The sync runtime talks to GitHub and native modules; Screen's status banner only needs its types.
vi.mock('../sync/runtime.js', () => ({
  refreshAll: vi.fn(async () => {}),
  requestFocusRefresh: vi.fn(),
  resolveConflict: vi.fn(),
}));

// Real expo-router needs the native navigation stack; views only use the focus hook here.
// Tests that need routing mock the module themselves.
vi.mock('expo-router', () => ({ useFocusEffect: () => {} }));

// The native date picker is Flow source with no web build; render a marker the tests can find.
vi.mock('@react-native-community/datetimepicker', () => ({
  default: ({ mode, testID }: Record<string, any>) =>
    createElement('div', { 'data-testid': testID, 'data-mode': mode }),
}));

vi.mock('expo-haptics', () => ({
  selectionAsync: vi.fn(async () => {}),
  impactAsync: vi.fn(async () => {}),
  notificationAsync: vi.fn(async () => {}),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

vi.mock('expo-clipboard', () => ({ setStringAsync: vi.fn(async () => true) }));

vi.mock('react-native-safe-area-context', () => ({
  SafeAreaInsetsContext: createContext(null),
}));

vi.mock('expo-router/react-navigation', () => ({
  HeaderShownContext: createContext(false),
  HeaderHeightContext: createContext(undefined),
}));

// Reanimated needs the native worklet runtime. Animations resolve instantly to their target value
// (finish callbacks fire at once) and the layout-animation props are dropped from the markup.
vi.mock('react-native-reanimated', async () => {
  const { View } = await vi.importActual<Record<string, any>>('react-native-web');
  const builder = () => {
    const b: Record<string, any> = {};
    for (const k of ['duration', 'delay', 'springify', 'damping', 'reduceMotion']) b[k] = () => b;
    return b;
  };
  const AnimatedView = ({ entering, exiting, layout, ...rest }: Record<string, any>) =>
    createElement(View, rest);
  const sharedValue = (v: unknown) => {
    const sv = {
      value: v,
      get: () => sv.value,
      set: (n: unknown) => {
        sv.value = n;
      },
    };
    return sv;
  };
  const settle =
    (_unused?: unknown) => (to: unknown, _opts?: unknown, done?: (finished: boolean) => void) => {
      done?.(true);
      return to;
    };
  return {
    default: { View: AnimatedView },
    View: AnimatedView,
    FadeIn: builder(),
    FadeOut: builder(),
    FadeInDown: builder(),
    LinearTransition: builder(),
    LayoutAnimationConfig: ({ children }: Record<string, any>) => children,
    useReducedMotion: () => false,
    useSharedValue: (v: unknown) => sharedValue(v),
    useAnimatedStyle: () => ({}),
    useAnimatedReaction: () => {},
    withTiming: settle(),
    withSpring: settle(),
    withDelay: (_ms: number, v: unknown) => v,
    withSequence: (...v: unknown[]) => v[v.length - 1],
    withRepeat: (v: unknown) => v,
    cancelAnimation: () => {},
    Easing: { linear: 'linear' },
  };
});

vi.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn: (...a: unknown[]) => void, ...args: unknown[]) => fn(...args),
}));

// The native gesture stack needs a worklet runtime. This stand-in renders both action sets
// inline so tests can press the revealed buttons.
vi.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const methods = { close: vi.fn(), openLeft: vi.fn(), openRight: vi.fn(), reset: vi.fn() };
  return {
    default: ({
      children,
      renderLeftActions,
      renderRightActions,
      onSwipeableWillOpen,
      testID,
    }: Record<string, any>) => {
      // Clicking the stand-in button reports a release with `swipeTranslation` as the row's offset.
      const translation = { value: swipeTranslation.value, get: () => swipeTranslation.value };
      return createElement(
        'div',
        { 'data-testid': testID },
        renderLeftActions?.({ value: 0 }, translation, methods),
        children,
        renderRightActions?.({ value: 0 }, translation, methods),
        createElement('div', {
          'data-testid': testID ? `${testID}-willopen` : undefined,
          // gesture-handler 3 names the travel direction: opening the trailing buttons is 'left'.
          onClick: () => onSwipeableWillOpen?.('left', methods),
        }),
      );
    },
  };
});

/** Callbacks of the last `usePanGesture`; tests call them as the native recognizer would. */
export const lastPan: { config: Record<string, any> } = { config: {} };

vi.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: ({ children, style }: Record<string, any>) =>
    createElement('div', { style }, children),
  GestureDetector: ({ children }: Record<string, any>) => children,
  usePanGesture: (config: Record<string, any>) => {
    lastPan.config = config;
    return config;
  },
}));

// react-native-svg ships untranspiled native code that jsdom cannot load.
vi.mock('react-native-svg', () => {
  const el =
    (tag: string) =>
    ({ testID, fill, children }: Record<string, any>) =>
      createElement(tag, { 'data-testid': testID, fill }, children);
  const SvgXml = ({ xml, testID }: Record<string, any>) =>
    createElement('div', { 'data-testid': testID ?? 'svg-xml', 'data-xml': xml });
  const Svg = el('svg');
  return {
    Svg,
    Path: el('path'),
    G: el('g'),
    Line: el('line'),
    Rect: el('rect'),
    Circle: el('circle'),
    Text: el('text'),
    SvgXml,
  };
});

// The in-app browser is a native sheet; tests assert the URL it was asked to open.
vi.mock('expo-web-browser', () => ({ openBrowserAsync: vi.fn(async () => ({ type: 'opened' })) }));

// expo-crypto pulls in the Expo runtime, which needs a native host.
vi.mock('expo-crypto', async () => ({ randomUUID: (await import('node:crypto')).randomUUID }));
