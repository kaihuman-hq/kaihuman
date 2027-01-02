import { View } from 'react-native';
import { Text } from '../../ui/index.js';

/** Heading over a list inside a tile, with an optional right-hand column title. */
export function ListHeader({ left, right }: { left: string; right?: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: 8,
      }}
    >
      <Text variant="subheadline" weight="600" accessibilityRole="header">
        {left}
      </Text>
      {right ? (
        <Text variant="footnote" tone="tertiary">
          {right}
        </Text>
      ) : null}
    </View>
  );
}
