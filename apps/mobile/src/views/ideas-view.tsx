import type { IdeaSlug, IdeaStatus } from '@kaihuman/formats';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useDeferredValue, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import type { IdeaStatusFilter, IdeasScreenController } from '../screens/ideas-screen.js';
import { useFocusRefresh, useSyncRevision } from '../sync/hooks.js';
import { useTheme } from '../theme/theme.js';
import { dayText } from '../ui/format.js';
import {
  Badge,
  type BadgeTone,
  Button,
  Chip,
  EmptyState,
  Fab,
  haptics,
  Icon,
  ListRow,
  Screen,
  Section,
  type SwipeAction,
  Text,
  TextField,
} from '../ui/index.js';

const STATUSES: readonly IdeaStatus[] = [
  'seed',
  'exploring',
  'committed',
  'shipped',
  'parked',
  'dropped',
];

const STATUS_TONE: Record<IdeaStatus, BadgeTone> = {
  seed: 'neutral',
  exploring: 'accent',
  committed: 'warning',
  shipped: 'success',
  parked: 'neutral',
  dropped: 'danger',
};

const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Controller calls can reject (offline, conflicts); surface that instead of dropping input. */
function useRunner() {
  const [, setRev] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const rerender = useCallback(() => setRev((n) => n + 1), []);
  const run = async (action: () => Promise<unknown>): Promise<boolean> => {
    try {
      setError(null);
      await action();
      haptics.success();
      rerender();
      return true;
    } catch (e) {
      setError(message(e));
      haptics.error();
      rerender();
      return false;
    }
  };
  return { error, setError, rerender, run };
}

function ErrorBanner({ error }: { error: string | null }) {
  const { colors, spacing, shape } = useTheme();
  if (!error) return null;
  return (
    <View
      accessibilityRole="alert"
      style={{
        flexDirection: 'row',
        gap: spacing.sm,
        alignItems: 'flex-start',
        padding: spacing.md,
        borderRadius: shape.md,
        backgroundColor: colors.dangerSoft,
      }}
    >
      <Icon name="warning" size={17} color={colors.danger} />
      <View style={{ flex: 1 }}>
        <Text variant="subheadline" tone="danger">
          {error}
        </Text>
      </View>
    </View>
  );
}

const ideaHref = (slug: IdeaSlug) => `/ideas/${slug}` as const;

