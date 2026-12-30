import { Stack } from 'expo-router';
import { useTabRootOptions } from '../../../src/navigation/stack-options.js';

// Settings opened from the home menu still gets More under it, so its header has a back button.
export const unstable_settings = { initialRouteName: 'index' };

export default function MoreLayout() {
  const options = useTabRootOptions();
  return (
    <Stack screenOptions={options}>
      <Stack.Screen name="index" options={{ title: 'More' }} />
      <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="palette" options={{ title: 'Command palette' }} />
      <Stack.Screen name="usage" options={{ title: 'Usage report' }} />
    </Stack>
  );
}
