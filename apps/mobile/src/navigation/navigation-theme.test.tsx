import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeTheme } from '../theme/theme.js';
import { useNavigationTheme } from './navigation-theme.js';

const scheme = vi.hoisted(() => ({ current: 'dark' as 'light' | 'dark' }));

vi.mock('react-native', async () => ({
  ...(await vi.importActual<object>('react-native-web')),
  useColorScheme: () => scheme.current,
}));
vi.mock('expo-router', () => ({
  DarkTheme: { dark: true, colors: {}, fonts: {} },
  DefaultTheme: { dark: false, colors: {}, fonts: {} },
}));

describe('navigation theme', () => {
  // The library default is always light: a light card behind every screen in dark mode.
  it.each(['light', 'dark'] as const)('follows the %s app palette', (current) => {
    scheme.current = current;
    const { result } = renderHook(() => useNavigationTheme());
    const { colors } = makeTheme(current, 'ios');
    expect(result.current.dark).toBe(current === 'dark');
    expect(result.current.colors.background).toBe(colors.background);
    expect(result.current.colors.primary).toBe(colors.accent);
    expect(result.current.colors.text).toBe(colors.label);
  });
});