/** Pushed detail screen of one idea: status, log composer and recent log. */
export function IdeaDetailView({
  controller,
  slug,
  onTitle,
}: {
  controller: IdeasScreenController;
  slug: IdeaSlug;
  /** Reports the idea title so the route can set the native header. */
  onTitle?: (title: string) => void;
}) {
  const theme = useTheme();
  const { spacing } = theme;
  const { cardInset, screenMargin } = theme.metrics;
  const pad = theme.platform === 'ios' ? cardInset : screenMargin;
  const { error, setError, rerender, run } = useRunner();
  // Optimistic edits (and rollbacks) show before the save settles.
  useEffect(() => controller.subscribe(rerender), [controller, rerender]);
  const [loaded, setLoaded] = useState(false);
  const rev = useSyncRevision();
  useFocusRefresh();
  const [text, setText] = useState('');

  const load = useCallback(async () => {
    try {
      setError(null);
      await controller.load();
    } catch (e) {
      setError(message(e));
    } finally {
      setLoaded(true);
      rerender();
    }
  }, [controller, setError, rerender]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `rev` re-reads after a sync
  useEffect(() => {
    void load();
  }, [load, rev]);

  const entry = controller.get(slug);
  const title = entry?.idea.title;
  useEffect(() => {
    if (title) onTitle?.(title);
  }, [title, onTitle]);

  if (!entry) {
    return (
      <Screen>
        {!loaded ? (
          <View style={{ alignItems: 'center', padding: spacing.xl }}>
            <ActivityIndicator color={theme.colors.secondaryLabel} />
          </View>
        ) : (
          <>
            <ErrorBanner error={error} />
            <EmptyState
              icon="ideas"
              title="Idea not found"
              message="It may have been deleted or renamed."
              action={{ label: 'Try again', onPress: () => void load() }}
            />
          </>
        )}
      </Screen>
    );
  }

  const { idea } = entry;
  const addLog = async () => {
    const note = text.trim();
    if (!note) return;
    if (await run(() => controller.log(slug, note))) setText('');
  };
  return (
    <Screen keyboard>
      <View style={{ gap: spacing.sm, paddingHorizontal: spacing.xs }}>
        <Text variant="title1" accessibilityRole="header">
          {idea.title}
        </Text>
        {idea.summary ? <Text>{idea.summary}</Text> : null}
        <Text variant="footnote" tone="secondary">
          {`${label(entry.activity.level)} activity${idea.product ? `, ${idea.product}` : ''}`}
        </Text>
      </View>
      <ErrorBanner error={error} />
      <Section header="Status">
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: spacing.sm,
            paddingHorizontal: pad,
            paddingVertical: spacing.md,
          }}
        >
          {STATUSES.map((s) => (
            <Chip
              key={s}
              label={label(s)}
              testID={`status-${s}`}
              selected={idea.status === s}
              onPress={() => {
                if (idea.status !== s) void run(() => controller.setStatus(slug, s));
              }}
            />
          ))}
        </View>
      </Section>
      <Section header="Add to log">
        <View style={{ padding: pad, gap: spacing.md }}>
          <TextField
            label="Log entry"
            value={text}
            onChangeText={setText}
            autoCapitalize="sentences"
            placeholder="What happened?"
            returnKeyType="send"
            onSubmitEditing={() => void addLog()}
          />
          <Button
            label="Add log"
            icon="add"
            variant="tinted"
            size="medium"
            disabled={!text.trim()}
            onPress={() => void addLog()}
          />
        </View>
      </Section>
      {idea.log.length > 0 ? (
        <Section header="Log">
          {idea.log.slice(0, 8).map((l) => (
            <ListRow
              key={`${l.at}-${l.text}`}
              title={l.text}
              subtitle={dayText(l.at, new Date())}
            />
          ))}
        </Section>
      ) : null}
    </Screen>
  );
}

