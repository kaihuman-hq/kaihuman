import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import { lift, useTheme } from '../theme/theme.js';

/** Liquid Glass needs iOS 26; read once, the answer cannot change while the app runs. */
const liquid = isLiquidGlassAvailable();

/**
 * Floating chrome surface: system Liquid Glass where iOS has it, so content shows through the bar;
 * elsewhere (Android, web, older iOS) the paper dock fill with its hairline and lift.
 */
export function Glass({
  style,
  children,
  testID,
}: {
  style: ViewStyle;
  children?: ReactNode;
  testID?: string;
}) {
  const { colors, scheme } = useTheme();
  if (liquid) {
    return (
      <GlassView
        testID={testID}
        glassEffectStyle="regular"
        colorScheme={scheme}
        isInteractive
        style={[{ overflow: 'hidden' }, style]}
      >
        {children}
      </GlassView>
    );
  }
  return (
    <View
      testID={testID}
      style={[
        {
          backgroundColor: colors.dock,
          borderWidth: 1,
          borderColor: colors.edge,
          ...lift(scheme, 2),
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
