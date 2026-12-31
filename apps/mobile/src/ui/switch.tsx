import { Switch as RNSwitch } from 'react-native';
import { useTheme } from '../theme/theme.js';

export interface SwitchProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
  testID?: string;
}

/**
 * The one switch: accent when on, `control` grey when off. Without explicit colours iOS draws it in
 * system green and Android in Material teal, next to a blue app.
 */
export function Switch(props: SwitchProps) {
  const { colors, scheme } = useTheme();
  const off = scheme === 'dark' ? colors.label : colors.surface;
  return (
    <RNSwitch
      {...props}
      trackColor={{ true: colors.accentFill, false: colors.control }}
      ios_backgroundColor={colors.control}
      thumbColor={props.value ? colors.onAccentFill : off}
    />
  );
}
