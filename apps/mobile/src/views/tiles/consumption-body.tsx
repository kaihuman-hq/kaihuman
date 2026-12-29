import type { CompareMode } from '@kaihuman/formats/consumption';
import { toggleCompareYear } from '@kaihuman/formats/consumption';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import {
  type ConsumptionModel,
  compareSeries,
  consumptionModel,
  formatReading,
  hiddenRecentMeters,
  monthRows,
  type RecentCell,
  type RecentDay,
  recentDays,
  removeConsumptionMeter,
  shortDate,
  yearFraction,
} from '../../components/widgets/consumption-tile.js';
import {
  addConsumptionMeter,
  addConsumptionReading,
  type ConsumptionMeter,
  type ConsumptionView,
  type ConsumptionYear,
  consumptionColumns,
} from '../../components/widgets/tile-controllers.js';
import { useTheme } from '../../theme/theme.js';
import { Button, Chip, haptics, SegmentedControl, Text, TextField } from '../../ui/index.js';
import type { AddFormProps, Ctx } from './bodies.js';
import { LineChart, Swatch } from './chart-parts.js';
import { EmptyLine, FormButtons, ItemRow, Meter, type RowAction, Rows } from './parts.js';

const fmt = (n: number) =>
  Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1);

const ADD_WHAT = [
  { value: 'reading', label: 'Reading' },
  { value: 'meter', label: 'Meter' },
] as const;

export const consumptionHasMeters = (content: string) => consumptionColumns(content).length > 0;

/** A reading needs a meter first, so a file without meters only offers the meter form. */
export function ConsumptionAddForm({ ctx, onDone }: AddFormProps) {
  const hasMeters = consumptionHasMeters(ctx.content);
  const [what, setWhat] = useState<'reading' | 'meter'>(hasMeters ? 'reading' : 'meter');
  return (
    <>
      {hasMeters ? (
        <SegmentedControl
          testID="consumption-add-what"
          options={ADD_WHAT}
          value={what}
          onChange={setWhat}
        />
      ) : null}
      {what === 'reading' && hasMeters ? (
        <AddReadingForm ctx={ctx} onDone={onDone} />
      ) : (
        <AddMeterForm ctx={ctx} onDone={onDone} />
      )}
    </>
  );
}

function AddReadingForm({ ctx, onDone }: AddFormProps) {
  const columns = consumptionColumns(ctx.content);
  const [date, setDate] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const save = () => {
    if (ctx.apply(addConsumptionReading(ctx.content, date, values, ctx.now))) {
      haptics.success();
      onDone();
    } else haptics.error();
  };
  return (
    <View style={{ gap: 8 }}>
      <TextField
        label="Date (YYYY-MM-DD)"
        value={date}
        onChangeText={setDate}
        placeholder="Today"
        autoCapitalize="none"
      />
      {columns.map((c, i) => (
        <TextField
          key={c.key}
          label={`${c.title}${c.unit ? ` (${c.unit})` : ''}`}
          helper={c.last !== null ? `Last reading ${fmt(c.last)}` : undefined}
          value={values[c.key] ?? ''}
          onChangeText={(t) => setValues((v) => ({ ...v, [c.key]: t }))}
          keyboardType="decimal-pad"
          autoFocus={i === 0}
        />
      ))}
      <FormButtons
        saveLabel="Save reading"
        onSave={save}
        onCancel={onDone}
        disabled={!Object.values(values).some((v) => v.trim())}
      />
    </View>
  );
}

function AddMeterForm({ ctx, onDone }: AddFormProps) {
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [target, setTarget] = useState('');
  const save = () => {
    if (ctx.apply(addConsumptionMeter(ctx.content, { name, unit, yearlyTarget: target }))) {
      haptics.success();
      onDone();
    } else haptics.error();
  };
  return (
    <View style={{ gap: 8 }}>
      <TextField label="Meter name" value={name} onChangeText={setName} autoFocus />
      <TextField
        label="Unit"
        value={unit}
        onChangeText={setUnit}
        placeholder="kWh"
        autoCapitalize="none"
      />
      <TextField
        label="Yearly target"
        value={target}
        onChangeText={setTarget}
        keyboardType="decimal-pad"
        placeholder="Optional"
      />
      <FormButtons saveLabel="Save meter" onSave={save} onCancel={onDone} disabled={!name.trim()} />
    </View>
  );
}

