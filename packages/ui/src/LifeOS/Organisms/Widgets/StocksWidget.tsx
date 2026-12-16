import { useState } from 'preact/hooks';
import { cn } from '../../../utils';
import { Button } from '../../Atoms/Button';
import { Segmented } from '../../Atoms/Segmented';
import { MonoLabel, MonoText } from '../../Atoms/Typography';
import {
  addEntry,
  aggregateByPeriod,
  buildPeriodForecast,
  type ForecastPoint,
  getStats,
  type PeriodPoint,
  parseStocks,
  projectYearEnd,
  type StockPeriod,
} from './StocksLogic';

export interface StocksWidgetProps {
  content: string;
  mode: 'SMALL' | 'FOCUS' | 'ADD';
  onChange?: (newContent: string) => void;
}

// ─── Shared helpers ───────────────────────────────────────────────────────────

const fmtNum = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v)));
const fmtPct = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;

// ─── Sparkline (SMALL mode) ───────────────────────────────────────────────────

const Sparkline = ({
  values,
  width,
  height,
}: {
  values: number[];
  width: number;
  height: number;
}) => {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const step = width / (values.length - 1);
  const pts = values
    .map((v, i) => `${i * step},${height - ((v - min) / range) * height}`)
    .join(' ');
  return (
    <svg width={width} height={height} aria-hidden="true">
      <polyline points={pts} fill="none" stroke="var(--k-fg2)" strokeWidth="1.5" />
    </svg>
  );
};

// ─── Combined Historical + Forecast line chart ────────────────────────────────

interface ForecastChartProps {
  historical: PeriodPoint[];
  forecast: ForecastPoint[];
  width: number;
  height: number;
  period: StockPeriod;
}

