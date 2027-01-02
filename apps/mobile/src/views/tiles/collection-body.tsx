import { localDate } from '@kaihuman/formats';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  addCollectionEntry,
  type CollectionFilter,
  collectionDetail,
} from '../../components/widgets/collection-tile.js';
import { dayText, plainFigure as num } from '../../ui/format.js';
import { haptics, SegmentedControl, Text, TextField } from '../../ui/index.js';
import type { AddFormProps, Ctx } from './bodies.js';
import { TrendLine } from './chart-parts.js';
import { ListHeader } from './list-header.js';
import { EmptyLine, FormButtons, ItemRow } from './parts.js';

const FILTERS: readonly { value: CollectionFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: '6M', label: '6M' },
  { value: '12M', label: '12M' },
  { value: 'YTD', label: 'YTD' },
];

/** Whether the file has columns an entry can be typed into. */
export const collectionHasInputs = (content: string, now: Date) =>
  collectionDetail(content, now, 'ALL').inputColumns.length > 0;

export function CollectionAddForm({ ctx, onDone }: AddFormProps) {
  const columns = useMemo(
    () => collectionDetail(ctx.content, ctx.now, 'ALL').inputColumns,
    [ctx.content, ctx.now],
  );
  const [draft, setDraft] = useState<Record<string, string>>({});
  const today = localDate(ctx.now);
  // Date fields start on today because that is what an entry nearly always is.
  const fieldValue = (name: string, type: string) => draft[name] ?? (type === 'date' ? today : '');
  const save = () => {
    const values = Object.fromEntries(columns.map((c) => [c.name, fieldValue(c.name, c.type)]));
    if (ctx.apply(addCollectionEntry(ctx.content, values, ctx.now))) {
      haptics.success();
      onDone();
    } else haptics.error();
  };
  return (
    <>
      {columns.map((c, i) => (
        <TextField
          key={c.name}
          label={c.unit ? `${c.name} (${c.unit})` : c.name}
          value={fieldValue(c.name, c.type)}
          onChangeText={(t) => setDraft((d) => ({ ...d, [c.name]: t }))}
          autoFocus={i === 0 && c.type !== 'date'}
          keyboardType={
            c.type === 'number'
              ? 'decimal-pad'
              : c.type === 'date'
                ? 'numbers-and-punctuation'
                : 'default'
          }
          helper={c.type === 'date' ? 'YYYY-MM-DD' : undefined}
        />
      ))}
      <FormButtons saveLabel="Save entry" onSave={save} onCancel={onDone} />
    </>
  );
}

export function Collection({ ctx }: { ctx: Ctx }) {
  const [filter, setFilter] = useState<CollectionFilter>('ALL');
  const detail = useMemo(
    () => collectionDetail(ctx.content, ctx.now, filter),
    [ctx.content, ctx.now, filter],
  );
  return (
    <>
      <SegmentedControl options={FILTERS} value={filter} onChange={setFilter} />
      {detail.series.length === 0 ? (
        <EmptyLine>
          {filter === 'ALL' ? 'No numeric columns yet.' : 'No numeric entries in this period.'}
        </EmptyLine>
      ) : (
        <View style={{ gap: 16 }}>
          {detail.series.map((s) => (
            <View key={s.column} style={{ gap: 6 }}>
              <ItemRow
                title={s.column}
                subtitle={`${num(s.min)} to ${num(s.max)}, average ${num(s.average)}`}
                trailing={
                  <Text variant="title3" numeric>
                    {`${num(s.latest)} ${s.unit}`.trim()}
                  </Text>
                }
              />
              <TrendLine
                label={`${s.column} recent values: ${s.bars.map((b) => num(b.value)).join(', ')}`}
                values={s.bars.map((b) => b.value)}
              />
            </View>
          ))}
        </View>
      )}

      {detail.recent.length > 0 ? (
        <View style={{ gap: 4 }}>
          <ListHeader left="Recent" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {detail.columns.map((c) => (
              <View key={c.name} style={{ flex: 1 }}>
                <Text variant="caption2" tone="secondary" weight="600" numberOfLines={1}>
                  {c.name}
                </Text>
              </View>
            ))}
          </View>
          {detail.recent.map((row, ri) => (
            <View
              // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id of their own
              key={ri}
              style={{ flexDirection: 'row', gap: 8, paddingVertical: 4 }}
            >
              {detail.columns.map((c, ci) => (
                <View key={c.name} style={{ flex: 1 }}>
                  <Text variant="footnote" numberOfLines={1}>
                    {c.type.includes('date') ? dayText(row[ci] ?? '', ctx.now) : (row[ci] ?? '')}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      ) : null}
    </>
  );
}
