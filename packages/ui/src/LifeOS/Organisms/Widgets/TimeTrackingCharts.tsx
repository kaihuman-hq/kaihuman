import { getChartData, parseTimeTracking, type TimeTrackingData } from '@kaihuman/formats';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Segmented } from '../../Atoms/Segmented';

interface TimeTrackingChartsProps {
  data: string | TimeTrackingData;
}

// Simple useResizeObserver hook
const useResizeObserver = (ref: any) => {
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver((entries) => {
      if (!entries[0]) return;
      const { width, height } = entries[0].contentRect;
      setDimensions({ width, height });
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);
  return dimensions;
};

// --- Native SVG Components ---

const NativeLineChart = ({ data, width, height, colors }: any) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  if (!width || !height || data.length === 0) return null;

  const padding = { top: 10, right: 10, bottom: 20, left: 30 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  const maxHours = Math.max(...data.map((d: any) => Math.max(d.workHours, d.breakHours)), 1);

  // Scales
  const getX = (index: number) => {
    if (data.length <= 1) return padding.left + chartWidth / 2;
    return padding.left + (index / (data.length - 1)) * chartWidth;
  };

  const getY = (val: number) => padding.top + chartHeight - (val / maxHours) * chartHeight;

  // Path Generators
  const createPath = (key: string) => {
    if (data.length <= 1) {
      // For single point, just draw a small line or invalid path?
      // Better to draw nothing for line, but dots will show.
      return `M ${getX(0)} ${getY(data[0][key])}`;
    }
    return data
      .map((d: any, i: number) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(d[key])}`)
      .join(' ');
  };

  const handleMouseMove = (e: any) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left - padding.left;
    const count = data.length;
    let index = 0;
    if (count > 1) {
      index = Math.min(Math.max(Math.round((x / chartWidth) * (count - 1)), 0), count - 1);
    }
    setHoveredIndex(index);
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: chart interaction div
    <div className="relative w-full h-full" onMouseLeave={() => setHoveredIndex(null)}>
      <svg
        width={width}
        height={height}
        onMouseMove={handleMouseMove}
        role="img"
        aria-label="Line chart"
      >
        {/* Grid */}
        {Array.from({ length: 5 }).map((_, i) => {
          const y = padding.top + (chartHeight / 4) * i;
          return (
            <line
              key={y}
              x1={padding.left}
              y1={y}
              x2={width - padding.right}
              y2={y}
              stroke={colors.border}
              strokeOpacity={0.5}
              strokeDasharray="3 3"
            />
          );
        })}

        {/* Y Axis Labels */}
        {Array.from({ length: 5 }).map((_, i) => {
          const val = maxHours - (maxHours / 4) * i;
          const y = padding.top + (chartHeight / 4) * i;
          return (
            <text
              key={val}
              x={padding.left - 6}
              y={y + 3}
              textAnchor="end"
              fill={colors.muted}
              className="text-k-meta tabular-nums"
            >
              {val.toFixed(0)}
            </text>
          );
        })}

        {/* X Axis First/Last Labels */}
        <text
          x={padding.left}
          y={height - 5}
          fill={colors.muted}
          className="text-k-meta tabular-nums"
        >
          {data[0].date}
        </text>
        {data.length > 1 && (
          <text
            x={width - padding.right}
            y={height - 5}
            textAnchor="end"
            fill={colors.muted}
            className="text-k-meta tabular-nums"
          >
            {data[data.length - 1].date}
          </text>
        )}

        {/* Lines */}
        <path
          d={createPath('breakHours')}
          fill="none"
          stroke={colors.muted}
          strokeWidth="2"
          strokeDasharray="4 4"
        />
        <path d={createPath('workHours')} fill="none" stroke={colors.accent} strokeWidth="2" />

        {/* Hover Highlight */}
        {hoveredIndex !== null && (
          <line
            x1={getX(hoveredIndex)}
            y1={padding.top}
            x2={getX(hoveredIndex)}
            y2={height - padding.bottom}
            stroke={colors.border}
            strokeWidth="1"
          />
        )}

        {hoveredIndex !== null && (
          <>
            <circle
              cx={getX(hoveredIndex)}
              cy={getY(data[hoveredIndex].workHours)}
              r="4"
              fill={colors.bg}
              stroke={colors.accent}
              strokeWidth="2"
            />
            <circle
              cx={getX(hoveredIndex)}
              cy={getY(data[hoveredIndex].breakHours)}
              r="4"
              fill={colors.bg}
              stroke={colors.muted}
              strokeWidth="2"
            />
          </>
        )}
      </svg>

      {/* Tooltip */}
      {hoveredIndex !== null && (
        <div
          className="absolute pointer-events-none bg-[var(--k-card)] border border-[var(--k-line2)] p-2 rounded-[12px] shadow-[var(--k-shadow-card)] z-10"
          style={{
            left: Math.min(getX(hoveredIndex) + 10, width - 150), // Prevent overflow right
            top: 10,
          }}
        >
          <p className="text-k-meta text-[var(--k-mut)] mb-1">{data[hoveredIndex].date}</p>
          <p className="text-k-meta tabular-nums" style={{ color: colors.accent }}>
            Work: {data[hoveredIndex].workHours}h
          </p>
          <p className="text-k-meta tabular-nums" style={{ color: colors.muted }}>
            Breaks: {data[hoveredIndex].breakHours}h
          </p>
        </div>
      )}
    </div>
  );
};

const NativeBarChart = ({ data, width, height, colors }: any) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  if (!width || !height || data.length === 0) return null;

  const padding = { top: 10, right: 10, bottom: 20, left: 30 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const maxHours = Math.max(...data.map((d: any) => d.hours), 1);
  const barWidth = (chartWidth / data.length) * 0.8;
  const gap = (chartWidth / data.length) * 0.2;

  const getX = (index: number) => padding.left + index * (chartWidth / data.length) + gap / 2;
  const getY = (val: number) => padding.top + chartHeight - (val / maxHours) * chartHeight;
  const getH = (val: number) => (val / maxHours) * chartHeight;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: chart interaction div
    <div className="relative w-full h-full" onMouseLeave={() => setHoveredIndex(null)}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label="Bar chart"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left - padding.left;
          const index = Math.floor(x / (chartWidth / data.length));
          if (index >= 0 && index < data.length) setHoveredIndex(index);
        }}
      >
        {/* Grid */}
        {Array.from({ length: 5 }).map((_, i) => {
          const y = padding.top + (chartHeight / 4) * i;
          return (
            <line
              key={y}
              x1={padding.left}
              y1={y}
              x2={width - padding.right}
              y2={y}
              stroke={colors.border}
              strokeOpacity={0.5}
              strokeDasharray="3 3"
            />
          );
        })}

        {/* Y Axis */}
        {Array.from({ length: 5 }).map((_, i) => {
          const val = maxHours - (maxHours / 4) * i;
          const y = padding.top + (chartHeight / 4) * i;
          return (
            <text
              key={val}
              x={padding.left - 6}
              y={y + 3}
              textAnchor="end"
              fill={colors.muted}
              className="text-k-meta tabular-nums"
            >
              {val.toFixed(0)}
            </text>
          );
        })}

        {/* X Axis Labels (Every 5th or first/last if too many) */}
        {data.map((d: any, i: number) => {
          // Simple thinning logic
          if (data.length > 10 && i % Math.ceil(data.length / 5) !== 0) return null;
          return (
            <text
              key={d.week || d.month}
              x={getX(i) + barWidth / 2}
              y={height - 5}
              textAnchor="middle"
              fill={colors.muted}
              className="text-k-meta tabular-nums"
            >
              {d.week || d.month}
            </text>
          );
        })}

        {/* Bars */}
        {data.map((d: any, i: number) => (
          <rect
            rx={3}
            key={d.week || d.month}
            x={getX(i)}
            y={getY(d.hours)}
            width={barWidth}
            height={getH(d.hours)}
            fill="var(--k-fg2)"
            opacity={hoveredIndex === i ? 0.8 : 1}
          />
        ))}
      </svg>

      {/* Tooltip */}
      {hoveredIndex !== null && data[hoveredIndex] && (
        <div
          className="absolute pointer-events-none bg-[var(--k-card)] border border-[var(--k-line2)] p-2 rounded-[12px] shadow-[var(--k-shadow-card)] z-10"
          style={{
            left: Math.min(getX(hoveredIndex) + barWidth + 10, width - 150),
            top: getY(data[hoveredIndex].hours),
          }}
        >
          <p className="text-k-meta text-[var(--k-mut)] mb-1">
            {data[hoveredIndex].week || data[hoveredIndex].month}
          </p>
          <p className="text-k-meta tabular-nums" style={{ color: colors.accent }}>
            {data[hoveredIndex].hours}h
          </p>
        </div>
      )}
    </div>
  );
};

// --- Main Component ---

export const TimeTrackingCharts = ({ data }: TimeTrackingChartsProps) => {
  const parsedData = useMemo(() => {
    return typeof data === 'string' ? parseTimeTracking(data) : data;
  }, [data]);

  const chartData = useMemo(() => getChartData(parsedData), [parsedData]);
  const [view, setView] = useState<'DAILY' | 'AGGREGATED'>('DAILY');
  const [aggregation, setAggregation] = useState<'WEEKLY' | 'MONTHLY'>('WEEKLY');

  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height } = useResizeObserver(containerRef);

  const COLORS = {
    accent: 'var(--k-fg)',
    muted: 'var(--k-mut)',
    border: 'var(--k-line2)',
    bg: 'var(--k-card)',
  };

  return (
    <div className="flex flex-col h-full w-full">
      <div className="flex items-center justify-between mb-4 shrink-0">
        <h2 className="text-k-title text-[var(--k-fg)]">Analytics</h2>
        <div className="flex gap-2">
          <Segmented
            label="Chart view"
            value={view}
            onChange={setView}
            options={[
              { value: 'DAILY', label: 'Daily' },
              { value: 'AGGREGATED', label: 'Aggregated' },
            ]}
          />
          {view === 'AGGREGATED' && (
            <Segmented
              label="Aggregation"
              value={aggregation}
              onChange={setAggregation}
              options={[
                { value: 'WEEKLY', label: 'Week' },
                { value: 'MONTHLY', label: 'Month' },
              ]}
            />
          )}
        </div>
      </div>

      <div className="flex-1 w-full min-h-[200px] relative" ref={containerRef}>
        <div className="absolute inset-0 pb-8">
          {view === 'DAILY' ? (
            <NativeLineChart
              data={chartData.daily}
              width={width}
              height={height - 32} // adjust for footer padding roughly
              colors={COLORS}
            />
          ) : (
            <NativeBarChart
              data={aggregation === 'WEEKLY' ? chartData.weekly : chartData.monthly}
              width={width}
              height={height - 32}
              colors={COLORS}
            />
          )}
        </div>
      </div>

      <div className="h-8 border-t border-[var(--k-line2)] flex items-center justify-end gap-4 shrink-0 text-k-meta text-[var(--k-mut)]">
        <div className="flex items-center gap-2">
          <div className="w-3 h-0.5 bg-[var(--k-fg)]" />
          <span>Work hours</span>
        </div>
        {view === 'DAILY' && (
          <div className="flex items-center gap-2">
            <div className="w-3 border-t-2 border-dashed border-[var(--k-mut)]" />
            <span>Breaks</span>
          </div>
        )}
      </div>
    </div>
  );
};
