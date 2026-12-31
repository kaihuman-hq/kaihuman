import type { TodoStatus } from '@kaihuman/formats';
import { View } from 'react-native';
import { useTheme } from '../theme/theme.js';
import { Icon } from '../ui/index.js';

/** A todo's round mark, the same in every list: open is a ring, in progress a filled dot, done a filled check. */
export function CheckMark({ status }: { status: TodoStatus }) {
  const { colors } = useTheme();
  const open = status === 'backlog' || status === 'in-progress';
  return (
    <View
      style={{
        width: 24,
        height: 24,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: open ? (status === 'in-progress' ? 2 : 1.5) : 0,
        borderColor: status === 'in-progress' ? colors.accent : colors.control,
        backgroundColor:
          status === 'done' ? colors.success : status === 'rejected' ? colors.fill : 'transparent',
      }}
    >
      {status === 'in-progress' ? (
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} />
      ) : status === 'done' ? (
        <Icon name="check" size={14} color={colors.onStatus} weight="semibold" />
      ) : status === 'rejected' ? (
        <Icon name="close" size={12} color={colors.secondaryLabel} weight="semibold" />
      ) : null}
    </View>
  );
}