const ForecastChart = ({ historical, forecast, width, height, period }: ForecastChartProps) => {
  const seq = (i: number) =>
    `${period === 'weekly' ? 'W' : period === 'monthly' ? 'M' : 'Y'}${i + 1}`;
  const [hoveredIdx, setHoveredIdx] = useState<{ idx: number; isForecast: boolean } | null>(null);

  const allValues = [...historical.map((p) => p.value), ...forecast.map((p) => p.value)];
  if (allValues.length < 2) return null;

  const pad = { top: 12, right: 12, bottom: 28, left: 44 };
  const cw = width - pad.left - pad.right;
  const ch = height - pad.top - pad.bottom;
  const total = historical.length + forecast.length;

  const minV = Math.min(...allValues);
  const maxV = Math.max(...allValues) * 1.05;
  const range = maxV - minV || 1;

  const toX = (i: number) => pad.left + (i / (total - 1)) * cw;
  const toY = (v: number) => pad.top + ch - ((v - minV) / range) * ch;

  const yTicks = 4;
  const formatAxis = (v: number) =>
    v >= 1_000_000
      ? `${(v / 1_000_000).toFixed(1)}M`
      : v >= 1000
        ? `${(v / 1000).toFixed(0)}k`
        : String(Math.round(v));
  const labelStep = Math.max(Math.ceil(total / 10), 1);

  // Build SVG path for historical line
  const histPath = historical
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(p.value).toFixed(1)}`)
    .join(' ');

  // Build SVG path for forecast line (starts where historical ends)
  const forecastPath = forecast
    .map((p, i) => {
      const xi = historical.length - 1 + i;
      return `${xi === historical.length - 1 ? 'M' : 'L'}${toX(xi).toFixed(1)},${toY(p.value).toFixed(1)}`;
    })
    .join(' ');

  // Divider X position
  const dividerX = historical.length > 0 ? toX(historical.length - 1) : null;

  // Hover tooltip data
  const hovered = hoveredIdx
    ? hoveredIdx.isForecast
      ? forecast[hoveredIdx.idx]
      : historical[hoveredIdx.idx]
    : null;
  const hoveredX = hoveredIdx
    ? toX(hoveredIdx.isForecast ? historical.length - 1 + hoveredIdx.idx : hoveredIdx.idx)
    : null;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: chart hover tracking
    <div className="relative" onMouseLeave={() => setHoveredIdx(null)}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label="forecast chart"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left - pad.left;
          const rawIdx = Math.round((x / cw) * (total - 1));
          const idx = Math.max(0, Math.min(total - 1, rawIdx));
          if (idx < historical.length) {
            setHoveredIdx({ idx, isForecast: false });
          } else {
            setHoveredIdx({ idx: idx - (historical.length - 1), isForecast: true });
          }
        }}
      >
        {/* Y grid */}
        {Array.from({ length: yTicks + 1 }).map((_, i) => {
          const v = minV + (range / yTicks) * (yTicks - i);
          const y = toY(v);
          return (
            <g key={`yt-${Math.round(v)}`}>
              <line
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                stroke="var(--k-edge)"
                strokeOpacity={0.4}
                strokeDasharray="3 3"
              />
              <text
                x={pad.left - 4}
                y={y + 3}
                textAnchor="end"
                fill="var(--k-mut)"
                fontSize="8"
                fontFamily="monospace"
              >
                {formatAxis(v)}
              </text>
            </g>
          );
        })}

        {/* X labels */}
        {[...historical, ...forecast].map((p, i) => {
          if (i % labelStep !== 0 && i !== total - 1) return null;
          const isForecast = i >= historical.length;
          return (
            <text
              key={`xl-${p.relativeLabel}`}
              x={toX(i)}
              y={height - 6}
              textAnchor="middle"
              fill={isForecast ? 'var(--k-mut)' : 'var(--k-mut)'}
              fontSize="8"
              fontFamily="monospace"
              opacity={isForecast ? 0.8 : 1}
            >
              {seq(i)}
            </text>
          );
        })}

        {/* Historical line */}
        <path d={histPath} fill="none" stroke="var(--k-fg2)" strokeWidth="1.5" />

        {/* Forecast line — dashed amber */}
        {forecast.length > 0 && (
          <path
            d={forecastPath}
            fill="none"
            stroke="var(--k-mut)"
            strokeWidth="1.5"
            strokeDasharray="5 3"
          />
        )}

        {/* Divider: today boundary */}
        {dividerX !== null && forecast.length > 0 && (
          <line
            x1={dividerX}
            y1={pad.top}
            x2={dividerX}
            y2={height - pad.bottom}
            stroke="var(--k-mut)"
            strokeDasharray="3 3"
            strokeOpacity={0.5}
          />
        )}

        {/* Hover marker */}
        {hoveredX !== null && hovered && (
          <line
            x1={hoveredX}
            y1={pad.top}
            x2={hoveredX}
            y2={height - pad.bottom}
            stroke="var(--k-fg)"
            strokeOpacity={0.3}
          />
        )}
      </svg>

      {/* Tooltip */}
      {hovered && hoveredX !== null && hoveredIdx !== null && (
        <div
          className="absolute pointer-events-none z-10 border border-[var(--k-edge)] bg-[var(--k-pane)] p-2 text-k-chip"
          style={{
            left: Math.min(hoveredX + 8, width - 120),
            top: pad.top,
          }}
        >
          <p className="text-[var(--k-mut)] mb-0.5">
            {seq(hoveredIdx.isForecast ? historical.length - 1 + hoveredIdx.idx : hoveredIdx.idx)}
          </p>
          <p
            className={cn(
              'mb-1',
              hoveredIdx.isForecast ? 'text-[var(--k-mut)]' : 'text-[var(--k-fg)]',
            )}
          >
            {hovered.relativeLabel}
            {hoveredIdx.isForecast ? ' (forecast)' : ''}
          </p>
          <p className="text-[var(--k-fg2)]">{fmtNum(hovered.value)}</p>
          {'invest' in hovered && (hovered as PeriodPoint).invest > 0 && (
            <p className="text-[var(--k-mut)]">invest: {fmtNum((hovered as PeriodPoint).invest)}</p>
          )}
        </div>
      )}

      {/* Legend */}
      {forecast.length > 0 && (
        <div className="flex gap-4 mt-2 text-k-chip text-[var(--k-mut)]">
          <span className="flex items-center gap-1">
            <span
              className="w-5 h-px inline-block"
              style={{ background: 'var(--k-fg2)', display: 'inline-block', height: '2px' }}
            />
            Historical
          </span>
          <span className="flex items-center gap-1">
            <span className="w-5 inline-block border-t-2 border-[var(--k-mut)] border-dashed" />
            Forecast
          </span>
        </div>
      )}
    </div>
  );
};

// ─── Grouped bar chart ────────────────────────────────────────────────────────

interface GroupedBarChartProps {
  points: PeriodPoint[];
  width: number;
  height: number;
  period: StockPeriod;
}

const GroupedBarChart = ({ points, width, height, period }: GroupedBarChartProps) => {
  const seq = (i: number) =>
    `${period === 'weekly' ? 'W' : period === 'monthly' ? 'M' : 'Y'}${i + 1}`;
  const [hovered, setHovered] = useState<number | null>(null);

  if (points.length === 0) return null;

  const pad = { top: 10, right: 8, bottom: 24, left: 40 };
  const cw = width - pad.left - pad.right;
  const ch = height - pad.top - pad.bottom;

  const maxVal = Math.max(...points.flatMap((p) => [p.value, p.invest]), 1);
  const groupW = cw / points.length;
  const barW = Math.max((groupW * 0.8) / 3, 2);
  const gap = barW * 0.2;

  const yTicks = 4;
  const formatNum = (v: number) =>
    v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(Math.round(v));
  const labelStep = Math.max(Math.ceil(points.length / 10), 1);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: chart hover tracking
    <div className="relative" onMouseLeave={() => setHovered(null)}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label="grouped bar chart"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left - pad.left;
          const idx = Math.floor((x / cw) * points.length);
          setHovered(idx >= 0 && idx < points.length ? idx : null);
        }}
      >
        {Array.from({ length: yTicks + 1 }).map((_, i) => {
          const y = pad.top + (ch / yTicks) * i;
          const val = maxVal - (maxVal / yTicks) * i;
          return (
            <g key={`ytick-${val}`}>
              <line
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                stroke="var(--k-edge)"
                strokeOpacity={0.5}
                strokeDasharray="3 3"
              />
              {i < yTicks && (
                <text
                  x={pad.left - 4}
                  y={y + 3}
                  textAnchor="end"
                  fill="var(--k-mut)"
                  fontSize="8"
                  fontFamily="monospace"
                >
                  {formatNum(val)}
                </text>
              )}
            </g>
          );
        })}

        {points.map((p, i) => {
          const groupX = pad.left + i * groupW + (groupW - barW * 3 - gap * 2) / 2;
          const valueH = (p.value / maxVal) * ch;
          const investH = (p.invest / maxVal) * ch;
          const profitH = p.profit > 0 ? (p.profit / maxVal) * ch : 0;
          const opacity = hovered !== null && hovered !== i ? 0.3 : 1;

          return (
            <g key={p.label} opacity={opacity}>
              <rect
                x={groupX}
                y={pad.top + ch - investH}
                width={barW}
                height={investH}
                fill="var(--k-mut)"
                opacity={0.6}
              />
              <rect
                x={groupX + barW + gap}
                y={pad.top + ch - valueH}
                width={barW}
                height={valueH}
                fill="var(--k-fg2)"
              />
              <rect
                x={groupX + barW * 2 + gap * 2}
                y={pad.top + ch - profitH}
                width={barW}
                height={profitH}
                fill={p.profit >= 0 ? 'var(--k-fg2)' : 'var(--k-mut)'}
              />
              {(i % labelStep === 0 || i === points.length - 1) && (
                <text
                  x={groupX + (barW * 3 + gap * 2) / 2}
                  y={height - 6}
                  textAnchor="middle"
                  fill="var(--k-mut)"
                  fontSize="8"
                  fontFamily="monospace"
                >
                  {seq(i)}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {hovered !== null && points[hovered] && (
        <div
          className="absolute pointer-events-none z-10 border border-[var(--k-edge)] bg-[var(--k-pane)] p-2 text-k-chip"
          style={{
            left: Math.min(pad.left + hovered * groupW + groupW, width - 120),
            top: pad.top,
          }}
        >
          <p className="text-[var(--k-mut)] mb-0.5">{seq(hovered)}</p>
          <p className="text-[var(--k-fg)] mb-1">{points[hovered]?.relativeLabel}</p>
          <p className="text-[var(--k-mut)]">Invest: {fmtNum(points[hovered]?.invest ?? 0)}</p>
          <p className="text-[var(--k-fg2)]">Value: {fmtNum(points[hovered]?.value ?? 0)}</p>
          <p
            className={cn(
              '',
              (points[hovered]?.profit ?? 0) >= 0 ? 'text-[var(--k-fg)]' : 'text-[var(--k-bad)]',
            )}
          >
            Profit: {fmtNum(points[hovered]?.profit ?? 0)}
          </p>
        </div>
      )}
    </div>
  );
};

// ─── Period change chart ──────────────────────────────────────────────────────

interface ChangeChartProps {
  points: PeriodPoint[];
  width: number;
  height: number;
  period: StockPeriod;
}

const ChangeChart = ({ points, width, height, period }: ChangeChartProps) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (points.length < 2) return null;

  const seq = (i: number) =>
    `${period === 'weekly' ? 'W' : period === 'monthly' ? 'M' : 'Y'}${i + 1}`;

  const pad = { top: 10, right: 8, bottom: 24, left: 40 };
  const cw = width - pad.left - pad.right;
  const ch = height - pad.top - pad.bottom;

  const pctValues = points.map((p) => p.profitPct ?? 0);
  const minP = Math.min(...pctValues);
  const maxP = Math.max(...pctValues);
  const range = maxP - minP || 1;
  const mid = ch * (maxP / range);

  const step = cw / (points.length - 1);
  const toY = (v: number) => pad.top + ch - ((v - minP) / range) * ch;
  const ptsPath = pctValues
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${pad.left + i * step} ${toY(v)}`)
    .join(' ');
  const labelStep = Math.max(Math.ceil(points.length / 10), 1);

  const hoveredPoint = hoveredIdx !== null ? points[hoveredIdx] : null;
  const hoveredX = hoveredIdx !== null ? pad.left + hoveredIdx * step : null;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: chart hover tracking
    <div className="relative" onMouseLeave={() => setHoveredIdx(null)}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label="change chart"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left - pad.left;
          const idx = Math.max(0, Math.min(points.length - 1, Math.round(x / step)));
          setHoveredIdx(idx);
        }}
      >
        <line
          x1={pad.left}
          y1={pad.top + mid}
          x2={width - pad.right}
          y2={pad.top + mid}
          stroke="var(--k-edge)"
          strokeDasharray="3 3"
        />
        <path d={ptsPath} fill="none" stroke="var(--k-fg2)" strokeWidth="1.5" />
        {points.map((p, i) => (
          <circle
            key={p.relativeLabel}
            cx={pad.left + i * step}
            cy={toY(p.profitPct ?? 0)}
            r={hoveredIdx === i ? 3.5 : 2}
            fill={(p.profitPct ?? 0) >= 0 ? 'var(--k-fg2)' : 'var(--k-mut)'}
          />
        ))}
        {points.map((p, i) => {
          if (i % labelStep !== 0 && i !== points.length - 1) return null;
          return (
            <text
              key={`xl-${p.relativeLabel}`}
              x={pad.left + i * step}
              y={height - 6}
              textAnchor="middle"
              fill="var(--k-mut)"
              fontSize="8"
              fontFamily="monospace"
            >
              {seq(i)}
            </text>
          );
        })}
        <text
          x={pad.left - 4}
          y={pad.top + mid + 3}
          textAnchor="end"
          fill="var(--k-mut)"
          fontSize="8"
          fontFamily="monospace"
        >
          0%
        </text>
        {/* Hover marker */}
        {hoveredX !== null && (
          <line
            x1={hoveredX}
            y1={pad.top}
            x2={hoveredX}
            y2={height - pad.bottom}
            stroke="var(--k-fg)"
            strokeOpacity={0.3}
          />
        )}
      </svg>

      {/* Tooltip */}
      {hoveredPoint != null && hoveredIdx !== null && hoveredX !== null && (
        <div
          className="absolute pointer-events-none z-10 border border-[var(--k-edge)] bg-[var(--k-pane)] p-2 text-k-chip"
          style={{
            left: Math.min(hoveredX + 8, width - 110),
            top: pad.top,
          }}
        >
          <p className="text-[var(--k-mut)] mb-0.5">{seq(hoveredIdx)}</p>
          <p className="text-[var(--k-fg)] mb-1">{hoveredPoint.relativeLabel}</p>
          <p
            className={cn(
              'text-k-row',
              (hoveredPoint.profitPct ?? 0) >= 0 ? 'text-[var(--k-fg)]' : 'text-[var(--k-bad)]',
            )}
          >
            {fmtPct(hoveredPoint.profitPct ?? 0)}
          </p>
        </div>
      )}
    </div>
  );
};

