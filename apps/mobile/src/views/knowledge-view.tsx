import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import type { KnowledgeScreenController } from '../screens/knowledge-screen.js';
import { useFocusRefresh, useSyncRevision } from '../sync/hooks.js';
import { useTheme } from '../theme/theme.js';
import {
  Button,
  EmptyState,
  haptics,
  Icon,
  ListRow,
  Screen,
  Section,
  type SwipeAction,
  Text,
  TextField,
} from '../ui/index.js';

export function KnowledgeView({ controller }: { controller: KnowledgeScreenController }) {
  const theme = useTheme();
  const { colors, spacing } = theme;
  const ios = theme.platform === 'ios';
  const pad = ios ? theme.metrics.cardInset : theme.metrics.screenMargin;
  const quiet = ios ? { iconBackground: colors.fill, iconColor: colors.secondaryLabel } : {};
  const [, setRev] = useState(0);
  const [loaded, setLoaded] = useState(() => controller.loadCached());
  const rev = useSyncRevision();
  useFocusRefresh();
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    let changed = true;
    try {
      setError(null);
      changed = (await controller.load()) !== 'same';
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoaded(true);
      // An unchanged reload must not re-render the screen.
      if (changed) setRev((n) => n + 1);
    }
  }, [controller]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `rev` re-reads after a sync
  useEffect(() => {
    void load();
  }, [load, rev]);

  const add = async () => {
    if (!text.trim() || saving) return;
    setSaving(true);
    try {
      setError(null);
      await controller.addNote(text);
      setText('');
      haptics.success();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      haptics.error();
    }
    setSaving(false);
    setRev((n) => n + 1);
  };

  const settle = async (run: () => Promise<void>) => {
    try {
      setError(null);
      await run();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      haptics.error();
    }
    setRev((n) => n + 1);
  };

  const actionsFor = (path: string): SwipeAction[] => [
    {
      label: 'Archive',
      icon: 'check',
      side: 'leading',
      onPress: () => void settle(() => controller.archive(path)),
    },
    {
      label: 'Delete',
      icon: 'trash',
      destructive: true,
      onPress: () => void settle(() => controller.remove(path)),
    },
  ];

  const inbox = controller.inbox();
  const processed = controller.processed().length;

  return (
    <Screen keyboard>
      <Section header="New raw note" footer="Notes land in the inbox until /kb-ingest files them.">
        <View style={{ padding: pad, gap: spacing.md }}>
          <TextField
            label="New note"
            value={text}
            onChangeText={setText}
            multiline
            autoCapitalize="sentences"
            placeholder="A link, a quote, a half-formed thought"
            error={error ?? undefined}
          />
          <Button
            label="Add note"
            size="medium"
            icon="add"
            loading={saving}
            disabled={!text.trim()}
            onPress={() => void add()}
          />
        </View>
      </Section>
      {!loaded ? (
        <View style={{ alignItems: 'center', padding: spacing.xl, gap: spacing.sm }}>
          <ActivityIndicator color={colors.secondaryLabel} />
          <Text variant="footnote" tone="secondary">
            Loading inbox
          </Text>
        </View>
      ) : inbox.length === 0 ? (
        <EmptyState
          icon="empty"
          title="Inbox is empty"
          message={
            processed > 0
              ? `Everything captured is processed: ${processed} so far.`
              : 'Add a note above and it waits here for ingest.'
          }
        />
      ) : (
        <Section
          header="Waiting for ingest"
          count={inbox.length}
          footer={processed > 0 ? `${processed} processed so far.` : undefined}
        >
          {inbox.map((item) => (
            <ListRow
              key={item.path}
              title={item.title}
              subtitle={item.name}
              icon="note"
              swipeActions={actionsFor(item.path)}
              {...quiet}
            />
          ))}
        </Section>
      )}
      {error && loaded && inbox.length === 0 ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm, justifyContent: 'center' }}>
          <Icon name="warning" size={17} color={colors.danger} />
          <Button label="Try again" variant="plain" size="small" onPress={() => void load()} />
        </View>
      ) : null}
    </Screen>
  );
}
