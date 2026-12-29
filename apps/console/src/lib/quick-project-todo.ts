import { addTodoEntry, parseRecentProjects, rememberProject } from '@kaihuman/formats';

const RECENT_KEY = 'kh_console_recent_projects';

/** The parts of `githubFileStore` a quick project todo needs; narrow so tests can fake it. */
export interface TodoFileStore {
  tree: { peek(): readonly { path: string }[] };
  openFiles: { peek(): Readonly<Record<string, { content: string } | undefined>> };
  ensureFresh(path: string): Promise<void>;
  updateFileContent(path: string, content: string): void;
  saveFile(path: string): Promise<void>;
  createFile(path: string, content: string): Promise<void>;
}

/**
 * Appends one todo to a project file, reading the latest copy first; a project that has no file
 * yet is created with the todo in it.
 */
export async function addProjectTodo(store: TodoFileStore, path: string, text: string) {
  if (store.tree.peek().some((t) => t.path === path)) await store.ensureFresh(path);
  const open = store.openFiles.peek()[path];
  const next = addTodoEntry(open?.content ?? '', { text: text.trim(), tags: [] });
  if (open) {
    store.updateFileContent(path, next);
    await store.saveFile(path);
  } else {
    await store.createFile(path, next);
  }
}

export function loadRecentProjects(): string[] {
  try {
    return parseRecentProjects(localStorage.getItem(RECENT_KEY));
  } catch {
    return [];
  }
}

export function rememberRecentProject(path: string): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(rememberProject(loadRecentProjects(), path)));
  } catch {
    // A preference is not worth failing a save over.
  }
}

/** True when a key press belongs to a field, an editor or a shortcut with a modifier. */
export function isTypingTarget(
  e: Pick<KeyboardEvent, 'target' | 'ctrlKey' | 'metaKey' | 'altKey'>,
) {
  if (e.ctrlKey || e.metaKey || e.altKey) return true;
  const el = e.target as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return false;
  return (
    el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]') !== null
  );
}
