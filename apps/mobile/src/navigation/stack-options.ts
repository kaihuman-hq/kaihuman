import type { NativeStackNavigationOptions } from 'expo-router/native-stack';
import { useTheme } from '../theme/theme.js';

/**
 * Header chrome shared by every stack: themed colours, no shadow, left-aligned on Android. Search lives in the tab bar, not the header.
 */
export function useStackScreenOptions(): NativeStackNavigationOptions {
  const { colors, fontFamily, platform, scheme } = useTheme();
  return {
    contentStyle: { backgroundColor: colors.background },
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.accent,
    // iOS 26 draws the glass behind the bar buttons in this style. The navigation theme carries the
    // scheme too; set here so a stack outside the provider never gets light glass in dark mode.
    headerUserInterfaceStyle: scheme,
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
 * Options for a tab's root screen. No native header on any platform: `Screen` draws the brand
 * header (meta line, large title, rule, summary) under the round menu button.
 */
export function useTabRootOptions(): NativeStackNavigationOptions {
  return { ...useStackScreenOptions(), headerShown: false };
}
