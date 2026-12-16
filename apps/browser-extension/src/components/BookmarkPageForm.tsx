import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, errorClass, fieldClass, labelClass } from './atoms';

interface DraftDuplicate {
  kind: 'bookmark' | 'read-later' | 'stream';
  title: string;
  url: string;
  exact: boolean;
}

const KIND_LABEL = { bookmark: 'a bookmark', 'read-later': 'read later', stream: 'a stream' };
const ENVIRONMENT_WORD = /\b(dev|int|prod)\b/i;

interface BookmarkPageFormProps {
  page: { title: string; url: string } | null;
  repo: string;
  onClose: () => void;
}

/**
 * The view the star opens: bookmark the page with tags, or skip them and just save. It talks to
 * the service worker directly, because nothing else in the popup depends on the result.
 */
export function BookmarkPageForm({ page, repo, onClose }: BookmarkPageFormProps) {
  // The page's own url and title are a starting point, not the answer: a tracking-laden url or a
  // site's boilerplate title is worth fixing before it is saved.
  const [url, setUrl] = useState(page?.url ?? '');
  const [title, setTitle] = useState(page?.title ?? '');
  const [tagsInput, setTagsInput] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<DraftDuplicate | null>(null);
  // A suggestion arrives late; it only fills a field the user has not started editing.
  const touched = useRef({ title: false, tags: false });

  useEffect(() => {
    if (!page?.url) return;
    // Exact duplicates need no model, so they show as soon as they are found; the draft's own
    // duplicates (near copies) never replace an exact one.
    chrome.runtime.sendMessage(
      { type: 'BOOKMARK_DUPLICATES', url: page.url, title: page.title },
      (response) => {
        if (chrome.runtime.lastError) return;
        const found: DraftDuplicate[] = response?.duplicates ?? [];
        const exact = found.find((entry) => entry.exact);
        if (exact) setDuplicate(exact);
      },
    );
    chrome.runtime.sendMessage(
      { type: 'BOOKMARK_DRAFT', url: page.url, title: page.title },
      (response) => {
        if (chrome.runtime.lastError || !response?.draft) return;
        const { title: suggested, tags: suggestedTags, environment } = response.draft;
        if (!touched.current.title && suggested) setTitle(suggested);
        if (!touched.current.tags) {
          // The environment is read from the title or a tag, so a model-found one becomes a tag.
          const extra =
            environment && !ENVIRONMENT_WORD.test(suggested ?? '')
              ? [String(environment).toLowerCase()]
              : [];
          const all = [...(suggestedTags ?? []), ...extra];
          if (all.length) setTagsInput(all.join(', '));
        }
        const found: DraftDuplicate[] = response.duplicates ?? [];
        setDuplicate((current) =>
          current?.exact ? current : (found.find((entry) => entry.exact) ?? found[0] ?? null),
        );
      },
    );
  }, [page?.url, page?.title]);

  const send = (message: Record<string, unknown>, onDone: (response: any) => void) => {
    setStatus('saving');
    setMessage(null);
    chrome.runtime.sendMessage(message, (response) => {
      const failure = chrome.runtime.lastError?.message || response?.error;
      if (failure) {
        setMessage(failure);
        setStatus('error');
        return;
      }
      onDone(response);
    });
  };

  const save = (tags: string[]) => {
    if (!url.trim()) return;
    send({ type: 'ADD_BOOKMARK', url: url.trim(), title: title.trim(), tags }, () => {
      setStatus('success');
      // Long enough to read "Bookmarked!", short enough not to be in the way.
      setTimeout(onClose, 900);
    });
  };

  const tags = tagsInput
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

  /**
   * The popup is the only place that can ask: `chrome.permissions.request` needs a user gesture in
   * an extension page, so the palette's version of this action can only tell you to come here.
   */
  const importAll = async () => {
    setStatus('saving');
    setMessage(null);
    let granted = false;
    try {
      granted = await chrome.permissions.request({ permissions: ['bookmarks'] });
    } catch (e: any) {
      setMessage(e?.message || 'Could not ask for access to your bookmarks');
      setStatus('error');
      return;
    }
    if (!granted) {
      setMessage('Access to your browser bookmarks is needed to import them');
      setStatus('error');
      return;
    }
    send({ type: 'IMPORT_CHROME_BOOKMARKS' }, (response) => {
      setStatus('success');
      setMessage(`Imported ${response.imported}, skipped ${response.skipped}`);
    });
  };

  return (
    <div class="flex flex-col gap-3">
      <div class="flex items-center justify-between">
        <h2 class="m-0 text-nt-headline text-[var(--k-fg)]">Bookmark this page</h2>
        <Button kind="ghost" size="sm" onClick={onClose}>
          Back
        </Button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(tags);
        }}
        class="flex flex-col gap-2"
      >
        <label class={labelClass} for="bookmark-url">
          URL
        </label>
        <input
          id="bookmark-url"
          type="text"
          value={url}
          onInput={(e) => setUrl((e.target as HTMLInputElement).value)}
          class={fieldClass}
          placeholder="https://example.com"
          disabled={status === 'saving'}
        />

        <label class={labelClass} for="bookmark-title">
          Title
        </label>
        <input
          id="bookmark-title"
          type="text"
          value={title}
          onInput={(e) => {
            touched.current.title = true;
            setTitle((e.target as HTMLInputElement).value);
          }}
          class={fieldClass}
          placeholder="Defaults to the URL"
          disabled={status === 'saving'}
        />

        <label class={labelClass} for="bookmark-tags">
          Tags (comma separated)
        </label>
        <input
          id="bookmark-tags"
          type="text"
          value={tagsInput}
          onInput={(e) => {
            touched.current.tags = true;
            setTagsInput((e.target as HTMLInputElement).value);
          }}
          class={fieldClass}
          placeholder="e.g. dev, docs"
          disabled={status === 'saving'}
          // biome-ignore lint/a11y/noAutofocus: the user opened this view to fill it in, and tags are the field they came to add
          autoFocus
        />

        {duplicate && (
          <div class="flex items-center justify-between gap-2 text-nt-meta p-2 rounded-[10px] text-[var(--k-fg2)] bg-[var(--k-paper2)]">
            <span class="break-words min-w-0">
              {duplicate.exact ? 'Already saved' : 'Looks like'} in {KIND_LABEL[duplicate.kind]}:{' '}
              {duplicate.title || duplicate.url}
            </span>
            <Button
              kind="ghost"
              size="sm"
              onClick={() => chrome.runtime.sendMessage({ type: 'OPEN_URL', url: duplicate.url })}
            >
              Open existing
            </Button>
          </div>
        )}

        {message && (
          <div
            class={
              status === 'error'
                ? errorClass
                : 'text-nt-meta p-2 rounded-[10px] break-words text-[var(--k-fg2)] bg-[var(--k-paper2)]'
            }
          >
            {message}
          </div>
        )}

        <div class="flex gap-2">
          <Button
            type="submit"
            disabled={status === 'saving' || !url.trim()}
            kind="primary"
            class="flex-1"
          >
            {status === 'saving' ? 'Saving...' : status === 'success' ? 'Bookmarked!' : 'Save'}
          </Button>
          <Button
            onClick={() => save([])}
            disabled={status === 'saving' || !url.trim()}
            title="Save without tags"
          >
            Skip tags
          </Button>
        </div>
      </form>

      <div class="pt-2 space-y-2">
        <Button onClick={importAll} disabled={status === 'saving'} class="w-full">
          Import all browser bookmarks
        </Button>
        <p class="text-nt-meta text-[var(--k-mut)]">
          Copies this browser's bookmarks into {repo}, tagged by folder. Pages already saved are
          skipped, so running it twice is safe. Asks for access to your bookmarks the first time.
        </p>
      </div>
    </div>
  );
}