// ─── Overview Table ───────────────────────────────────────────────────────────

const PAGE_SIZE = 10;

const OverviewTable = ({ points, period }: { points: PeriodPoint[]; period: StockPeriod }) => {
  const [page, setPage] = useState(0);

  const seq = (i: number) =>
    `${period === 'weekly' ? 'W' : period === 'monthly' ? 'M' : 'Y'}${i + 1}`;

  // Build rows: most recent first, with profit diff vs chronological previous
  const rows = [...points]
    .map((p, chronIdx) => ({
      ...p,
      chronIdx,
      profitDiff: chronIdx > 0 ? p.profit - (points[chronIdx - 1]?.profit ?? 0) : null,
    }))
    .reverse();

  const totalPages = Math.ceil(rows.length / PAGE_SIZE);
  const pageRows = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const fmtDiff = (v: number) => `${v >= 0 ? '+' : ''}${fmtNum(v)}`;

  return (
    <div className="flex flex-col gap-2">
      <div className="border border-[var(--k-edge)] overflow-x-auto">
        <table className="w-full text-k-chip">
          <thead>
            <tr className="border-b border-[var(--k-edge)]">
              <th className="text-left px-3 py-2 text-[var(--k-mut)] font-normal">Period</th>
              <th className="text-right px-3 py-2 text-[var(--k-mut)] font-normal">Invest</th>
              <th className="text-right px-3 py-2 text-[var(--k-mut)] font-normal">Portfolio</th>
              <th className="text-right px-3 py-2 text-[var(--k-mut)] font-normal">Profit</th>
              <th className="text-right px-3 py-2 text-[var(--k-mut)] font-normal">Profit Δ</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row) => (
              <tr
                key={row.chronIdx}
                className="border-b border-[var(--k-edge)]/50 hover:bg-white/5"
              >
                <td className="px-3 py-1.5">
                  <span className="text-[var(--k-mut)]">{seq(row.chronIdx)}</span>
                  <span className="text-[var(--k-fg)] ml-2">{row.relativeLabel}</span>
                </td>
                <td className="px-3 py-1.5 text-right text-[var(--k-mut)]">{fmtNum(row.invest)}</td>
                <td className="px-3 py-1.5 text-right text-[var(--k-fg2)]">{fmtNum(row.value)}</td>
                <td
                  className={cn(
                    'px-3 py-1.5 text-right',
                    row.profit >= 0 ? 'text-[var(--k-fg)]' : 'text-[var(--k-bad)]',
                  )}
                >
                  {fmtNum(row.profit)}
                </td>
                <td
                  className={cn(
                    'px-3 py-1.5 text-right',
                    row.profitDiff === null
                      ? 'text-[var(--k-mut)]'
                      : row.profitDiff >= 0
                        ? 'text-[var(--k-fg)]'
                        : 'text-[var(--k-bad)]',
                  )}
                >
                  {row.profitDiff !== null ? fmtDiff(row.profitDiff) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-k-chip text-[var(--k-mut)]">
          <span>
            {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, rows.length)} of {rows.length}
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="px-2 py-0.5 border border-[var(--k-edge)] disabled:opacity-30 hover:border-[var(--k-fg)] transition-colors"
            >
              ←
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page === totalPages - 1}
              className="px-2 py-0.5 border border-[var(--k-edge)] disabled:opacity-30 hover:border-[var(--k-fg)] transition-colors"
            >
              →
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// ─── Add entry Form ───────────────────────────────────────────────────────────

const AddForm = ({ onAdd }: { onAdd: (value: number, invest: number, date: Date) => void }) => {
  const today = new Date().toISOString().slice(0, 10);
  const [dateStr, setDateStr] = useState(today);
  const [valueStr, setValueStr] = useState('');
  const [investStr, setInvestStr] = useState('');

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    const value = Number.parseFloat(valueStr);
    const invest = Number.parseFloat(investStr || '0');
    if (Number.isNaN(value)) return;
    onAdd(value, Number.isNaN(invest) ? 0 : invest, new Date(dateStr));
    setValueStr('');
    setInvestStr('');
    setDateStr(today);
  };

  const inputCls =
    'w-full bg-[var(--k-pane)] rounded-[14px] border border-[var(--k-edge)] text-k-body text-[var(--k-fg)] px-3 py-2 focus:outline-none focus:border-[var(--k-acc)]';

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 max-w-sm w-full p-4">
      <MonoLabel>Add Stock Entry</MonoLabel>
      <div className="flex flex-col gap-1">
        <MonoText className="text-k-chip text-[var(--k-mut)]">Date</MonoText>
        <input
          type="date"
          className={inputCls}
          value={dateStr}
          onInput={(e) => setDateStr((e.target as HTMLInputElement).value)}
        />
      </div>
      <div className="flex flex-col gap-1">
        <MonoText className="text-k-chip text-[var(--k-mut)]">Current value</MonoText>
        <input
          type="number"
          step="any"
          placeholder="e.g. 12500"
          className={inputCls}
          value={valueStr}
          onInput={(e) => setValueStr((e.target as HTMLInputElement).value)}
        />
      </div>
      <div className="flex flex-col gap-1">
        <MonoText className="text-k-chip text-[var(--k-mut)]">Invested this period</MonoText>
        <input
          type="number"
          step="any"
          placeholder="e.g. 10000"
          className={inputCls}
          value={investStr}
          onInput={(e) => setInvestStr((e.target as HTMLInputElement).value)}
        />
      </div>
      <Button type="submit" kind="secondary" size="sm">
        Add entry
      </Button>
    </form>
  );
};

