import type { NativeStackNavigationOptions } from 'expo-router/native-stack';
import { Platform } from 'react-native';
import { useTheme } from '../theme/theme.js';

/**
 * Header chrome shared by every stack: themed colours, no shadow, left-aligned on Android. Search lives in the tab bar, not the header.
 */
export function useStackScreenOptions(): NativeStackNavigationOptions {
  const { colors, fontFamily, platform } = useTheme();
  return {
    contentStyle: { backgroundColor: colors.background },
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.accent,
    headerTitleStyle: { color: colors.label, fontFamily: fontFamily.system },
    headerShadowVisible: false,
    headerTitleAlign: platform === 'android' ? 'left' : undefined,
    headerBackButtonDisplayMode: 'minimal',
    // iOS already pushes with the native slide; Android's default fade felt abrupt next to it.
    // The native stack skips the animation itself when the OS asks for reduced motion.
    animation: platform === 'android' ? 'slide_from_right' : 'default',
    // NativeStackView hard-codes `freezeOnBlur: false` and ignores the option of that name; only
    // `unstable_nativeProps` is spread after it. Covered screens stop re-rendering until focused.
    unstable_nativeProps: { freezeOnBlur: true },
  };
}

/**
 * Options for a tab's root screen. The web preview hides the header because `Screen` draws
 * the large title inline there.
 */
export function useTabRootOptions(): NativeStackNavigationOptions {
  const base = useStackScreenOptions();
  const { colors, platform } = useTheme();
  if (Platform.OS === 'web') return { ...base, headerShown: false };
  if (platform === 'ios') {
    return {
      ...base,
      headerLargeTitle: true,
      headerLargeStyle: { backgroundColor: colors.background },
      headerLargeTitleShadowVisible: false,
      headerTransparent: false,
    };
  }
  return { ...base, headerTitleStyle: { ...base.headerTitleStyle, fontSize: 22 } };
}
