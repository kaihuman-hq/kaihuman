// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const self = fileURLToPath(import.meta.url);

const PATTERNS = {
  tiny: /text-\[(8|9|10|11)px\]/,
  caps: /\buppercase\b/,
  tracking: /\btracking-/,
  upper: /\.toUpperCase\(\)/,
  lime: /\b(k-lime|bg-lime)/,
  hue: /(text|bg|border|ring)-(red|orange|amber|yellow|green|emerald|cyan|sky|blue|indigo|violet|purple|pink|rose)-\d/,
  hex: /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/,
} as const;

type PatternName = keyof typeof PATTERNS;

// Paths are relative to this file's folder. Each path lists the patterns it must be free of.
// Later tasks add 'upper' and 'lime' to the paths they clean up.
const CLEAN: { path: string; patterns: PatternName[] }[] = [
  { path: '.', patterns: ['tiny', 'caps', 'tracking'] },
  ...[
    'HabitTrackerWidget.tsx',
    'TimeTrackingWidget.tsx',
    'TimeTrackingCharts.tsx',
    'EventsWidget.tsx',
    'TodoWidget.tsx',
    'ActionLogWidget.tsx',
    'TimezoneWidget.tsx',
    'BoardOverviewWidget.tsx',
    'TravelWidget.tsx',
    'VacationWidget.tsx',
    'BookmarksWidget.tsx',
    'ConsumptionWidget.tsx',
    'CommandsWidget.tsx',
    'RssWidget.tsx',
    'StocksWidget.tsx',
    'BudgetWidget.tsx',
    'DataCollectionWidget.tsx',
    'DataCollectionChart.tsx',
    'PromptsWidget.tsx',
    'ReadItLaterWidget.tsx',
    'CsvTableView.tsx',
    'CompactWidgetLayout.tsx',
  ].map((f) => ({
    path: `Organisms/Widgets/${f}`,
    patterns: ['tiny', 'caps', 'tracking', 'upper', 'lime', 'hue', 'hex'] as PatternName[],
  })),
  {
    path: 'Organisms/StatusBar.tsx',
    patterns: ['tiny', 'caps', 'tracking', 'upper', 'lime', 'hue', 'hex'],
  },
  {
    path: 'Organisms/SettingsView.tsx',
    patterns: ['tiny', 'caps', 'tracking', 'upper', 'lime', 'hue', 'hex'],
  },
  {
    path: 'Organisms/LogView.tsx',
    patterns: ['tiny', 'caps', 'tracking', 'upper', 'lime', 'hue', 'hex'],
  },
  ...[
    'Molecules/MillerColumn.tsx',
    'Molecules/Tile.tsx',
    'Organisms/FileBrowser.tsx',
    'Organisms/RepositorySelector.tsx',
    'Organisms/WikiView.tsx',
  ].map((path) => ({
    path,
    patterns: ['tiny', 'caps', 'tracking', 'upper', 'lime', 'hue', 'hex'] as PatternName[],
  })),
  ...[
    'KanbanBoard.tsx',
    'StreamsBoard.tsx',
    'TodoAnalytics.tsx',
    'TodoMarks.tsx',
    'ActionLogView.tsx',
    'dueView.ts',
  ].map((f) => ({
    path: `Templates/${f}`,
    patterns: ['tiny', 'caps', 'tracking', 'upper', 'lime', 'hue', 'hex'] as PatternName[],
  })),
];

const GUARD_OK = '// guard-ok:';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      return name === 'node_modules' ? [] : sourceFiles(full);
    }
    if (!/\.tsx?$/.test(name) || full === self) return [];
    return [full];
  });
}

function scan(dir: string, patterns: PatternName[]): { files: number; hits: string[] } {
  const files = statSync(dir).isFile() ? [dir] : sourceFiles(dir);
  const hits: string[] = [];
  for (const file of files) {
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, index) => {
      if (line.includes(GUARD_OK)) return;
      for (const name of patterns) {
        if (PATTERNS[name].test(line)) {
          hits.push(`${relative(here, file)}:${index + 1} [${name}] ${line.trim()}`);
        }
      }
    });
  }
  return { files: files.length, hits };
}

describe('style guard', () => {
  for (const { path, patterns } of CLEAN) {
    it(`${path} is free of ${patterns.join(', ')}`, () => {
      const { files, hits } = scan(join(here, path), patterns);
      expect(files, 'no source files scanned').toBeGreaterThan(0);
      expect(
        hits,
        `style guard hits (add // guard-ok: <why> to keep one):\n${hits.join('\n')}`,
      ).toEqual([]);
    });
  }
});
