import { DarkTheme, DefaultTheme } from 'expo-router';
import { useMemo } from 'react';
import { useTheme } from '../theme/theme.js';

/**
 * The app palette as a navigation theme. Without it every navigator falls back to the library's
 * light theme: a light grey card behind each screen, light bar glass on iOS 26 and system blue.
 */
export function useNavigationTheme(): typeof DefaultTheme {
  const { colors, scheme } = useTheme();
  return useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        primary: colors.accent,
        background: colors.background,
        card: colors.background,
        text: colors.label,
        border: colors.separator,
        notification: colors.danger,
      },
    };
  }, [colors, scheme]);
}
