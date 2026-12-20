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
  neutral: /(text|bg|border)-(white|black|gray|grey|slate|zinc|neutral|stone)\b/,
  mutedFade: /--los-muted\)\] opacity-/,
} as const;

type PatternName = keyof typeof PATTERNS;

// Paths are relative to this file's folder. Each path lists the patterns it must be free of.
// Later tasks add 'upper' and 'lime' to the paths they clean up.
const ALL: PatternName[] = ['tiny', 'caps', 'tracking', 'upper', 'lime', 'hue', 'hex'];
// Raw neutrals and faded muted text fail contrast in one of the two themes.
const THEMED: PatternName[] = ['neutral', 'mutedFade'];
const CLEAN: { path: string; patterns: PatternName[] }[] = [
  { path: '.', patterns: ['tiny', 'caps', 'tracking'] },
  { path: 'pages/AuthCli.tsx', patterns: [...ALL, ...THEMED] },
  { path: 'pages/QuickIdeaPage.tsx', patterns: THEMED },
  { path: 'pages/QuickKnowledgePage.tsx', patterns: THEMED },
  { path: 'pages/QuickLogPage.tsx', patterns: THEMED },
  { path: 'pages/QuickNotePage.tsx', patterns: THEMED },
  { path: 'pages/QuickTodoPage.tsx', patterns: THEMED },
  {
    path: 'pages/TasksBoardPage.tsx',
    patterns: ALL,
  },
  { path: 'pages/IdeasPage.tsx', patterns: ALL },
  { path: 'pages/ideas.css', patterns: ALL },
  { path: 'pages/ShortcutsPage.tsx', patterns: ALL },
  { path: 'pages/CheatsheetPage.tsx', patterns: ALL },
  { path: 'pages/BusinessPage.tsx', patterns: ALL },
  { path: 'pages/BusinessEnablePage.tsx', patterns: ALL },
  { path: 'pages/ClientsPage.tsx', patterns: ALL },
  { path: 'pages/ClientPage.tsx', patterns: ALL },
  { path: 'pages/ClientFormPage.tsx', patterns: ALL },
  { path: 'components/business', patterns: ALL },
  { path: 'pages/ContractFormPage.tsx', patterns: ALL },
  { path: 'pages/ExpenseFormPage.tsx', patterns: ALL },
  { path: 'pages/ExpensesPage.tsx', patterns: ALL },
  { path: 'pages/InvoicesPage.tsx', patterns: ALL },
  { path: 'pages/LogTimePage.tsx', patterns: ALL },
  { path: 'pages/ProjectFormPage.tsx', patterns: ALL },
  { path: 'pages/DocumentsPage.tsx', patterns: ALL },
  { path: 'pages/DocumentPage.tsx', patterns: ALL },
  { path: 'pages/PipelinePage.tsx', patterns: ALL },
  { path: 'pages/SharedPage.tsx', patterns: ALL },
  { path: 'pages/DraftPage.tsx', patterns: ALL },
  { path: 'pages/PaymentFormPage.tsx', patterns: ALL },
  { path: 'pages/IssuePage.tsx', patterns: ALL },
];

const GUARD_OK = '// guard-ok:';

function sourceFiles(dir: string): string[] {
  if (statSync(dir).isFile()) return [dir];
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
  const files = sourceFiles(dir);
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
