import { useState } from 'react';
import { View } from 'react-native';
import {
  addStockValue,
  avgChangeAbs,
  axisLabels,
  barGroups,
  changeValues,
  FORECAST_LOOKBACK,
  forecastChart,
  forecastRows,
  type PeriodRow,
  periodRows,
  type StockChart,
  type StockPeriod,
  type StocksView,
} from '../../components/widgets/tile-controllers.js';
import { useTheme } from '../../theme/theme.js';
import { Button, haptics, SegmentedControl, Text, TextField } from '../../ui/index.js';
import type { AddFormProps, Ctx } from './bodies.js';
import { GroupedBars, LineChart, Swatch } from './chart-parts.js';
import { EmptyLine, FormButtons, ItemRow, Rows, Stat, StatRow } from './parts.js';

const num = (n: number, digits = 2) => n.toFixed(digits);
const signed = (n: number, digits = 2) => `${n > 0 ? '+' : ''}${n.toFixed(digits)}`;
/** Short figure for tables, as the web's `fmtNum`: `12.3k` from a thousand up. */
const short = (v: number) =>
  Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v));

const signedShort = (v: number) => `${v > 0 ? '+' : ''}${short(v)}`;

const PERIODS: readonly { value: StockPeriod; label: string }[] = [
  { value: 'weekly', label: 'Week' },
  { value: 'monthly', label: 'Month' },
  { value: 'yearly', label: 'Year' },
];

const CHARTS: readonly { value: StockChart; label: string }[] = [
  { value: 'bars', label: 'Bars' },
  { value: 'value', label: 'Value' },
  { value: 'change', label: 'Change' },
  { value: 'forecast', label: 'Forecast' },
];

// Forecast is amber on the web too; the rest follow the theme.
const FORECAST = '#f59e0b';
const POSITIVE = '#4ade80';