// ─── Stat tile ────────────────────────────────────────────────────────────────

const StatTile = ({
  label,
  value,
  sub,
  positive,
  neutral,
  extras,
}: {
  label: string;
  value: string;
  sub?: string;
  positive?: boolean;
  neutral?: boolean;
  extras?: { label: string; value: string; positive?: boolean }[];
}) => (
  <div className="rounded-[14px] bg-[var(--k-pane)] p-3 flex flex-col gap-1">
    <MonoLabel className="text-k-chip">{label}</MonoLabel>
    <span
      className={cn(
        'text-k-title tabular-nums leading-none',
        neutral
          ? 'text-[var(--k-fg)]'
          : positive === true
            ? 'text-[var(--k-fg)]'
            : positive === false
              ? 'text-[var(--k-bad)]'
              : 'text-[var(--k-fg)]',
      )}
    >
      {value}
    </span>
    {sub && <span className="text-k-chip text-[var(--k-mut)]">{sub}</span>}
    {extras && extras.length > 0 && (
      <div className="flex flex-col gap-0.5 mt-0.5 pt-1">
        {extras.map((extra) => (
          <div key={extra.label} className="flex justify-between gap-1 text-k-chip">
            <span className="text-[var(--k-mut)]">{extra.label}</span>
            <span
              className={
                extra.positive === true
                  ? 'text-[var(--k-fg)]'
                  : extra.positive === false
                    ? 'text-[var(--k-bad)]'
                    : 'text-[var(--k-fg)]'
              }
            >
              {extra.value}
            </span>
          </div>
        ))}
      </div>
    )}
  </div>
);

