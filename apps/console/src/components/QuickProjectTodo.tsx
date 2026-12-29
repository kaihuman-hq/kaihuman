import { authStore, githubFileStore } from '@kaihuman/core';
import {
  inboxPathFor,
  newProjectFolder,
  newProjectTarget,
  projectChoices,
} from '@kaihuman/formats';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  addProjectTodo,
  isTypingTarget,
  loadRecentProjects,
  rememberRecentProject,
} from '../lib/quick-project-todo';

/** Other code (a button, a menu entry) can open the box with this window event. */
export const OPEN_QUICK_PROJECT_TODO = 'kh:quick-project-todo';
/** The key that opens the box from anywhere in the console, outside text fields. */
export const QUICK_PROJECT_TODO_KEY = 'i';

const CHIPS = 5;
const TOAST_MS = 2500;

const writeError = (err: unknown) =>
  err instanceof Error && err.message ? err.message : 'Nothing was saved. Try again.';

/**
 * Write a thought down as a todo in a project without leaving the page: press `i`, type, Enter.
 * The project is the last one used; typing another name picks it, and a new name makes a new
 * project file (the lists behind Board and Streams).
 */
export function QuickProjectTodo() {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== QUICK_PROJECT_TODO_KEY || e.repeat || isTypingTarget(e)) return;
      if (!authStore.isAuthenticated.peek()) return;
      e.preventDefault();
      setOpen(true);
    };
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_QUICK_PROJECT_TODO, onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_QUICK_PROJECT_TODO, onOpen);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <>
      {open && (
        <QuickProjectTodoBox
          onClose={() => setOpen(false)}
          onSaved={(name) => {
            setOpen(false);
            setToast(`Added to ${name}`);
          }}
        />
      )}
      {toast && (
        <output class="fixed top-6 left-1/2 -translate-x-1/2 z-[70] px-4 py-2 text-xs font-mono bg-[var(--los-bg)] border border-[var(--los-accent)] text-[var(--los-accent)] shadow-lg">
          {toast}
        </output>
      )}
    </>
  );
}

export function QuickProjectTodoBox({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (projectName: string) => void;
}) {
  const tree = githubFileStore.tree.value;
  const appFolder = githubFileStore.appFolder.value;
  const inboxPath = inboxPathFor(appFolder);
  const [recent] = useState(loadRecentProjects);
  const paths = tree.map((t) => t.path);
  const choices = projectChoices(paths, inboxPath, recent);
  const [text, setText] = useState('');
  const [project, setProject] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textRef = useRef<HTMLInputElement>(null);
  // Until the user types a project, the box follows the default (the list loads after opening).
  const projectName = project ?? choices[0]?.name ?? 'Inbox';
  const target = newProjectTarget(
    projectName,
    newProjectFolder(recent, inboxPath, appFolder),
    paths,
    inboxPath,
  );

  useEffect(() => {
    textRef.current?.focus();
    if (githubFileStore.tree.peek().length === 0) void githubFileStore.loadTree();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async (e: Event) => {
    e.preventDefault();
    if (!text.trim() || saving) return;
    if (!target.ok) {
      setError(target.error);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await addProjectTodo(githubFileStore, target.path, text);
      rememberRecentProject(target.path);
      onSaved(target.name);
    } catch (err) {
      setError(writeError(err));
      setSaving(false);
    }
  };

  const hint = !target.ok
    ? target.error
    : target.exists
      ? `Adds to ${target.name}`
      : `New project: creates ${target.path}`;

  return (
    <div class="fixed inset-0 z-[60] flex items-start justify-center pt-[18vh] px-4">
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        class="absolute inset-0 bg-black/40 cursor-default"
        onClick={onClose}
      />
      <form
        role="dialog"
        aria-label="Quick project todo"
        onSubmit={submit}
        class="relative w-full max-w-lg flex flex-col gap-3 p-4 bg-[var(--los-bg)] border border-[var(--los-border)] shadow-2xl font-mono text-[var(--los-fg)]"
      >
        <input
          ref={textRef}
          id="quick-project-todo-text"
          type="text"
          aria-label="Todo"
          value={text}
          disabled={saving}
          onInput={(e) => setText(e.currentTarget.value)}
          placeholder="Write it down…"
          class="bg-transparent text-base outline-none placeholder:text-[var(--los-muted)]"
        />
        <div class="flex flex-wrap items-center gap-1.5">
          {choices.slice(0, CHIPS).map((c) => (
            <button
              key={c.path}
              type="button"
              aria-pressed={target.ok && target.path === c.path}
              onClick={() => {
                setProject(c.name);
                textRef.current?.focus();
              }}
              class={`px-2 py-0.5 text-k-chip border ${
                target.ok && target.path === c.path
                  ? 'border-[var(--los-accent)] text-[var(--los-accent)]'
                  : 'border-[var(--los-border)] text-[var(--los-muted)] hover:text-[var(--los-fg)]'
              }`}
            >
              {c.name}
            </button>
          ))}
          <input
            id="quick-project-todo-project"
            type="text"
            aria-label="Project"
            list="quick-project-todo-projects"
            value={projectName}
            disabled={saving}
            onFocus={(e) => e.currentTarget.select()}
            onInput={(e) => setProject(e.currentTarget.value)}
            placeholder="Project or new name"
            class="flex-1 min-w-[10rem] bg-transparent border border-[var(--los-border)] px-2 py-0.5 text-k-chip outline-none focus:border-[var(--los-accent)]"
          />
          <datalist id="quick-project-todo-projects">
            {choices.map((c) => (
              <option key={c.path} value={c.name} />
            ))}
          </datalist>
        </div>
        <div class="flex items-center gap-3">
          <span
            class={`flex-1 text-k-chip ${target.ok ? 'text-[var(--los-muted)]' : 'text-[var(--los-warning)]'}`}
          >
            {hint}
          </span>
          <button
            type="submit"
            disabled={!text.trim() || saving || !target.ok}
            class="px-3 py-1 bg-[var(--los-cta)] text-[var(--los-on-cta)] text-xs font-semibold disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Add'}
          </button>
        </div>
        {error && (
          <div role="alert" class="text-xs text-[var(--los-warning)]">
            {error}
          </div>
        )}
        <div class="text-k-chip text-[var(--los-muted)]">Enter adds · Esc closes</div>
      </form>
    </div>
  );
}