function Legend({ items }: { items: readonly { label: string; color: string }[] }) {
  return (
    <View style={{ flexDirection: 'row', gap: 16 }}>
      {items.map((i) => (
        <View key={i.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Swatch color={i.color} />
          <Text variant="caption2" tone="secondary">
            {i.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Charts({
  view,
  period,
  chart,
  now,
}: {
  view: StocksView;
  period: StockPeriod;
  chart: StockChart;
  now: Date;
}) {
  const { colors } = useTheme();
  const points = view.periods[period];
  const forecast = view.forecasts[period];
  if (points.length === 0) return <EmptyLine>No data for this period.</EmptyLine>;
  if (chart === 'bars') {
    const groups = barGroups(points);
    const palette = [colors.secondaryLabel, colors.accent, POSITIVE];
    return (
      <View style={{ gap: 8 }}>
        <Legend
          items={[
            { label: 'Invest', color: palette[0] as string },
            { label: 'Value', color: palette[1] as string },
            { label: 'Profit', color: palette[2] as string },
          ]}
        />
        <GroupedBars
          testID="stocks-bars"
          label={`Invested, value and profit per ${period.replace('ly', '')}`}
          groups={groups}
          colors={palette}
        />
        {points.length > groups.length ? (
          <Text variant="caption2" tone="secondary">
            {`Latest ${groups.length} of ${points.length} periods`}
          </Text>
        ) : null}
      </View>
    );
  }
  if (chart === 'value') {
    return (
      <LineChart
        testID="stocks-value"
        label={`Value per ${period.replace('ly', '')}`}
        xLabels={axisLabels(points.map((p) => p.label))}
        series={[
          { key: 'value', color: colors.accent, values: points.map((p) => p.value), area: true },
        ]}
      />
    );
  }
  if (chart === 'change') {
    if (points.length < 2)
      return <EmptyLine>Need at least 2 periods for a change chart.</EmptyLine>;
    return (
      <LineChart
        testID="stocks-change"
        label={`Change versus the previous ${period.replace('ly', '')}, percent`}
        zeroLine
        xLabels={axisLabels(points.map((p) => p.label))}
        series={[{ key: 'change', color: colors.accent, values: changeValues(points), dots: true }]}
      />
    );
  }
  if (!forecast) return <EmptyLine>Need at least 2 periods of data to build a forecast.</EmptyLine>;
  const data = forecastChart(points, forecast);
  const rows = forecastRows(forecast, view.latestValue, view.invested);
  return (
    <View style={{ gap: 10 }}>
      <Legend
        items={[
          { label: 'Value', color: colors.accent },
          { label: 'Forecast', color: FORECAST },
        ]}
      />
      <LineChart
        testID="stocks-forecast"
        label={`Value and forecast per ${period.replace('ly', '')}`}
        xLabels={axisLabels(data.labels)}
        series={[
          { key: 'value', color: colors.accent, values: data.history },
          { key: 'forecast', color: FORECAST, values: data.projected, dashed: true },
        ]}
      />
      {rows.length > 0 ? (
        <Rows>
          {rows.map((r, i) => (
            <ItemRow
              key={r.label}
              testID={`forecast-${i}`}
              title={r.label}
              subtitle={`Profit ${signed(r.profit, 0)}`}
              trailing={
                <View style={{ alignItems: 'flex-end' }}>
                  <Text variant="subheadline" mono style={{ fontVariant: ['tabular-nums'] }}>
                    {short(r.value)}
                  </Text>
                  <Text variant="caption2" mono tone={r.vsCurrent >= 0 ? 'success' : 'danger'}>
                    {`${r.vsCurrent >= 0 ? '+' : ''}${short(r.vsCurrent)}`}
                  </Text>
                </View>
              }
            />
          ))}
        </Rows>
      ) : null}
      <Text variant="caption2" tone="secondary">
        {`Linear trend · ${forecast.periodsRemaining} periods remaining · R² = ${forecast.r2.toFixed(2)} · lookback ${FORECAST_LOOKBACK[period]} · until ${now.getFullYear()}`}
      </Text>
    </View>
  );
}

const PERIOD_NOUN: Record<StockPeriod, string> = {
  weekly: 'weeks',
  monthly: 'months',
  yearly: 'years',
};

/** A muted label with its figure, left-aligned so the figures of both lines start together. */
function Figure({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'success' | 'danger';
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexShrink: 1 }}>
      <Text variant="footnote" tone="tertiary" style={{ minWidth: 58 }}>
        {label}
      </Text>
      <Text
        variant="footnote"
        mono
        tone={tone ?? 'secondary'}
        numberOfLines={1}
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {value}
      </Text>
    </View>
  );
}

/**
 * One period on three lines: the period and its value, then invested and the change in money,
 * then profit and the change in percent. Lines 2 and 3 share one size so the columns read as a
 * table; the bar on the leading edge carries the direction at a glance.
 */
function PeriodItem({ row }: { row: PeriodRow }) {
  const { colors, spacing } = useTheme();
  const hasChange = row.change !== null;
  const changeTone = (row.change ?? 0) >= 0 ? 'success' : 'danger';
  const profitTone = row.profit >= 0 ? 'success' : 'danger';
  const bar = !hasChange
    ? colors.separator
    : changeTone === 'success'
      ? colors.success
      : colors.danger;
  const pct = row.changePct;
  const label = [
    row.label,
    `value ${num(row.value)}`,
    hasChange ? `change ${signed(row.change as number)}` : null,
    pct !== null ? `${signed(pct, 1)} percent` : null,
    `invested ${num(row.invest)}`,
    `profit ${signed(row.profit)}`,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <View
      testID={`period-${row.label}`}
      accessible
      accessibilityLabel={label}
      style={{ flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.md }}
    >
      <View style={{ width: 3, borderRadius: 2, backgroundColor: bar }} />
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.md }}>
          <Text variant="subheadline" weight="600" style={{ flex: 1 }} numberOfLines={1}>
            {row.label}
          </Text>
          <Text variant="body" mono weight="600" style={{ fontVariant: ['tabular-nums'] }}>
            {num(row.value)}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <Figure label="Invested" value={num(row.invest)} />
          </View>
          <Text
            variant="footnote"
            mono
            tone={hasChange ? changeTone : 'tertiary'}
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {hasChange ? signed(row.change as number) : '–'}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <Figure label="Profit" value={signed(row.profit)} tone={profitTone} />
          </View>
          <Text
            variant="footnote"
            mono
            tone={pct === null ? 'tertiary' : pct >= 0 ? 'success' : 'danger'}
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {pct === null ? 'first' : `${pct >= 0 ? '▲' : '▼'} ${num(Math.abs(pct), 1)}%`}
          </Text>
        </View>
      </View>
    </View>
  );
}

function PeriodList({ rows, period }: { rows: readonly PeriodRow[]; period: StockPeriod }) {
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text
          variant="caption2"
          tone="secondary"
          weight="600"
          style={{ textTransform: 'uppercase' }}
        >
          {`Latest ${PERIOD_NOUN[period]}`}
        </Text>
        <Text
          variant="caption2"
          tone="tertiary"
          weight="600"
          style={{ textTransform: 'uppercase' }}
        >
          vs previous
        </Text>
      </View>
      <Rows>
        {rows.map((r) => (
          <PeriodItem key={r.label} row={r} />
        ))}
      </Rows>
    </View>
  );
}

export function StockAddForm({ ctx, onDone }: AddFormProps) {
  const [value, setValue] = useState('');
  const [invest, setInvest] = useState('');
  const [date, setDate] = useState('');
  const save = () => {
    if (ctx.apply(addStockValue(ctx.content, value, invest, date, ctx.now))) {
      haptics.success();
      onDone();
    } else haptics.error();
  };
  return (
    <>
      <TextField
        label="Current value"
        value={value}
        onChangeText={setValue}
        keyboardType="decimal-pad"
        autoFocus
      />
      <TextField
        label="Invested this period"
        value={invest}
        onChangeText={setInvest}
        keyboardType="decimal-pad"
        placeholder="0"
      />
      <TextField
        label="Date (YYYY-MM-DD)"
        value={date}
        onChangeText={setDate}
        placeholder="Today"
        autoCapitalize="none"
      />
      <FormButtons
        saveLabel="Save value"
        onSave={save}
        onCancel={onDone}
        disabled={!value.trim()}
      />
    </>
  );
}

export function Stocks({ view, ctx }: { view: StocksView | null; ctx: Ctx }) {
  const [period, setPeriod] = useState<StockPeriod>('monthly');
  const [chart, setChart] = useState<StockChart>('bars');
  const [all, setAll] = useState(false);
  if (!view) {
    return <EmptyLine>No stock data.</EmptyLine>;
  }
  const up = view.profit >= 0;
  const points = view.periods[period];
  const forecast = view.forecasts[period];
  const newest = periodRows(points);
  const shown = all ? newest : newest.slice(0, 6);
  return (
    <>
      <View style={{ gap: 2 }}>
        <Text
          variant="caption2"
          tone="secondary"
          weight="600"
          style={{ textTransform: 'uppercase' }}
        >
          Value
        </Text>
        <Text variant="largeTitle" mono style={{ fontVariant: ['tabular-nums'] }}>
          {num(view.latestValue)}
        </Text>
        <Text
          variant="subheadline"
          mono
          tone={up ? 'success' : 'danger'}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {`${up ? '▲' : '▼'} ${signed(view.profit)} (${signed(view.profitPct, 1)}%)`}
        </Text>
      </View>
      <StatRow>
        <Stat label="Invested" value={num(view.invested)} />
        <Stat label="Profit" value={signed(view.profit)} tone={up ? 'success' : 'danger'} />
        {view.changeVsPrev !== null ? (
          <Stat
            label="Vs last"
            value={signed(view.changeVsPrev)}
            tone={view.changeVsPrev >= 0 ? 'success' : 'danger'}
          />
        ) : null}
        <Stat label="All-time high" value={num(view.allTimeHigh)} />
        <Stat label="Below peak" value={`${num(Math.abs(view.drawdownPct), 1)}%`} />
        {view.cagr !== null ? <Stat label="CAGR" value={`${signed(view.cagr, 1)}%`} /> : null}
        {forecast ? (
          <Stat
            label={`Avg ${period.replace('ly', '')} growth`}
            value={`${signedShort(avgChangeAbs(points, period))} · ${signed(forecast.avgGrowthPct, 1)}%`}
            tone={forecast.avgGrowthPct >= 0 ? 'success' : 'danger'}
          />
        ) : null}
        {forecast?.yearEndValue != null ? (
          <Stat
            label={`Projected year-end`}
            value={num(forecast.yearEndValue, 0)}
            unit={
              forecast.yearEndProfit !== null
                ? `profit ${num(forecast.yearEndProfit, 0)}`
                : undefined
            }
            tone={forecast.yearEndValue >= view.latestValue ? 'success' : 'danger'}
          />
        ) : null}
      </StatRow>
      <SegmentedControl
        options={PERIODS}
        value={period}
        onChange={setPeriod}
        testID="stocks-period"
      />
      <SegmentedControl options={CHARTS} value={chart} onChange={setChart} testID="stocks-chart" />
      <Charts view={view} period={period} chart={chart} now={ctx.now} />
      {chart === 'bars' ? (
        <>
          <PeriodList rows={shown} period={period} />
          {newest.length > 6 ? (
            <Button
              variant="plain"
              label={all ? 'Show less' : `Show all ${newest.length}`}
              onPress={() => setAll(!all)}
            />
          ) : null}
        </>
      ) : null}
    </>
  );
}
