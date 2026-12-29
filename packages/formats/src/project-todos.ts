/**
 * Projects for quick capture: every `.todos.md` file is a project (the lists behind Board and
 * Streams). Quick capture adds a todo to one, or makes a new one, without a file picker. The
 * console and the mobile app share these rules so both offer the same projects in the same order.
 */

import { slugifyWords } from './ideas.js';
import { taskListName } from './task-board.js';

const SUFFIX = '.todos.md';

/** How many recently used projects are remembered; the first one is the default target. */
export const RECENT_PROJECTS_LIMIT = 8;

export interface ProjectChoice {
  path: string;
  /** As Board and Streams show it: the base name, or "Inbox". */
  name: string;
}

export type NewProjectTarget =
  | { ok: true; path: string; name: string; exists: boolean }
  | { ok: false; error: string };

const byName = (a: ProjectChoice, b: ProjectChoice) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

/**
 * Every project, the recently used ones first (most recent first), then the inbox, then the rest
 * by name. The inbox is always offered, even before its file exists.
 */
export function projectChoices(
  paths: readonly string[],
  inboxPath: string,
  recent: readonly string[] = [],
): ProjectChoice[] {
  const all = new Set(paths.filter((p) => p.endsWith(SUFFIX)));
  all.add(inboxPath);
  const choice = (path: string): ProjectChoice => ({ path, name: taskListName(path, inboxPath) });
  const first = recent.filter((p, i) => all.has(p) && recent.indexOf(p) === i);
  const rest = [...all].filter((p) => !first.includes(p) && p !== inboxPath).map(choice);
  const inbox = first.includes(inboxPath) ? [] : [choice(inboxPath)];
  return [...first.map(choice), ...inbox, ...rest.sort(byName)];
}

/** `path` becomes the most recent project; the list keeps its limit and has no repeats. */
export const rememberProject = (
  recent: readonly string[],
  path: string,
  limit = RECENT_PROJECTS_LIMIT,
): string[] => [path, ...recent.filter((p) => p !== path)].slice(0, limit);

/** The stored recent list, or `[]` for anything that is not a list of todo file paths. */
export function parseRecentProjects(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value
      .filter((p): p is string => typeof p === 'string' && p.endsWith(SUFFIX))
      .slice(0, RECENT_PROJECTS_LIMIT);
  } catch {
    return [];
  }
}

/** Projects whose name contains `query`, ignoring case; an empty query keeps them all. */
export function filterProjects(choices: readonly ProjectChoice[], query: string): ProjectChoice[] {
  const q = query.trim().toLowerCase();
  return q ? choices.filter((c) => c.name.toLowerCase().includes(q)) : [...choices];
}

/** The folder new projects go into: beside the last project used, else the app folder. */
export function newProjectFolder(
  recent: readonly string[],
  inboxPath: string,
  appFolder: string,
): string {
  const last = recent.find((p) => p !== inboxPath);
  if (!last) return appFolder;
  const cut = last.lastIndexOf('/');
  return cut < 0 ? '' : last.slice(0, cut);
}

/**
 * Where a new project named `name` is saved. A name that is already a project (ignoring case, or
 * the same file name) adds to that project instead of making a second file.
 */
export function newProjectTarget(
  name: string,
  folder: string,
  paths: readonly string[],
  inboxPath: string,
): NewProjectTarget {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, error: 'Give the project a name.' };
  const choices = projectChoices(paths, inboxPath);
  const same = choices.find((c) => c.name.toLowerCase() === trimmed.toLowerCase());
  if (same) return { ok: true, path: same.path, name: same.name, exists: true };
  const slug = slugifyWords(trimmed.replace(/\.todos\.md$/i, ''));
  if (slug.length < 2) return { ok: false, error: 'Use at least two letters or digits.' };
  const path = folder ? `${folder}/${slug}${SUFFIX}` : `${slug}${SUFFIX}`;
  const exists = choices.some((c) => c.path === path);
  return { ok: true, path, name: taskListName(path, inboxPath), exists };
}
