import { useMemo, useState } from 'preact/hooks';
import { cn } from '../../../utils';
import { Segmented } from '../../Atoms/Segmented';
import { MonoText } from '../../Atoms/Typography';
import { DataCollectionChart, DataCollectionDeltaChart } from './DataCollectionChart';
import { parseDataCollection } from './DataCollectionLogic';

export interface DataCollectionWidgetProps {
  content: string;
  mode: 'SMALL' | 'FOCUS' | 'MOBILE_EXPANDED';
  onChange?: (newContent: string) => void;
  className?: string;
  // In Focus mode, we might receive a viewMode from parent via context or props if we lifted state up?
  // But based on `FocusedTile` in `MainApp.tsx`, the view mode button is in the header,
  // and it seems `FocusedTile` manages `viewMode`.
  // However, `FocusedTile` passes `viewMode` naturally?
  // Wait, `FocusedTile` passes `activeTile` to renderer.
  // In `MainApp.tsx`, `renderTileContent` is called.
  // `FocusedTile` has its own local state `viewMode`.
  // Checks `viewMode` to decide what to render.
  // If `viewMode` is `WIDGET`, it renders `DataCollectionWidget` with mode='FOCUS'.
  // If `viewMode` is `ADD`, we need to know that?
  // Actually `FocusedTile` renders `DataCollectionWidget` ONLY when `viewMode === 'WIDGET'`.
  // For `ADD` view, `FocusedTile` logic needs to be updated to render the widget in a specific "Add Mode"
  // OR `DataCollectionWidget` handles both and `FocusedTile` passes a prop.
  // Looking at `FocusedTile` in `MainApp.tsx` (Step 25):
  // It renders `TimeTrackingWidget` for `WIDGET` mode.
  // It renders `EventAddForm` for `ADD` mode.
  // So I should expose `DataCollectionAddForm` separately in `MainApp` or `DataCollectionWidget` should export it.
  // I'll export `DataCollectionAddForm` from its file and use it in `MainApp`.
}

import { filterDataByTime, type TimeFilterMode } from './DataCollectionLogic';

export const DataCollectionWidget = ({
  content,
  mode,
  onChange: _onChange,
  className,
}: DataCollectionWidgetProps) => {
  const data = useMemo(() => parseDataCollection(content), [content]);
  const [filterMode, setFilterMode] = useState<TimeFilterMode>('ALL');
  const [chartView, setChartView] = useState<'chart' | 'delta'>('chart');

  const filteredRows = useMemo(() => {
    if (mode === 'SMALL' || mode === 'MOBILE_EXPANDED') return data.rows;
    return filterDataByTime(data, filterMode);
  }, [data, filterMode, mode]);

  const filteredData = useMemo(
    () => ({
      ...data,
      rows: filteredRows,
    }),
    [data, filteredRows],
  );

  // If invalid or empty
  if (!data.columns.length) {
    return (
      <div
        className={cn(
          'flex flex-col items-center justify-center h-full text-[var(--k-mut)] p-4 text-center',
          className,
        )}
      >
        <MonoText>Invalid data structure</MonoText>
        <MonoText className="text-k-meta mt-2">No columns defined.</MonoText>
      </div>
    );
  }

  return (
    <div className={cn('flex-1 flex flex-col h-full w-full min-h-0', className)}>
      {/* FILTER + VIEW SWITCHER (FOCUS MODE ONLY) */}
      {mode === 'FOCUS' && (
        <div className="flex items-center px-4 py-2 gap-2 overflow-x-auto scrollbar-hide">
          <Segmented<'chart' | 'delta'>
            label="Chart view"
            value={chartView}
            onChange={setChartView}
            options={[
              { value: 'chart', label: 'Chart' },
              { value: 'delta', label: 'Delta' },
            ]}
          />

          <div className="flex-1" />

          {/* Time filter (only meaningful for chart view) */}
          <Segmented<TimeFilterMode>
            label="Time range"
            value={filterMode}
            onChange={setFilterMode}
            options={[
              { value: 'ALL', label: 'All' },
              { value: 'YTD', label: 'YTD' },
              { value: 'LAST_YEAR', label: 'Last year' },
              { value: 'LAST_6_MONTHS', label: 'Last 6m' },
              { value: 'LAST_12_MONTHS', label: 'Last 12m' },
            ]}
          />
        </div>
      )}

      {/* Internal Header only for Small mode */}
      {(mode === 'SMALL' || mode === 'MOBILE_EXPANDED') && (
        <div className="flex justify-end items-center mb-2 px-1 pt-1 shrink-0">
          <MonoText className="text-k-meta text-[var(--k-mut)]">{data.rows.length} rows</MonoText>
        </div>
      )}

      <div className="flex-1 min-h-0 relative min-h-[200px] w-full">
        <div className="absolute inset-0">
          {mode === 'FOCUS' && chartView === 'delta' ? (
            <DataCollectionDeltaChart data={filteredData} />
          ) : (
            <DataCollectionChart
              data={filteredData}
              hideLegend={mode === 'SMALL' || mode === 'MOBILE_EXPANDED'}
            />
          )}
        </div>
      </div>

      {/* Footer Stats for Focus Mode? */}
      {mode === 'FOCUS' && (
        <div className="h-12 flex items-center justify-between px-4 shrink-0">
          <MonoText className="text-k-meta text-[var(--k-mut)]">
            Entries: <span className="text-[var(--k-fg)]">{filteredRows.length}</span> /{' '}
            <span className="text-[var(--k-mut)]">{data.rows.length}</span>
          </MonoText>
        </div>
      )}
    </div>
  );
};
