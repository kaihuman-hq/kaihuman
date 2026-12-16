import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  Pressable,
  Text as RNText,
  TextInput,
  View,
} from 'react-native';
import type { SearchDoc, SearchKind } from '../search/documents.js';
import type { SearchGroup, Segment } from '../search/search.js';
import { useTheme } from '../theme/theme.js';
import { EmptyState, Icon, type IconName, Screen, Section, Text } from '../ui/index.js';
import { keyboardDockPadding } from '../ui/keyboard.js';
import { useKeyboardTop } from '../ui/use-keyboard.js';

export interface SearchViewProps {
  query: string;
  onQueryChange: (query: string) => void;
  groups: SearchGroup[];
  recents: string[];
  onOpen: (doc: SearchDoc) => void;
  onPickRecent: (query: string) => void;
  onClearRecents: () => void;
  onRemoveRecent: (query: string) => void;
  /** The keyboard's Search key. */
  onSubmit: (query: string) => void;
}

const KIND_ICON: Record<SearchKind, IconName> = {
  todo: 'todo',
  idea: 'ideas',
  wiki: 'wiki',
  knowledge: 'knowledge',
  note: 'note',
  log: 'log',
  bookmark: 'bookmark',
  file: 'document',
};

/** Matched segments get the accent colour and weight; the rest inherit the line's own style. */
function Highlighted({ segments, accent }: { segments: Segment[]; accent: string }) {
  return (
    <>
      {segments.map((s, i) =>
        s.match ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: segments are positional and never reordered
          <RNText key={i} testID="match" style={{ color: accent, fontWeight: '600' }}>
            {s.text}
          </RNText>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: segments are positional and never reordered
          <RNText key={i}>{s.text}</RNText>
        ),
      )}
    </>
  );
}

