import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme/theme.js';
import { Button, ListRow, Screen, Section, Text } from '../ui/index.js';
import {
  formatDuration,
  formatMs,
  formatReport,
  percentile,
  type ReportContext,
  rankedViews,
  type UsageLog,
} from '../usage/usage-core.js';

/** Rows shown on screen; the shared report has every view. */
const TOP = 8;

export interface UsageViewProps {
  log: UsageLog;
  context: ReportContext;
  onShare: (report: string) => void;
  onCopy: (report: string) => Promise<void>;
  onReset: () => void;
}

export function UsageView({ log, context, onShare, onCopy, onReset }: UsageViewProps) {
  const { spacing } = useTheme();
  const [copied, setCopied] = useState(false);
  const report = useMemo(() => formatReport(log, context), [log, context]);
  const rows = rankedViews(log).slice(0, TOP);
  const startMedian = percentile(log.startup, 50);
  const shown = Object.values(log.views).reduce((a, v) => a + v.shownMs, 0);

  return (
    <Screen title="Usage report">
      <Section footer="Collected on this device only and never sent anywhere. View names are route patterns: no titles, file names or ids.">
        <ListRow title="App starts" value={String(log.starts)} icon="play" iconTone="success" />
        <ListRow
          title="Start to first screen"
          subtitle="Median"
          value={formatMs(startMedian)}
          icon="timer"
          iconTone="accent"
        />
        <ListRow title="Time in the app" value={formatDuration(shown)} icon="clock" />
      </Section>
      <Section header="Most opened">
        {rows.length ? (
          rows.map(({ key, stats }) => (
            <ListRow
              key={key}
              testID={`usage-row-${key}`}
              title={key}
              subtitle={`${stats.opens} opens${stats.shownMs ? ` · ${formatDuration(stats.shownMs)} on screen` : ''}`}
              value={formatMs(percentile(stats.frame, 50))}
            />
          ))
        ) : (
          <ListRow title="Nothing recorded yet" subtitle="Open a few screens and come back" />
        )}
      </Section>
      <View style={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
        <Button
          testID="usage-share"
          label="Share report"
          icon="share"
          fullWidth
          onPress={() => onShare(report)}
        />
        <Button
          testID="usage-copy"
          label={copied ? 'Copied' : 'Copy report'}
          icon="copy"
          variant="tinted"
          fullWidth
          onPress={() =>
            void onCopy(report).then(
              () => setCopied(true),
              () => undefined,
            )
          }
        />
        <Button
          testID="usage-reset"
          label="Reset"
          icon="trash"
          variant="plain"
          fullWidth
          onPress={onReset}
        />
        <Text variant="footnote" tone="secondary">
          The right-hand time is the median from a tap to the first drawn frame. Paste the report
          into a chat with Claude to get improvements for the slowest views.
        </Text>
      </View>
    </Screen>
  );
}
