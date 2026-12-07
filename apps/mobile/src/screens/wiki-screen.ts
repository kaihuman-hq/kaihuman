import { basename, type ContentFiles, dirname, githubContentFiles } from './file-editor-screen.js';

export const WIKI_FOLDER = '.kh/wiki';

/** Route href for a page: `.kh/wiki/a/b.md` becomes `/wiki/a/b`, so URLs read like the wiki. */
export const wikiPageHref = (path: string): string => {
  const rel = path.slice(WIKI_FOLDER.length + 1).replace(/\.md$/, '');
  return `/wiki/${rel.split('/').map(encodeURIComponent).join('/')}`;
};

/** Inverse of `wikiPageHref`; the router has already decoded the catch-all segments. */
export const wikiPagePath = (segments: readonly string[]): string =>
  `${WIKI_FOLDER}/${segments.join('/')}.md`;

export interface WikiPage {
  path: string;
  title: string;
  tags: string[];
  content: string;
}

export type WikiSegment =
  | { type: 'text'; text: string }
  /** `path` is null when no page matches the link target. */
  | { type: 'link'; label: string; target: string; path: string | null };

const WIKILINK = /\[\[([^[\]\n]+?)\]\]/g;
// A `[[x]]` inside code is an example, not a link.
const CODE = /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`)/;

const unquote = (value: string) => value.trim().replace(/^(["'])(.*)\1$/, '$2');

export const parseWikiFrontmatter = (content: string): { title?: string; tags: string[] } => {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content)?.[1];
  const meta: { title?: string; tags: string[] } = { tags: [] };
  if (!block) return meta;
  for (const line of block.split(/\r?\n/)) {
    const m = /^(\w+):\s*(.*)$/.exec(line);
    if (m?.[1] === 'title') meta.title = unquote(m[2] ?? '');
    else if (m?.[1] === 'tags') {
      meta.tags = (m[2] ?? '')
        .replace(/^\[|\]$/g, '')
        .split(',')
        .map(unquote)
        .filter(Boolean);
    }
  }
  return meta;
};

const slug = (value: string) =>
  value
    .toLowerCase()
    .replace(/\.md$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const splitLink = (inner: string) => {
  const [target = '', label] = inner.split('|');
  const page = (target.split('#')[0] ?? '').trim();
  return { target: page, label: (label ?? target).trim() };
};

export const tokenizeWikiLinks = (content: string): WikiSegment[] => {
  const out: WikiSegment[] = [];
  content.split(CODE).forEach((part, i) => {
    if (i % 2 === 1) {
      out.push({ type: 'text', text: part });
      return;
    }
    let last = 0;
    for (const m of part.matchAll(WIKILINK)) {
      const { target, label } = splitLink(m[1] ?? '');
      if (!target) continue;
      if (m.index > last) out.push({ type: 'text', text: part.slice(last, m.index) });
      out.push({ type: 'link', label, target, path: null });
      last = m.index + m[0].length;
    }
    if (last < part.length) out.push({ type: 'text', text: part.slice(last) });
  });
  return out;
};

export interface WikiDeps {
  files?: ContentFiles;
}

export class WikiScreenController {
  private readonly files: ContentFiles;
  private pages: WikiPage[] = [];
  private tagFilter: string | null = null;

  constructor({ files }: WikiDeps = {}) {
    this.files = files ?? githubContentFiles;
  }

  /** Bumps whenever the page set is replaced, so views can memoize on it. */
  revision = 0;

  private wikiPaths(): string[] {
    const prefix = `${WIKI_FOLDER}/`;
    return this.files
      .tree()
      .filter((i) => i.type !== 'tree' && i.path.startsWith(prefix) && i.path.endsWith('.md'))
      .map((i) => i.path)
      .sort();
  }

  private pageOf(path: string, content: string): WikiPage {
    const meta = parseWikiFrontmatter(content);
    return {
      path,
      title: meta.title || basename(path).replace(/\.md$/, ''),
      tags: meta.tags,
      content,
    };
  }

  /**
   * Synchronous first paint from in-memory copies, only while no pages are held yet.
   * True when every wiki page was cached, so the list is whole and needs no spinner.
   */
  loadCached(): boolean {
    const paths = this.wikiPaths();
    const pages: WikiPage[] = [];
    for (const path of paths) {
      const content = this.files.peek?.(path);
      if (content !== null && content !== undefined) pages.push(this.pageOf(path, content));
    }
    if (this.pages.length === 0 && pages.length > 0) this.setPages(pages);
    return paths.length > 0 && pages.length === paths.length;
  }

  /** 'same' when the pages are identical to what was held, so a view need not re-render. */
  async load(): Promise<'changed' | 'same'> {
    await this.files.refresh();
    const pages = await Promise.all(
      this.wikiPaths().map(async (path): Promise<WikiPage | null> => {
        try {
          return this.pageOf(path, await this.files.read(path));
        } catch {
          return null;
        }
      }),
    );
    const next = pages.filter((p): p is WikiPage => p !== null);
    const same =
      next.length === this.pages.length &&
      next.every((p, i) => p.path === this.pages[i]?.path && p.content === this.pages[i]?.content);
    if (same) return 'same';
    this.setPages(next);
    return 'changed';
  }

  private setPages(pages: WikiPage[]): void {
    this.pages = pages;
    this.revision += 1;
  }

  allTags(): string[] {
    return [...new Set(this.pages.flatMap((p) => p.tags))].sort();
  }

  setTag(tag: string | null): void {
    this.tagFilter = tag;
  }

  /** Pages carrying the active tag, or all of them. */
  list(): WikiPage[] {
    const tag = this.tagFilter;
    return tag ? this.pages.filter((p) => p.tags.includes(tag)) : this.pages;
  }

  page(path: string): WikiPage | undefined {
    return this.pages.find((p) => p.path === path);
  }

  /** Finds the page a link points at: path, filename, slug, then title; a sibling page wins ties. */
  resolve(target: string, fromPath = ''): string | null {
    const wanted = target.trim();
    if (!wanted) return null;
    const exact = this.pages.find((p) => p.path === wanted || p.path === `${wanted}.md`);
    if (exact) return exact.path;
    const wantedSlug = slug(basename(wanted));
    const matches = this.pages.filter(
      (p) => slug(basename(p.path)) === wantedSlug || slug(p.title) === wantedSlug,
    );
    const here = dirname(fromPath);
    return (matches.find((p) => dirname(p.path) === here) ?? matches[0])?.path ?? null;
  }

  /** A page's content split into text and resolved `[[wikilink]]` segments. */
  render(path: string): WikiSegment[] {
    const page = this.page(path);
    if (!page) return [];
    return tokenizeWikiLinks(page.content).map((s) =>
      s.type === 'link' ? { ...s, path: this.resolve(s.target, path) } : s,
    );
  }

  /** Pages whose wikilinks resolve to `path`, sorted. */
  backlinks(path: string): WikiPage[] {
    return this.pages
      .filter(
        (p) =>
          p.path !== path &&
          tokenizeWikiLinks(p.content).some(
            (s) => s.type === 'link' && this.resolve(s.target, p.path) === path,
          ),
      )
      .sort((a, b) => a.path.localeCompare(b.path));
  }
}