function ResultRow({
  result,
  onOpen,
}: {
  result: SearchGroup['results'][number];
  onOpen: (doc: SearchDoc) => void;
}) {
  const { colors, spacing, metrics } = useTheme();
  const { doc } = result;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={doc.title}
      onPress={() => onOpen(doc)}
      style={{
        flexDirection: 'row',
        gap: spacing.md,
        alignItems: 'flex-start',
        minHeight: metrics.hitTarget,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
      }}
    >
      <View style={{ paddingTop: 2 }}>
        <Icon name={KIND_ICON[doc.kind]} size={18} color={colors.secondaryLabel} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2}>
          <Highlighted segments={result.title} accent={colors.accent} />
        </Text>
        {doc.subtitle ? (
          <Text variant="footnote" tone="secondary" numberOfLines={1}>
            {doc.subtitle}
          </Text>
        ) : null}
        {result.snippet ? (
          <Text variant="footnote" tone="secondary" numberOfLines={2}>
            <Highlighted segments={result.snippet} accent={colors.accent} />
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export const PILL_HEIGHT = 44;
/** Fully rounded: the radius is always half the height. */
export const PILL_RADIUS = PILL_HEIGHT / 2;

/**
 * Thumb-reach field pinned above the tab bar. With the keyboard up it rests right on the keyboard,
 * as in iOS Settings: `bottomInset` replaces the clearance for the ＋, which the keyboard hides.
 */
function SearchPill({
  query,
  onQueryChange,
  onSubmit,
  bottomInset,
}: {
  query: string;
  onQueryChange: (query: string) => void;
  onSubmit: (query: string) => void;
  bottomInset: number | null;
}) {
  const { colors, spacing, metrics, type, fontFamily } = useTheme();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingHorizontal: metrics.screenMargin,
        paddingTop: spacing.sm,
        paddingBottom: bottomInset ?? spacing.sm,
        backgroundColor: colors.background,
      }}
      testID="search-pill-dock"
    >
      <View
        testID="search-bar"
        style={{
          flex: 1,
          // A web text input has an intrinsic width; without this the pill outgrew its row and the
          // clear glyph drew over Cancel.
          minWidth: 0,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          height: PILL_HEIGHT,
          borderRadius: PILL_RADIUS,
          paddingHorizontal: spacing.md,
          backgroundColor: colors.fill,
        }}
      >
        <Icon name="search" size={18} color={colors.secondaryLabel} />
        <TextInput
          ref={inputRef}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          accessibilityLabel="Search"
          value={query}
          onChangeText={onQueryChange}
          placeholder="Search kaihuman"
          placeholderTextColor={colors.tertiaryLabel}
          returnKeyType="search"
          onSubmitEditing={() => onSubmit(query)}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          selectionColor={colors.accent}
          cursorColor={colors.accent}
          style={[
            type.body,
            {
              flex: 1,
              minWidth: 0,
              color: colors.label,
              fontFamily: fontFamily.system,
              paddingVertical: 0,
              outlineWidth: 0,
              outlineStyle: 'solid',
            },
          ]}
        />
        {query ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            hitSlop={12}
            onPress={() => onQueryChange('')}
          >
            <Icon name="close" size={16} color={colors.secondaryLabel} />
          </Pressable>
        ) : null}
      </View>
      {focused ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          hitSlop={8}
          style={{ flexShrink: 0 }}
          onPress={() => {
            onQueryChange('');
            inputRef.current?.blur();
            Keyboard.dismiss();
          }}
        >
          <Text tone="accent">Cancel</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function SearchView({
  query,
  onQueryChange,
  groups,
  recents,
  onOpen,
  onPickRecent,
  onClearRecents,
  onRemoveRecent,
  onSubmit,
}: SearchViewProps) {
  const { spacing, colors } = useTheme();
  const trimmed = query.trim();
  const keyboardTop = useKeyboardTop();
  // Sighted users see the list change; VoiceOver users hear the count. Keyed on `groups` (already
  // debounced by the screen) so a keystroke does not announce the previous query's results.
  const trimmedRef = useRef(trimmed);
  trimmedRef.current = trimmed;
  useEffect(() => {
    if (trimmedRef.current === '') return;
    const count = groups.reduce((n, g) => n + g.total, 0);
    AccessibilityInfo.announceForAccessibility(
      count === 0 ? 'No results' : `${count} ${count === 1 ? 'result' : 'results'}`,
    );
  }, [groups]);
  // A KeyboardAvoidingView offset guessed the header and missed the tab bar below this screen,
  // floating the pill far above the keyboard; measuring the real container bottom cannot miss.
  const containerRef = useRef<ComponentRef<typeof View>>(null);
  const [containerBottom, setContainerBottom] = useState<number | null>(null);
  const measure = useCallback(() => {
    containerRef.current?.measureInWindow((_x, y, _w, h) => setContainerBottom(y + h));
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: remeasure each time the keyboard moves
  useEffect(measure, [keyboardTop]);
  const bottomInset =
    keyboardTop !== null && containerBottom !== null
      ? keyboardDockPadding(containerBottom, keyboardTop, spacing.sm)
      : null;

  return (
    <View ref={containerRef} onLayout={measure} style={{ flex: 1 }}>
      <Screen syncStatus={false} title="Search" scrollToTopKey={trimmed} keyboardInsets={false}>
        {trimmed === '' ? (
          recents.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingHorizontal: spacing.xs,
                }}
              >
                <Text variant="footnote" tone="secondary" accessibilityRole="header">
                  Recent searches
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear recent searches"
                  hitSlop={8}
                  onPress={onClearRecents}
                >
                  <Text variant="footnote" tone="accent">
                    Clear
                  </Text>
                </Pressable>
              </View>
              <Section>
                {recents.map((q) => (
                  <View key={q} style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Search ${q}`}
                      onPress={() => onPickRecent(q)}
                      style={{
                        flex: 1,
                        flexDirection: 'row',
                        gap: spacing.md,
                        alignItems: 'center',
                        padding: spacing.md,
                      }}
                    >
                      <Icon name="clock" size={16} />
                      <Text>{q}</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${q}`}
                      hitSlop={12}
                      onPress={() => onRemoveRecent(q)}
                      style={{ padding: spacing.md }}
                    >
                      <Icon name="close" size={16} color={colors.secondaryLabel} />
                    </Pressable>
                  </View>
                ))}
              </Section>
            </View>
          ) : (
            <EmptyState
              icon="search"
              title="Search todos, ideas, wiki, files…"
              message="Everything cached on this device is searched, even offline."
            />
          )
        ) : groups.length === 0 ? (
          <EmptyState
            icon="search"
            title={`No results for “${trimmed}”`}
            message="Try fewer words. Files you have not opened yet match by name only."
          />
        ) : (
          groups.map((g) => (
            <Section key={g.kind} header={`${g.label} (${g.total})`}>
              {g.results.map((r) => (
                <ResultRow key={r.doc.id} result={r} onOpen={onOpen} />
              ))}
            </Section>
          ))
        )}
      </Screen>
      <SearchPill
        query={query}
        onQueryChange={onQueryChange}
        onSubmit={onSubmit}
        bottomInset={bottomInset}
      />
    </View>
  );
}
