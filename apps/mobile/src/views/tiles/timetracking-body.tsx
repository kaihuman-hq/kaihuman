import { useState } from 'react';
import { View } from 'react-native';
import {
  addBreak,
  averageMinutes,
  BREAK_MINUTES,
  clockIn,
  clockOut,
  formatElapsed,
  type TimerView,
  timeHistoryView,
} from '../../components/widgets/tile-controllers.js';
import { useTheme } from '../../theme/theme.js';
import { Button, haptics, SegmentedControl, Text } from '../../ui/index.js';
import type { Ctx } from './bodies.js';
import { ListHeader } from './list-header.js';
import { EmptyLine, Stat, StatRow } from './parts.js';
import { Charts } from './timetracking-charts.js';

export const hours = (m: number): string => {
  const r = Math.round(m);
  return r >= 60 ? `${Math.floor(r / 60)}h ${r % 60}m` : `${r} min`;
};

type HistoryMode = 'days' | 'weeks';

const signedHours = (m: number): string => {
  const r = Math.round(m);
  if (Math.abs(r) < 5) return '±0';
  return `${r > 0 ? '+' : '−'}${hours(Math.abs(r))}`;
};

/**
 * One day or week: its name, a thin bar scaled to the longest shown with a tick at the
 * average, the hours, and the difference from the average. Neutral ink: more hours is
 * neither good nor bad.
 */
function TimeLine({
  title,
  spoken,
  minutes,
  max,
  average,
  current,
}: {
  title: string;
  /** Read out in place of `title`, which may only say "Today". */
  spoken: string;
  minutes: number;
  max: number;
  average: number;
  current: boolean;
}) {
  const { colors, spacing } = useTheme();
  const pct = (v: number) => `${Math.max(0, Math.min(1, v / max)) * 100}%` as const;
  return (
    <View
      accessible
      testID="time-line"
      accessibilityLabel={`${spoken}, ${hours(minutes)}${average > 0 && !current && minutes > 0 ? `, ${signedHours(minutes - average)} against the average` : ''}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 28 }}
    >
      <Text
        variant="subheadline"
        weight={current ? '600' : '400'}
        numberOfLines={1}
        style={{ width: 92 }}
      >
        {title}
      </Text>
      <View style={{ flex: 1, height: 10, justifyContent: 'center' }}>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.fill }}>
          <View
            style={{
              width: pct(minutes),
              height: 6,
              borderRadius: 3,
              backgroundColor: colors.accent,
              opacity: current ? 0.55 : 1,
            }}
          />
        </View>
        {average > 0 ? (
          <View
            style={{
              position: 'absolute',
              left: pct(average),
              width: 2,
              height: 10,
              marginLeft: -1,
              borderRadius: 1,
              backgroundColor: colors.label,
            }}
          />
        ) : null}
      </View>
      <Text
        variant="footnote"
        mono
        style={{ width: 64, textAlign: 'right', fontVariant: ['tabular-nums'] }}
      >
        {hours(minutes)}
      </Text>
      <Text
        variant="footnote"
        mono
        tone="tertiary"
        style={{ width: 64, textAlign: 'right', fontVariant: ['tabular-nums'] }}
      >
        {current
          ? 'so far'
          : minutes === 0
            ? '–'
            : average > 0
              ? signedHours(minutes - average)
              : ''}
      </Text>
    </View>
  );
}

function AverageNote({ what, minutes }: { what: string; minutes: number }) {
  return (
    <Text variant="caption1" tone="secondary" style={{ marginTop: 4 }}>
      {`Tick: average of ${what}, ${hours(minutes)}`}
    </Text>
  );
}

const shortDay = (date: string): string => {
  const [y, m, d] = date.split('-').map(Number);
  const at = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  return `${at.toLocaleDateString('en-US', { weekday: 'short' })} ${d} ${at.toLocaleDateString('en-US', { month: 'short' })}`;
};

export function Timer({ view, ctx }: { view: TimerView; ctx: Ctx }) {
  const [mode, setMode] = useState<HistoryMode>('days');
  const running = view.state === 'running';
  const history = timeHistoryView(ctx.content, ctx.now);
  const weekMax = Math.max(1, ...history.weeks.map((w) => w.minutes));
  const dayMax = Math.max(1, ...history.days.map((d) => d.minutes));
  const dayAverage = averageMinutes(history.days);
  const weekAverage = averageMinutes(history.weeks);

  return (
    <>
      <View style={{ gap: 2 }}>
        <Text variant="largeTitle" mono style={{ fontVariant: ['tabular-nums'] }}>
          {running ? formatElapsed(view.elapsedSeconds) : '0:00:00'}
        </Text>
        <Text variant="subheadline" tone="secondary">
          {running ? `Running since ${view.since}` : 'Not running'}
        </Text>
      </View>
      <StatRow>
        <Stat label="Today" value={hours(view.todayMinutes)} />
        <Stat label="This week" value={hours(history.weekMinutes)} />
      </StatRow>
      <Button
        fullWidth
        variant={running ? 'tinted' : 'filled'}
        label={running ? 'Clock out' : 'Clock in'}
        onPress={() => {
          if (ctx.apply(running ? clockOut(ctx.content, ctx.now) : clockIn(ctx.content, ctx.now))) {
            haptics.medium();
          }
        }}
      />
      <View style={{ gap: 8 }}>
        <Text variant="footnote" tone="secondary">
          Add a break to today
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {BREAK_MINUTES.map((min) => (
            <View key={min} style={{ flex: 1 }}>
              <Button
                fullWidth
                variant="outlined"
                size="medium"
                label={`+${min < 60 ? `${min}m` : `${min / 60}h`}`}
                accessibilityLabel={`Add a ${min} minute break`}
                onPress={() => {
                  if (ctx.apply(addBreak(ctx.content, min, ctx.now))) haptics.success();
                  else haptics.error();
                }}
              />
            </View>
          ))}
        </View>
      </View>
      <SegmentedControl
        options={[
          { value: 'days', label: 'Days' },
          { value: 'weeks', label: 'Weeks' },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode === 'days' ? (
        history.days.length === 0 ? (
          <EmptyLine>No tracked time in the last 14 days.</EmptyLine>
        ) : (
          <View testID="time-days" style={{ gap: 6 }}>
            <ListHeader left="Last 14 days" right={dayAverage > 0 ? 'vs average' : undefined} />
            {history.days.map((d) => (
              <TimeLine
                key={d.date}
                title={d.isToday ? 'Today' : shortDay(d.date)}
                spoken={shortDay(d.date)}
                minutes={d.minutes}
                max={dayMax}
                average={dayAverage}
                current={d.isToday}
              />
            ))}
            {dayAverage > 0 ? <AverageNote what="finished days" minutes={dayAverage} /> : null}
          </View>
        )
      ) : (
        <View testID="time-weeks" style={{ gap: 6 }}>
          <ListHeader left="Weeks starting" right={weekAverage > 0 ? 'vs average' : undefined} />
          {history.weeks
            .slice()
            .reverse()
            .map((w) => (
              <TimeLine
                key={w.start}
                title={w.isCurrent ? 'This week' : shortDay(w.start).slice(4)}
                spoken={`Week of ${shortDay(w.start).slice(4)}`}
                minutes={w.minutes}
                max={weekMax}
                average={weekAverage}
                current={w.isCurrent}
              />
            ))}
          {weekAverage > 0 ? <AverageNote what="finished weeks" minutes={weekAverage} /> : null}
        </View>
      )}
      <Charts content={ctx.content} />
    </>
  );
}
