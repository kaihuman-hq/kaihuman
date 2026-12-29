import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import { useMemo, useState } from 'react';
import { Platform, Share } from 'react-native';
import { usage } from '../../../src/usage/usage.js';
import { UsageView } from '../../../src/views/usage-view.js';

const appVersion =
  (Constants as unknown as { expoConfig?: { version?: string } | null }).expoConfig?.version ?? '';

export default function Usage() {
  // Read once on open (and after a reset): the screen is a snapshot, not a live meter.
  const [epoch, setEpoch] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: epoch re-reads the tracker after a reset.
  const log = useMemo(() => usage.snapshot(), [epoch]);
  const context = useMemo(
    () => ({
      now: Date.now(),
      platform: `${Platform.OS} ${Platform.Version ?? ''}`.trim(),
      appVersion,
    }),
    [],
  );
  return (
    <UsageView
      log={log}
      context={context}
      onShare={(message) => void Share.share({ message }).catch(() => undefined)}
      onCopy={(text) => Clipboard.setStringAsync(text).then(() => undefined)}
      onReset={() => {
        usage.reset();
        setEpoch((e) => e + 1);
      }}
    />
  );
}