type ConsumptionTab = 'recent' | 'years' | 'monthly' | 'compare';
const CONSUMPTION_TABS: readonly { value: ConsumptionTab; label: string }[] = [
  { value: 'recent', label: 'Recent' },
  { value: 'years', label: 'Years' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'compare', label: 'Compare' },
];

const MODES = [
  { value: 'cumulative', label: 'Cumulative' },
  { value: 'avg', label: 'Avg / day' },
] as const;

// Same palette as the web compare chart so a year keeps its colour across devices.
const YEAR_COLORS = [
  '#60a5fa',
  '#4ade80',
  '#f59e0b',
  '#f87171',
  '#a78bfa',
  '#34d399',
  '#fb923c',
  '#e879f9',
];
const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

export function Consumption({ view, ctx }: { view: ConsumptionView; ctx: Ctx }) {
  const hasMeters = consumptionColumns(ctx.content).length > 0;
  const [tab, setTab] = useState<ConsumptionTab>('recent');
  const [all, setAll] = useState(false);
  const unitOf = new Map(view.meters.map((m) => [m.key, m]));
  const recent = recentDays(view, ctx.now, all ? view.recent.length : 5);
  const columns = consumptionColumns(ctx.content);
  const empty = columns.filter((c) => !unitOf.has(c.key));
  const [metric, setMetric] = useState<string | null>(null);
  const model = useMemo(() => consumptionModel(ctx.content), [ctx.content]);
  const modelColumns = model.data.columns;
  const metricKey = modelColumns.find((c) => c.key === metric)?.key ?? modelColumns[0]?.key ?? '';
  // Long-press menu entry; deleting a column drops every reading, so it asks first.
  const removeAction = (key: string, title: string) => [
    {
      label: 'Remove meter',
      destructive: true,
      onPress: () =>
        Alert.alert(
          `Remove ${title}?`,
          'Deletes the meter and all its readings from this file. This cannot be undone.',
          [
            {
              text: 'Remove meter',
              style: 'destructive',
              onPress: () => {
                if (ctx.apply(removeConsumptionMeter(ctx.content, key))) haptics.success();
                else haptics.error();
              },
            },
            { text: 'Cancel', style: 'cancel' },
          ],
        ),
    },
  ];
  return (
    <>
      {view.meters.length === 0 ? (
        <>
          <EmptyLine>{hasMeters ? 'No readings yet.' : 'No meters yet.'}</EmptyLine>
          {empty.map((c) => (
            <ItemRow
              key={c.key}
              testID={`meter-${c.key}`}
              title={c.title}
              subtitle="No readings yet"
              actions={removeAction(c.key, c.title)}
            />
          ))}
        </>
      ) : (
        <View style={{ gap: 16 }}>
          {view.meters.map((m) => (
            <MeterSummary
              key={m.key}
              meter={m}
              now={ctx.now}
              actions={removeAction(m.key, m.title)}
            />
          ))}
        </View>
      )}
      {empty.length > 0 && view.meters.length > 0
        ? empty.map((c) => (
            <ItemRow
              key={c.key}
              testID={`meter-${c.key}`}
              title={c.title}
              subtitle="No readings yet"
              actions={removeAction(c.key, c.title)}
            />
          ))
        : null}
      {view.recent.length > 0 ? (
        <>
          <SegmentedControl options={CONSUMPTION_TABS} value={tab} onChange={setTab} />
          {tab === 'monthly' || tab === 'compare' ? (
            <>
              {modelColumns.length > 1 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {modelColumns.map((c) => (
                      <Chip
                        key={c.key}
                        label={c.title}
                        selected={c.key === metricKey}
                        onPress={() => setMetric(c.key)}
                      />
                    ))}
                  </View>
                </ScrollView>
              ) : null}
              {tab === 'monthly' ? (
                <Monthly model={model} metricKey={metricKey} now={ctx.now} />
              ) : (
                <Compare model={model} metricKey={metricKey} />
              )}
            </>
          ) : tab === 'recent' ? (
            <RecentList view={view} days={recent} />
          ) : (
            <YearList view={view} />
          )}
          {tab === 'recent' && view.recent.length > 5 ? (
            <Button
              variant="plain"
              label={all ? 'Show less' : `Show all ${view.recent.length}`}
              onPress={() => setAll(!all)}
            />
          ) : null}
        </>
      ) : null}
    </>
  );
}

