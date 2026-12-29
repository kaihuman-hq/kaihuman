import { View } from 'react-native';
import { Text } from '../../ui/index.js';

/** Small uppercase heading over a list, with an optional right-hand column title. */
export function ListHeader({ left, right }: { left: string; right?: string }) {
  return (
    <View
      accessibilityRole="header"
      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}
    >
      <Text variant="caption2" tone="secondary" weight="600" style={{ textTransform: 'uppercase' }}>
        {left}
      </Text>
      {right ? (
        <Text
          variant="caption2"
          tone="tertiary"
          weight="600"
          style={{ textTransform: 'uppercase' }}
        >
          {right}
        </Text>
      ) : null}
    </View>
  );
}
