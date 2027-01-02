/** The few GitHub calls the connector makes. Tokens go to GitHub only and are never logged. */

import type { Env, GithubTokens } from './env.js';
import { ToolError } from './errors.js';

const API = 'https://api.github.com';
const WEB = 'https://github.com';
const WRITE_ATTEMPTS = 5;
const MAX_LISTED_REPOS = 500;

export interface Repo {
  fullName: string;
  defaultBranch: string;
}

export interface TreeFile {
  path: string;
  sha: string;
}

const headers = (token: string): Record<string, string> => ({
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'kaihuman-mcp',
});

// ─── Sign-in ─────────────────────────────────────────────────────────────────

export const callbackUrl = (origin: string): string => `${origin}/callback`;

export function githubAuthorizeUrl(
  env: Env,
  origin: string,
  state: string,
  challenge: string,
): string {
  const url = new URL(`${WEB}/login/oauth/authorize`);
  url.search = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: callbackUrl(origin),
    // A GitHub App ignores the scope (its permissions are fixed); an OAuth app needs it.
    scope: 'repo',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString();
  return url.toString();
}

export type TokenResult =
  | { kind: 'ok'; tokens: GithubTokens }
  /** `error` is GitHub's code, such as `bad_refresh_token`. */
  | { kind: 'refused'; error: string }
  | { kind: 'unavailable' };

/** Trades a one-time code or a refresh token for tokens. */
export async function githubTokens(
  env: Env,
  params: Record<string, string>,
  now = Date.now(),
): Promise<TokenResult> {
  const response = await fetch(`${WEB}/login/oauth/access_token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'kaihuman-mcp',
    },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      ...params,
    }),
  }).catch(() => null);
  if (!response?.ok) return { kind: 'unavailable' };
  // GitHub answers 200 with `error` for a bad or reused code or refresh token.
  const body = (await response.json().catch(() => null)) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
  } | null;
  if (!body) return { kind: 'unavailable' };
  if (!body.access_token) return { kind: 'refused', error: body.error ?? 'unknown' };
  return {
    kind: 'ok',
    tokens: {
      accessToken: body.access_token,
      ...(body.refresh_token ? { refreshToken: body.refresh_token } : {}),
      ...(body.expires_in ? { expiresAt: now + body.expires_in * 1000 } : {}),
    },
  };
}

async function getJson<T>(token: string, path: string): Promise<T> {
  const response = await fetch(`${API}${path}`, { headers: headers(token) });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${path}`);
  return (await response.json()) as T;
}

export async function githubUserId(token: string): Promise<string> {
  const user = await getJson<{ id: number }>(token, '/user');
  return String(user.id);
}

interface RawRepo {
  full_name: string;
  default_branch: string;
  archived?: boolean;
  permissions?: { push?: boolean };
}

async function allPages<T>(token: string, path: string, read: (body: T) => RawRepo[]) {
  const out: RawRepo[] = [];
  for (let page = 1; out.length < MAX_LISTED_REPOS; page++) {
    const sep = path.includes('?') ? '&' : '?';
    const items = read(await getJson<T>(token, `${path}${sep}per_page=100&page=${page}`));
    out.push(...items);
    if (items.length < 100) break;
  }
  return out;
}

/** Repositories the user can write to and, for a GitHub App, that the app was installed on. */
export async function writableRepos(token: string): Promise<Repo[]> {
  let raw: RawRepo[];
  if (token.startsWith('ghu_')) {
    const { installations } = await getJson<{ installations: { id: number }[] }>(
      token,
      '/user/installations?per_page=100',
    );
    const lists = await Promise.all(
      installations.map((i) =>
        allPages<{ repositories: RawRepo[] }>(
          token,
          `/user/installations/${i.id}/repositories`,
          (body) => body.repositories,
        ),
      ),
    );
    raw = lists.flat();
  } else {
    raw = await allPages<RawRepo[]>(token, '/user/repos?sort=pushed', (body) => body);
  }
  return raw
    .filter((r) => r.permissions?.push && !r.archived)
    .map((r) => ({ fullName: r.full_name, defaultBranch: r.default_branch }));
}

// ─── Files ───────────────────────────────────────────────────────────────────

const encodePath = (path: string): string => path.split('/').map(encodeURIComponent).join('/');

const fromBase64 = (value: string): string =>
  new TextDecoder().decode(Uint8Array.from(atob(value.replace(/\n/g, '')), (c) => c.charCodeAt(0)));

