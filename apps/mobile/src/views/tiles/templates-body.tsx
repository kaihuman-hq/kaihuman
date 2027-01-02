import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Share, View } from 'react-native';
import {
  addCommandEntry,
  addPromptEntry,
  commandsView,
  interpolateTemplate,
  missingParameters,
  parseTagInput,
  promptsView,
  type TemplateRow,
} from '../../components/widgets/tile-controllers.js';
import { useTheme } from '../../theme/theme.js';
import { Badge, Button, Chip, haptics, Icon, Text, TextField } from '../../ui/index.js';
import type { AddFormProps, Ctx } from './bodies.js';
import { EmptyLine, FormButtons, ItemRow, Rows } from './parts.js';
import { recordTemplateUse, sortByUsage, templateUsage, usageKey } from './template-usage.js';

const COPIED_MS = 1500;

export type TemplateKind = 'prompt' | 'command';
type Kind = TemplateKind;

export function TemplateAddForm({ ctx, onDone, kind }: AddFormProps & { kind: Kind }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tags, setTags] = useState('');
  const save = () => {
    const tagList = parseTagInput(tags);
    const result =
      kind === 'prompt'
        ? addPromptEntry(ctx.content, title, body, tagList)
        : addCommandEntry(ctx.content, title, body, tagList);
    if (ctx.apply(result)) {
      haptics.success();
      onDone();
    } else haptics.error();
  };
  return (
    <>
      <TextField
        label={`New ${kind} title`}
        value={title}
        onChangeText={setTitle}
        autoCapitalize="sentences"
        autoFocus
        returnKeyType="next"
      />
      <TextField label={`New ${kind} text`} value={body} onChangeText={setBody} multiline />
      <TextField
        label={`New ${kind} tags`}
        value={tags}
        onChangeText={setTags}
        autoCapitalize="none"
        helper="Separate with spaces or commas"
      />
      <FormButtons
        saveLabel={`Save ${kind}`}
        onSave={save}
        onCancel={onDone}
        disabled={!title.trim()}
      />
    </>
  );
}

export function Templates({ ctx, kind }: { ctx: Ctx; kind: Kind }) {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | undefined>();
  // The dispatcher's view is unfiltered, so search and the tag filter re-run the presenter here.
  const view = (kind === 'prompt' ? promptsView : commandsView)(ctx.content, { text: query, tag });
  const filtering = query.trim() !== '' || tag !== undefined;
  // Counts as of opening: re-sorting on copy would move the row out from under the finger.
  const [usage] = useState(() => templateUsage.value);
  const rows = sortByUsage(view.rows, usage, (r) => usageKey(ctx.path, r.title));
  return (
    <>
      <TextField label={`Search ${kind}s`} value={query} onChangeText={setQuery} variant="search" />
      {view.tags.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {view.tags.map((t) => (
              <Chip
                key={t}
                label={`#${t}`}
                accessibilityLabel={`Filter by ${t}`}
                selected={tag === t}
                onPress={() => setTag(tag === t ? undefined : t)}
              />
            ))}
          </View>
        </ScrollView>
      ) : null}
      {rows.length === 0 ? (
        <EmptyLine>{filtering ? `No matching ${kind}s.` : `No ${kind}s yet.`}</EmptyLine>
      ) : (
        <Rows>
          {rows.map((r) => (
            <TemplateItem key={r.title} row={r} usageId={usageKey(ctx.path, r.title)} />
          ))}
        </Rows>
      )}
    </>
  );
}

function TemplateItem({ row, usageId }: { row: TemplateRow; usageId: string }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(false);
  // Set when the copy button opened the row: the first parameter field takes focus.
  const [focusFields, setFocusFields] = useState(false);
  const [copied, setCopied] = useState(false);
  const { colors, spacing, shape, metrics } = useTheme();
  const missing = missingParameters(row, values);
  const text = interpolateTemplate(row.template, values);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(t);
  }, [copied]);
  const copy = () => {
    // Unfilled parameters would copy raw `{{name}}` placeholders; ask for values first.
    if (missing.length > 0) {
      haptics.selection();
      setFocusFields(true);
      setOpen(true);
      return;
    }
    Clipboard.setStringAsync(text).then(
      () => {
        haptics.success();
        recordTemplateUse(usageId);
        setCopied(true);
      },
      () => haptics.error(),
    );
  };
  const share = () => {
    haptics.selection();
    recordTemplateUse(usageId);
    void Share.share({ message: text }).catch(() => {});
  };
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <View style={{ flex: 1 }}>
          <ItemRow
            title={row.title}
            {...(row.parameters.length > 0 && { subtitle: `Needs ${row.parameters.join(', ')}` })}
            meta={
              row.tags.length > 0
                ? row.tags.map((t) => <Badge key={t} tone="neutral" label={t} />)
                : undefined
            }
            expanded={open}
            trailing={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                {copied ? (
                  <Text variant="footnote" tone="secondary">
                    Copied
                  </Text>
                ) : null}
                <Icon
                  name={open ? 'chevronDown' : 'chevronRight'}
                  size={14}
                  color={colors.tertiaryLabel}
                  weight="semibold"
                />
              </View>
            }
            onPress={() => {
              setFocusFields(false);
              setOpen(!open);
            }}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Copy ${row.title}`}
          onPress={copy}
          style={({ pressed }) => ({
            width: metrics.hitTarget,
            height: metrics.hitTarget,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.5 : 1,
          })}
        >
          <Icon
            name={copied ? 'check' : 'copy'}
            size={20}
            color={copied ? colors.success : colors.secondaryLabel}
          />
        </Pressable>
      </View>
      {open ? (
        <View style={{ gap: spacing.sm, paddingBottom: spacing.md }}>
          {row.parameters.map((p, i) => (
            <TextField
              key={p}
              label={`${row.title}: ${p}`}
              value={values[p] ?? ''}
              onChangeText={(v) => setValues({ ...values, [p]: v })}
              autoFocus={focusFields && i === 0}
            />
          ))}
          <View
            testID={`preview-${row.title}`}
            style={{ backgroundColor: colors.fill, borderRadius: shape.md, padding: spacing.md }}
          >
            <Text variant="footnote" mono>
              {text}
            </Text>
          </View>
          {missing.length > 0 ? (
            <Text variant="footnote" tone="secondary">{`Missing: ${missing.join(', ')}`}</Text>
          ) : null}
          <Button
            label={`Share ${row.title}`}
            icon="share"
            size="medium"
            variant="tinted"
            onPress={share}
          />
        </View>
      ) : null}
    </View>
  );
}