export function IdeasView({ controller }: { controller: IdeasScreenController }) {
  const theme = useTheme();
  const router = useRouter();
  const ios = theme.platform === 'ios';
  const { colors, spacing } = theme;
  const pad = ios ? theme.metrics.cardInset : theme.metrics.screenMargin;
  const { error, setError, rerender, run } = useRunner();
  // Optimistic edits (and rollbacks) show before the save settles.
  useEffect(() => controller.subscribe(rerender), [controller, rerender]);
  const [loaded, setLoaded] = useState(false);
  const rev = useSyncRevision();
  useFocusRefresh();
  const [composing, setComposing] = useState(false);
  const [title, setTitle] = useState('');
  // The input owns its text; the list filters on the deferred copy so keys never wait on it.
  const [query, setQuery] = useState(controller.filters.query);
  const deferredQuery = useDeferredValue(query);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a settled query re-filters
  useEffect(() => {
    if (controller.filters.query === deferredQuery) return;
    controller.setFilters({ query: deferredQuery });
    rerender();
  }, [deferredQuery]);

  const load = useCallback(async () => {
    try {
      setError(null);
      await controller.load();
    } catch (e) {
      setError(message(e));
    } finally {
      setLoaded(true);
      rerender();
    }
  }, [controller, setError, rerender]);

  // Reload on focus so changes made on a pushed detail screen show when returning.
  useFocusEffect(
    // biome-ignore lint/correctness/useExhaustiveDependencies: `rev` re-reads after a sync
    useCallback(() => {
      void load();
    }, [load, rev]),
  );

  const filter = (patch: Parameters<IdeasScreenController['setFilters']>[0]) => {
    if (patch.query !== undefined) setQuery(patch.query);
    controller.setFilters(patch);
    rerender();
  };

  const create = async () => {
    const name = title.trim();
    if (!name) return;
    let created: IdeaSlug | null = null;
    const ok = await run(async () => {
      created = await controller.create({ title: name });
    });
    if (!ok || !created) return;
    setTitle('');
    setComposing(false);
    router.push(ideaHref(created) as never);
  };

  const errorBanner = <ErrorBanner error={error} />;

  const entries = controller.view();
  const chips = controller.chips();
  const filtered = controller.filters.query.trim() !== '' || controller.filters.status !== 'open';

  const actionsFor = (slug: IdeaSlug, current: IdeaStatus): SwipeAction[] => [
    { label: 'Log entry', icon: 'log', onPress: () => router.push(ideaHref(slug) as never) },
    ...STATUSES.filter((s) => s !== current).map((s) => ({
      label: `Mark ${s}`,
      onPress: () => void run(() => controller.setStatus(slug, s)),
    })),
    {
      label: 'Delete',
      icon: 'trash',
      destructive: true,
      onPress: () => void run(() => controller.remove(slug)),
    },
  ];

  const composer = composing ? (
    <Section header="New idea">
      <View style={{ padding: pad, gap: spacing.md }}>
        <TextField
          label="New idea title"
          value={title}
          onChangeText={setTitle}
          autoCapitalize="sentences"
          placeholder="A sentence is enough"
          returnKeyType="done"
          onSubmitEditing={() => void create()}
        />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label="Create idea"
            size="medium"
            disabled={!title.trim()}
            onPress={() => void create()}
          />
          <Button
            label="Cancel"
            variant="plain"
            size="medium"
            onPress={() => {
              setComposing(false);
              setTitle('');
            }}
          />
        </View>
      </View>
    </Section>
  ) : ios ? (
    <Section>
      <ListRow title="New idea" icon="add" onPress={() => setComposing(true)} />
    </Section>
  ) : null;

  return (
    <View style={{ flex: 1 }}>
      <Screen title="Ideas" summary="Seeds, status and activity." keyboard>
        <TextField
          label="Search ideas"
          variant="search"
          value={query}
          onChangeText={setQuery}
          placeholder="Search title, summary or log"
          returnKeyType="search"
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, marginHorizontal: -theme.metrics.screenMargin }}
          contentContainerStyle={{
            gap: spacing.sm,
            paddingHorizontal: theme.metrics.screenMargin,
            paddingVertical: spacing.xs,
          }}
        >
          {chips.map((c) => (
            <Chip
              key={c.status}
              label={`${label(c.status)} ${c.count}`}
              selected={controller.filters.status === c.status}
              onPress={() => {
                haptics.selection();
                filter({ status: c.status as IdeaStatusFilter });
              }}
            />
          ))}
        </ScrollView>
        {errorBanner}
        {composer}
        {!loaded ? (
          <View style={{ alignItems: 'center', padding: spacing.xl, gap: spacing.sm }}>
            <ActivityIndicator color={colors.secondaryLabel} />
            <Text variant="footnote" tone="secondary">
              Loading ideas
            </Text>
          </View>
        ) : entries.length === 0 ? (
          error ? (
            <EmptyState
              icon="warning"
              title="Couldn't load ideas"
              message="Check your connection and try again."
              action={{ label: 'Try again', onPress: () => void load() }}
            />
          ) : filtered ? (
            <EmptyState
              icon="search"
              title="No matching ideas"
              message="Try another status or search."
              action={{
                label: 'Show open ideas',
                onPress: () => filter({ status: 'open', query: '' }),
              }}
            />
          ) : (
            <EmptyState
              icon="ideas"
              title="No ideas yet"
              message="Capture a spark before it gets away."
              action={{ label: 'New idea', onPress: () => setComposing(true) }}
            />
          )
        ) : (
          <Section animated>
            {entries.map((e) => (
              <ListRow
                key={e.slug}
                title={e.idea.title}
                meta={
                  <>
                    <Badge label={label(e.idea.status)} tone={STATUS_TONE[e.idea.status]} />
                    <Text variant="footnote" tone="secondary" numberOfLines={1}>
                      {`${label(e.activity.level)} activity${e.idea.product ? `, ${e.idea.product}` : ''}`}
                    </Text>
                  </>
                }
                icon="ideas"
                accessory="chevron"
                onPress={() => router.push(ideaHref(e.slug) as never)}
                swipeActions={actionsFor(e.slug, e.idea.status)}
              />
            ))}
          </Section>
        )}
      </Screen>
      <Fab
        icon="add"
        label="New idea"
        accessibilityLabel="New idea"
        onPress={() => setComposing(true)}
      />
    </View>
  );
}