const toBase64 = (value: string): string => {
  let binary = '';
  for (const byte of new TextEncoder().encode(value)) binary += String.fromCharCode(byte);
  return btoa(binary);
};

/** One repository, read and written through the GitHub API; every write is one commit. */
export class RepoFiles {
  constructor(
    private readonly token: string,
    readonly repo: string,
    readonly branch: string,
    /** Waits between attempts; tests pass a no-op. */
    private readonly pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms)),
  ) {}

  private async request(path: string, init: RequestInit = {}): Promise<Response> {
    const response = await fetch(`${API}/repos/${this.repo}${path}`, {
      ...init,
      headers: { ...headers(this.token), 'Cache-Control': 'no-cache' },
    }).catch(() => null);
    if (!response || response.status >= 500) {
      throw new ToolError('GitHub is not reachable right now. Try again in a moment.');
    }
    if (response.status === 401) {
      throw new ToolError('GitHub access has ended. Reconnect the kaihuman connector.');
    }
    if (response.status === 429 || response.headers.get('x-ratelimit-remaining') === '0') {
      if (!response.ok) throw new ToolError('GitHub’s rate limit is reached. Try again later.');
    }
    if (response.status === 403) {
      throw new ToolError(`GitHub refused access to ${this.repo}. Check the connector’s access.`);
    }
    return response;
  }

  /** Every file in the repository. `truncated` when GitHub could not list them all. */
  async tree(): Promise<{ files: TreeFile[]; truncated: boolean }> {
    const response = await this.request(
      `/git/trees/${encodeURIComponent(this.branch)}?recursive=1`,
    );
    // 409: the repository has no commits yet.
    if (response.status === 409) return { files: [], truncated: false };
    if (!response.ok) throw new ToolError(`Could not list the files of ${this.repo}.`);
    const body = (await response.json()) as {
      truncated?: boolean;
      tree: { path: string; type: string; sha: string }[];
    };
    return {
      files: body.tree.filter((e) => e.type === 'blob').map(({ path, sha }) => ({ path, sha })),
      truncated: body.truncated === true,
    };
  }

  async blob(sha: string): Promise<string> {
    const response = await this.request(`/git/blobs/${sha}`);
    if (!response.ok) throw new ToolError('Could not read the file from GitHub.');
    return fromBase64(((await response.json()) as { content: string }).content);
  }

  /** The file at the head of the branch, or null when it does not exist. */
  async read(path: string): Promise<{ content: string; sha: string } | null> {
    const response = await this.request(
      `/contents/${encodePath(path)}?ref=${encodeURIComponent(this.branch)}`,
    );
    if (response.status === 404) return null;
    if (!response.ok) throw new ToolError(`Could not read ${path}.`);
    const body = (await response.json()) as { content?: string; encoding?: string; sha: string };
    // Over 1 MB the contents API sends no content. Reading that as empty would wipe the file.
    const content =
      body.encoding === 'base64' ? fromBase64(body.content ?? '') : await this.blob(body.sha);
    return { content, sha: body.sha };
  }

  /**
   * Applies `change` to the file's current text and commits the result. When someone else saved
   * in between, it re-reads and applies `change` again, so nobody's edit is overwritten.
   */
  async update(
    path: string,
    message: string,
    change: (current: string | null) => string,
  ): Promise<{ commit: string | null }> {
    for (let attempt = 1; ; attempt++) {
      const current = await this.read(path);
      const next = change(current?.content ?? null);
      if (current && next === current.content) return { commit: null };
      const response = await this.request(`/contents/${encodePath(path)}`, {
        method: 'PUT',
        body: JSON.stringify({
          message,
          content: toBase64(next),
          branch: this.branch,
          ...(current ? { sha: current.sha } : {}),
        }),
      });
      if (response.ok) {
        const body = (await response.json()) as { commit: { sha: string } };
        return { commit: body.commit.sha };
      }
      // 409: the branch or file moved. 422: the file was created since we looked.
      if (response.status !== 409 && response.status !== 422) {
        throw new ToolError(`GitHub did not accept the change to ${path} (${response.status}).`);
      }
      if (attempt >= WRITE_ATTEMPTS) {
        throw new ToolError(`${path} keeps changing. Nothing was saved; try again.`);
      }
      await this.pause(150 * attempt);
    }
  }
}