// ─── Main Widget ──────────────────────────────────────────────────────────────

export const StocksWidget = ({ content, mode, onChange }: StocksWidgetProps) => {
  const [period, setPeriod] = useState<StockPeriod>('monthly');
  const [chartTab, setChartTab] = useState<'bars' | 'value' | 'change' | 'forecast'>('bars');

  const entries = parseStocks(content);
  const stats = getStats(entries);
  const aggregated = aggregateByPeriod(entries, period);
  const periodForecast = buildPeriodForecast(aggregated, period);
  const yearEnd = projectYearEnd(entries);

  // Yearly breakdowns for stat tiles
  const currentYear = new Date().getFullYear();
  const yearlyData = aggregateByPeriod(entries, 'yearly');
  const currentYearPoint = yearlyData.find((p) => p.relativeLabel === String(currentYear)) ?? null;
  const lastYearPoint = yearlyData.find((p) => p.relativeLabel === String(currentYear - 1)) ?? null;
  const prevToLastYearPoint =
    yearlyData.find((p) => p.relativeLabel === String(currentYear - 2)) ?? null;

  const investCurrentYear = currentYearPoint
    ? entries
        .filter((e) => e.timestamp.getFullYear() === currentYear)
        .reduce((sum, e) => sum + e.invest, 0)
    : null;
  const investLastYear = lastYearPoint
    ? entries
        .filter((e) => e.timestamp.getFullYear() === currentYear - 1)
        .reduce((sum, e) => sum + e.invest, 0)
    : null;

  const profitCurrentYear = currentYearPoint
    ? currentYearPoint.profit - (lastYearPoint?.profit ?? 0)
    : null;
  const profitLastYear = lastYearPoint
    ? lastYearPoint.profit - (prevToLastYearPoint?.profit ?? 0)
    : null;

  if (mode === 'ADD') {
    return (
      <div className="w-full h-full flex items-start justify-center overflow-y-auto custom-scrollbar">
        <AddForm
          onAdd={(value, invest, date) => {
            onChange?.(addEntry(content, value, invest, date));
          }}
        />
      </div>
    );
  }

  if (mode === 'SMALL') {
    if (!stats) {
      return (
        <div className="flex items-center justify-center h-full text-[var(--k-mut)] text-k-body">
          No data
        </div>
      );
    }
    return (
      <div className="flex flex-col items-center justify-center h-full gap-1 p-2">
        <span
          className={cn(
            'text-k-title tabular-nums leading-none',
            stats.latestProfit >= 0 ? 'text-[var(--k-fg)]' : 'text-[var(--k-bad)]',
          )}
        >
          {fmtNum(stats.latestValue)}
        </span>
        <span className="text-k-chip text-[var(--k-mut)]">Current value</span>
        {stats.changeVsPrevPct !== null && (
          <span
            className={cn(
              'text-k-chip',
              stats.changeVsPrevPct >= 0 ? 'text-[var(--k-fg)]' : 'text-[var(--k-bad)]',
            )}
          >
            {fmtPct(stats.changeVsPrevPct)}
          </span>
        )}
        <Sparkline values={entries.slice(-24).map((e) => e.value)} width={120} height={40} />
      </div>
    );
  }

  // ── FOCUS mode ──────────────────────────────────────────────────────────────

  const CHART_TABS = [
    { key: 'bars' as const, label: 'Overview' },
    { key: 'value' as const, label: 'Value' },
    { key: 'change' as const, label: 'Change' },
    { key: 'forecast' as const, label: 'Forecast' },
  ];
  const chartW = 660;
  const chartH = 260;

  return (
    <div className="flex flex-col gap-6 p-6 w-full h-full overflow-y-auto custom-scrollbar">
      {/* ── Stats row ──────────────────────────────────────────────────────── */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatTile
            label="Current value"
            value={fmtNum(stats.latestValue)}
            neutral
            extras={[
              ...(lastYearPoint !== null
                ? [{ label: `${currentYear - 1}`, value: fmtNum(lastYearPoint.value) }]
                : []),
              ...(prevToLastYearPoint !== null
                ? [{ label: `${currentYear - 2}`, value: fmtNum(prevToLastYearPoint.value) }]
                : []),
            ]}
          />
          <StatTile
            label="Total Invested"
            value={fmtNum(stats.latestInvest)}
            neutral
            extras={[
              ...(investCurrentYear !== null
                ? [{ label: `${currentYear}`, value: fmtNum(investCurrentYear) }]
                : []),
              ...(investLastYear !== null
                ? [{ label: `${currentYear - 1}`, value: fmtNum(investLastYear) }]
                : []),
            ]}
          />
          <StatTile
            label="Total Profit"
            value={fmtNum(stats.latestProfit)}
            sub={fmtPct(stats.latestProfitPct)}
            positive={stats.latestProfit >= 0}
            extras={[
              ...(profitCurrentYear !== null
                ? [
                    {
                      label: `${currentYear}`,
                      value: `${profitCurrentYear >= 0 ? '+' : ''}${fmtNum(profitCurrentYear)}`,
                      positive: profitCurrentYear >= 0,
                    },
                  ]
                : []),
              ...(profitLastYear !== null
                ? [
                    {
                      label: `${currentYear - 1}`,
                      value: `${profitLastYear >= 0 ? '+' : ''}${fmtNum(profitLastYear)}`,
                      positive: profitLastYear >= 0,
                    },
                  ]
                : []),
            ]}
          />
          {stats.cagr !== null ? (
            <StatTile
              label="CAGR"
              value={fmtPct(stats.cagr)}
              sub="compound annual"
              positive={stats.cagr >= 0}
            />
          ) : (
            <StatTile
              label="Return"
              value={fmtPct(stats.latestProfitPct)}
              positive={stats.latestProfitPct >= 0}
            />
          )}
        </div>
      )}

      {/* ── Secondary stats row ─────────────────────────────────────────────── */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {stats.changeVsPrev !== null && (
            <StatTile
              label="Last Entry Δ"
              value={`${stats.changeVsPrev >= 0 ? '+' : ''}${fmtNum(stats.changeVsPrev)}`}
              sub={stats.changeVsPrevPct !== null ? fmtPct(stats.changeVsPrevPct) : undefined}
              positive={stats.changeVsPrev >= 0}
            />
          )}
          <StatTile
            label="All-Time High"
            value={fmtNum(stats.allTimeHigh)}
            sub={stats.drawdownPct < 0 ? `${fmtPct(stats.drawdownPct)} drawdown` : 'at ATH'}
            positive={stats.drawdownPct >= -1}
          />
          {periodForecast && (
            <StatTile
              label={`Avg ${period} growth`}
              value={fmtPct(periodForecast.avgGrowthPct)}
              sub={`from last ${period === 'weekly' ? '52w' : period === 'monthly' ? '24mo' : 'all'}`}
              positive={periodForecast.avgGrowthPct >= 0}
            />
          )}
          {yearEnd && (
            <StatTile
              label={`Projected year-end (${new Date().getFullYear()})`}
              value={fmtNum(yearEnd.yearEndValue)}
              sub={`profit ${fmtNum(yearEnd.yearEndProfit)}`}
              positive={yearEnd.yearEndValue >= (stats?.latestValue ?? 0)}
            />
          )}
        </div>
      )}

      {/* ── Period selector ────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-3">
        <Segmented<StockPeriod>
          label="Period"
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'weekly', label: 'Weekly' },
            { value: 'monthly', label: 'Monthly' },
            { value: 'yearly', label: 'Yearly' },
          ]}
        />
        <Segmented<'bars' | 'value' | 'change' | 'forecast'>
          label="Chart"
          value={chartTab}
          onChange={setChartTab}
          options={CHART_TABS.map(({ key, label }) => ({ value: key, label }))}
        />
      </div>

      {/* ── Chart area ─────────────────────────────────────────────────────── */}
      <div className="w-full overflow-x-auto">
        {chartTab === 'bars' && (
          <>
            <div className="flex gap-4 mb-3 text-k-chip text-[var(--k-mut)]">
              <span className="flex items-center gap-1">
                <span className="w-3 h-[2px] inline-block opacity-60 bg-[var(--k-mut)]" />
                Invest
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-[2px] inline-block bg-[var(--k-fg2)]" />
                Value
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-[2px] inline-block bg-[var(--k-fg2)]" />
                Profit
              </span>
            </div>
            <GroupedBarChart points={aggregated} width={chartW} height={chartH} period={period} />
          </>
        )}
        {chartTab === 'value' && (
          <ForecastChart
            historical={aggregated}
            forecast={[]}
            width={chartW}
            height={chartH}
            period={period}
          />
        )}
        {chartTab === 'change' && (
          <ChangeChart points={aggregated} width={chartW} height={chartH} period={period} />
        )}
        {chartTab === 'forecast' && periodForecast && (
          <div className="flex flex-col gap-4">
            <ForecastChart
              historical={aggregated}
              forecast={periodForecast.forecastPoints}
              width={chartW}
              height={chartH}
              period={period}
            />

            {/* Forecast table */}
            {periodForecast.forecastPoints.length > 0 && (
              <div className="border border-[var(--k-edge)] overflow-x-auto">
                <table className="w-full text-k-chip">
                  <thead>
                    <tr className="border-b border-[var(--k-edge)]">
                      <th className="text-left px-3 py-2 text-[var(--k-mut)] font-normal">
                        Period
                      </th>
                      <th className="text-right px-3 py-2 text-[var(--k-mut)] font-normal">
                        Projected Value
                      </th>
                      <th className="text-right px-3 py-2 text-[var(--k-mut)] font-normal">
                        vs Current
                      </th>
                      <th className="text-right px-3 py-2 text-[var(--k-mut)] font-normal">
                        Projected Profit
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {periodForecast.forecastPoints.map((fp, i) => {
                      const deltaVsCurrent = stats ? fp.value - stats.latestValue : null;
                      const projProfit = stats ? fp.value - stats.latestInvest : null;
                      return (
                        <tr
                          key={fp.label}
                          className={cn(
                            'border-b border-[var(--k-edge)]/50',
                            i === periodForecast.forecastPoints.length - 1 && 'text-k-row',
                          )}
                        >
                          <td className="px-3 py-1.5 text-[var(--k-mut)]">{fp.relativeLabel}</td>
                          <td className="px-3 py-1.5 text-right text-[var(--k-fg)]">
                            {fmtNum(fp.value)}
                          </td>
                          <td
                            className={cn(
                              'px-3 py-1.5 text-right',
                              deltaVsCurrent !== null && deltaVsCurrent >= 0
                                ? 'text-[var(--k-fg)]'
                                : 'text-[var(--k-bad)]',
                            )}
                          >
                            {deltaVsCurrent !== null
                              ? `${deltaVsCurrent >= 0 ? '+' : ''}${fmtNum(deltaVsCurrent)}`
                              : '—'}
                          </td>
                          <td
                            className={cn(
                              'px-3 py-1.5 text-right',
                              projProfit !== null && projProfit >= 0
                                ? 'text-[var(--k-fg)]'
                                : 'text-[var(--k-bad)]',
                            )}
                          >
                            {projProfit !== null ? fmtNum(projProfit) : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Forecast model info */}
            <p className="text-k-chip text-[var(--k-mut)] opacity-60">
              Linear trend · {periodForecast.periodsRemaining} periods remaining · R² ={' '}
              {periodForecast.r2.toFixed(2)} · lookback{' '}
              {period === 'weekly' ? '52w' : period === 'monthly' ? '24mo' : 'all'}
            </p>
          </div>
        )}
        {chartTab === 'forecast' && !periodForecast && (
          <div className="flex items-center justify-center h-40 text-[var(--k-mut)] text-k-body">
            Need at least 2 periods of data to build a forecast
          </div>
        )}
        {chartTab !== 'forecast' && aggregated.length === 0 && (
          <div className="flex items-center justify-center h-40 text-[var(--k-mut)] text-k-body">
            No data for this period
          </div>
        )}
      </div>

      {/* ── Overview table ──────────────────────────────────────────────────── */}
      {chartTab === 'bars' && aggregated.length > 0 && (
        <OverviewTable points={aggregated} period={period} />
      )}

      <p className="text-k-chip text-[var(--k-mut)] opacity-40">
        {entries.length} entries · {aggregated.length} {period} periods
      </p>
    </div>
  );
};