const withUnit = (v: string, unit: string) => (unit ? `${v} ${unit}` : v);
const signedFmt = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${fmt(Math.abs(n))}`;
type Tone = 'success' | 'danger' | 'tertiary';
const judged = (good: boolean | null): Tone =>
  good === null ? 'tertiary' : good ? 'success' : 'danger';

/** Small uppercase heading over a list, with an optional right-hand column title. */
function ListHeader({ left, right }: { left: string; right?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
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

/** Where the year's use stands against the target, given how much of the year has gone. */
const pace = (m: ConsumptionMeter, gone: number): { text: string; tone: Tone } | null => {
  if (m.targetProgress === null) return null;
  const ahead = m.targetProgress - gone;
  if (Math.abs(ahead) < 0.03) return { text: 'on pace', tone: 'success' };
  const over = ahead > 0;
  const good = m.higherIsBetter ? over : !over;
  return { text: over ? 'over pace' : 'under pace', tone: good ? 'success' : 'danger' };
};

/**
 * A meter's year at a glance: the use so far as the headline figure, the target meter with a
 * tick where the calendar year stands, and whether that puts it over or under pace.
 */
function MeterSummary({
  meter: m,
  now,
  actions,
}: {
  meter: ConsumptionMeter;
  now: Date;
  actions: readonly RowAction[];
}) {
  const { spacing } = useTheme();
  const gone = yearFraction(now);
  const p = pace(m, gone);
  return (
    <View style={{ gap: spacing.xs }}>
      <ItemRow
        testID={`meter-${m.key}`}
        title={m.title}
        subtitle={`Reading ${fmt(m.latestReading)} · ${shortDate(m.latestDate)}`}
        actions={actions}
        trailing={
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
            <Text variant="title3" mono>
              {fmt(m.yearUse)}
            </Text>
            {m.unit ? (
              <Text variant="footnote" tone="secondary">
                {m.unit}
              </Text>
            ) : null}
          </View>
        }
      />
      {m.targetProgress !== null && m.yearlyTarget !== undefined ? (
        <>
          <Meter
            value={m.targetProgress}
            mark={gone}
            label={`${m.title}: ${Math.round(m.targetProgress * 100)}% of the yearly target used, ${Math.round(gone * 100)}% of the year gone`}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
            <Text variant="footnote" tone="secondary">
              {`${Math.round(m.targetProgress * 100)}% of ${withUnit(fmt(m.yearlyTarget), m.unit)}`}
            </Text>
            {p ? (
              <Text variant="footnote" tone={p.tone} weight="600">
                {`${p.text} · ${Math.round(gone * 100)}% of ${now.getFullYear()}`}
              </Text>
            ) : null}
          </View>
        </>
      ) : (
        <Text variant="footnote" tone="secondary">
          {m.lastPeriodUse !== null
            ? `Used in ${now.getFullYear()} · ${withUnit(fmt(m.lastPeriodUse), m.unit)} since the reading before`
            : `Used in ${now.getFullYear()}`}
        </Text>
      )}
    </View>
  );
}

const NAME_WIDTH = 78;
const VALUE_WIDTH = 74;
const DIFF_WIDTH = 50;

/** Use as a bar (one hue, magnitude) with last year's value as a tick on the same scale. */
function UseBar({ share, tick }: { share: number; tick: number | null }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.fill }}>
      {share > 0 ? (
        <View
          style={{
            width: `${Math.max(share, 0.03) * 100}%`,
            height: 6,
            borderRadius: 3,
            backgroundColor: colors.accent,
          }}
        />
      ) : null}
      {tick !== null && tick > 0 ? (
        <View
          style={{
            position: 'absolute',
            left: `${tick * 100}%`,
            top: -2,
            bottom: -2,
            width: 2,
            marginLeft: -1,
            borderRadius: 1,
            backgroundColor: colors.label,
          }}
        />
      ) : null}
    </View>
  );
}

function CellLine({ cell: c, compare }: { cell: RecentCell; compare: boolean }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 20 }}>
      <Text variant="footnote" tone="secondary" numberOfLines={1} style={{ width: NAME_WIDTH }}>
        {c.title}
      </Text>
      <UseBar share={c.share} tick={c.lastYearShare} />
      <Text
        variant="footnote"
        mono
        tone={c.use === null ? 'tertiary' : 'primary'}
        numberOfLines={1}
        style={{ width: VALUE_WIDTH, textAlign: 'right', fontVariant: ['tabular-nums'] }}
      >
        {c.use === null ? '–' : withUnit(fmt(c.use), c.unit)}
      </Text>
      {compare ? (
        <Text
          variant="footnote"
          mono
          tone={judged(c.good)}
          numberOfLines={1}
          style={{ width: DIFF_WIDTH, textAlign: 'right', fontVariant: ['tabular-nums'] }}
        >
          {c.diff === null ? '–' : signedFmt(c.diff)}
        </Text>
      ) : null}
    </View>
  );
}

const dayLabel = (d: RecentDay) =>
  [
    d.label === d.dateLabel ? d.label : `${d.label}, ${d.dateLabel}`,
    ...d.cells.map((c) =>
      c.use === null
        ? `${c.title} no reading`
        : `${c.title} ${withUnit(fmt(c.use), c.unit)}${c.lastYear !== null ? `, last year ${fmt(c.lastYear)}` : ''}`,
    ),
  ].join(', ');

function DayItem({ day, compare }: { day: RecentDay; compare: boolean }) {
  const { spacing } = useTheme();
  return (
    <View
      testID={`day-${day.date}`}
      accessible
      accessibilityLabel={dayLabel(day)}
      style={{ gap: spacing.xs, paddingVertical: spacing.md }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
        <Text variant="subheadline" weight="600">
          {day.label}
        </Text>
        {day.label !== day.dateLabel ? (
          <Text variant="caption1" tone="tertiary">
            {day.dateLabel}
          </Text>
        ) : null}
      </View>
      {day.cells.map((c) => (
        <CellLine key={c.key} cell={c} compare={compare} />
      ))}
    </View>
  );
}

function RecentList({ view, days }: { view: ConsumptionView; days: readonly RecentDay[] }) {
  const compare = days.some((d) => d.cells.some((c) => c.lastYear !== null));
  const hidden = hiddenRecentMeters(view, days);
  const notes = [
    compare ? 'Bar: use that day · tick: same day last year' : null,
    hidden.length > 0 ? `No recent use: ${hidden.join(', ')}` : null,
  ].filter((n): n is string => n !== null);
  return (
    <View style={{ gap: 4 }}>
      <ListHeader left="Use per day" right={compare ? 'vs last year' : undefined} />
      <Rows>
        {days.map((d) => (
          <DayItem key={d.date} day={d} compare={compare} />
        ))}
      </Rows>
      {notes.length > 0 ? (
        <Text variant="caption2" tone="tertiary">
          {notes.join('\n')}
        </Text>
      ) : null}
    </View>
  );
}

function YearItem({
  year: y,
  prev,
  meters,
}: {
  year: ConsumptionYear;
  prev: ConsumptionYear | undefined;
  meters: readonly ConsumptionMeter[];
}) {
  const { spacing } = useTheme();
  return (
    <View testID={`year-${y.year}`} style={{ gap: spacing.xs, paddingVertical: spacing.md }}>
      <Text variant="subheadline" weight="600">
        {String(y.year)}
      </Text>
      {meters.map((m) => {
        const perDay = y.perDay[m.key] ?? 0;
        const before = prev?.perDay[m.key];
        const change = before ? ((perDay - before) / before) * 100 : null;
        const good =
          change === null || change === 0 ? null : m.higherIsBetter ? change > 0 : change < 0;
        return (
          <View
            key={m.key}
            accessible
            accessibilityLabel={`${m.title} ${withUnit(fmt(y.total[m.key] ?? 0), m.unit)}, ${fmt(perDay)} per day`}
            style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}
          >
            <Text variant="footnote" tone="secondary" numberOfLines={1} style={{ flex: 1 }}>
              {m.title}
            </Text>
            <Text
              variant="footnote"
              mono
              style={{ width: 88, textAlign: 'right', fontVariant: ['tabular-nums'] }}
            >
              {withUnit(fmt(y.total[m.key] ?? 0), m.unit)}
            </Text>
            <Text
              variant="footnote"
              mono
              tone="secondary"
              style={{ width: 52, textAlign: 'right', fontVariant: ['tabular-nums'] }}
            >
              {`${fmt(perDay)}/d`}
            </Text>
            <Text
              variant="footnote"
              mono
              tone={judged(good)}
              style={{ width: 44, textAlign: 'right', fontVariant: ['tabular-nums'] }}
            >
              {change === null ? '–' : `${change > 0 ? '+' : ''}${change.toFixed(0)}%`}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function YearList({ view }: { view: ConsumptionView }) {
  return (
    <View style={{ gap: 4 }}>
      <ListHeader left="Total · per day" right="vs year before" />
      <Rows>
        {view.years.map((y, i) => (
          <YearItem key={y.year} year={y} prev={view.years[i + 1]} meters={view.meters} />
        ))}
      </Rows>
    </View>
  );
}

function Monthly({
  model,
  metricKey,
  now,
}: {
  model: ConsumptionModel;
  metricKey: string;
  now: Date;
}) {
  const { colors } = useTheme();
  const [picked, setPicked] = useState<number | null>(null);
  const year = picked ?? model.years[model.years.length - 1] ?? now.getFullYear();
  const unit = model.data.columns.find((c) => c.key === metricKey)?.unit ?? '';
  const rows = monthRows(model, year, metricKey);
  return (
    <View style={{ gap: 8 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {model.years.map((y) => (
            <Chip key={y} label={String(y)} selected={y === year} onPress={() => setPicked(y)} />
          ))}
        </View>
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8, paddingTop: 4 }}>
        <Text variant="caption2" tone="secondary" weight="600" style={{ flex: 1 }}>
          MONTH
        </Text>
        <Text
          variant="caption2"
          tone="secondary"
          weight="600"
          style={{ width: 84, textAlign: 'right' }}
        >
          {`TOTAL${unit ? ` (${unit})` : ''}`}
        </Text>
        <Text
          variant="caption2"
          tone="secondary"
          weight="600"
          style={{ width: 64, textAlign: 'right' }}
        >
          {`VS ${year - 1}`}
        </Text>
      </View>
      {rows.map((r) => (
        <View
          key={r.month}
          testID={`month-${r.month}`}
          accessible
          accessibilityLabel={
            r.total === null
              ? `${r.name}, no data`
              : `${r.name}, total ${formatReading(r.total)} ${unit}, average ${formatReading(r.avgPerDay ?? 0)} per day over ${r.days} days`
          }
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingVertical: 6,
            borderTopWidth: 1,
            borderTopColor: colors.separator,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text variant="subheadline">{r.name}</Text>
            {r.avgPerDay !== null ? (
              <Text variant="caption2" tone="secondary">
                {`${formatReading(r.avgPerDay)}/day · ${r.days} days`}
              </Text>
            ) : null}
          </View>
          <Text
            variant="subheadline"
            mono
            style={{ width: 84, textAlign: 'right', fontVariant: ['tabular-nums'] }}
          >
            {r.total === null ? '–' : formatReading(r.total)}
          </Text>
          <Text
            variant="subheadline"
            mono
            tone={r.good === null ? 'secondary' : r.good ? 'success' : 'danger'}
            style={{ width: 64, textAlign: 'right', fontVariant: ['tabular-nums'] }}
          >
            {r.change === null ? '–' : `${r.change > 0 ? '+' : ''}${r.change.toFixed(1)}%`}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Compare({ model, metricKey }: { model: ConsumptionModel; metricKey: string }) {
  const [mode, setMode] = useState<CompareMode>('cumulative');
  const [active, setActive] = useState<ReadonlySet<number>>(() => new Set(model.years));
  const unit = model.data.columns.find((c) => c.key === metricKey)?.unit ?? '';
  const all = compareSeries(model, metricKey, mode);
  // Dropped years (a file edit) must not strand the selection on years that no longer exist.
  const shown = new Set(model.years.filter((y) => active.has(y)));
  const visible = shown.size === 0 ? new Set(model.years) : shown;
  const series = all.flatMap((s, i) =>
    visible.has(s.year)
      ? [
          {
            key: String(s.year),
            color: YEAR_COLORS[i % YEAR_COLORS.length] as string,
            values: s.values,
            dots: true,
          },
        ]
      : [],
  );
  return (
    <View style={{ gap: 10 }}>
      <SegmentedControl options={MODES} value={mode} onChange={setMode} testID="compare-mode" />
      <Text variant="caption2" tone="secondary">
        {mode === 'avg'
          ? `Avg per day${unit ? ` (${unit})` : ''}, per month`
          : `Cumulative total${unit ? ` (${unit})` : ''}, running sum per year`}
      </Text>
      <LineChart
        testID="compare-chart"
        label="Monthly comparison chart"
        series={series}
        xLabels={MONTH_INITIALS}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {model.years.map((y, i) => {
          const on = visible.has(y);
          const color = YEAR_COLORS[i % YEAR_COLORS.length] as string;
          return (
            <Pressable
              key={y}
              accessibilityRole="button"
              accessibilityLabel={`Year ${y}`}
              accessibilityState={{ selected: on }}
              onPress={() => setActive(toggleCompareYear(visible, model.years, y))}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                minHeight: 32,
                paddingHorizontal: 6,
                opacity: on ? 1 : 0.35,
              }}
            >
              <Swatch color={color} />
              <Text variant="footnote" mono>
                {String(y)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
