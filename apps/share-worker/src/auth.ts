/**
 * Identifies the caller by their GitHub token. The token is sent only to GitHub, never logged
 * or stored; the cache holds its SHA-256 so a memory dump does not reveal it.
 *
 * GitHub's check-token endpoint answers only for tokens issued to our OAuth app, so a token
 * harvested by some other app is refused. Personal access tokens are refused too.
 */

import type { Env } from './env.js';
import { error } from './respond.js';

// Short, so a token the user revoked on GitHub stops working within a minute.
const CACHE_MS = 60_000;
const REJECTED_MS = 60_000;
const CACHE_LIMIT = 1000;
const SIGN_IN_AGAIN = 'Sign in to kaihuman again.';
const GITHUB_DOWN = 'GitHub is not reachable.';
// GitHub login syntax: alphanumerics and single hyphens, at most 39 characters.
const LOGIN_SHAPE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
// OAuth user tokens (`gho_`) and GitHub App user tokens (`ghu_`). Checked before any network
// call so a random bearer cannot make the worker send requests to GitHub.
const TOKEN_SHAPE = /^gh[ou]_[A-Za-z0-9_]{20,255}$/;

export interface AuthUser {
  id: number;
  /** The login GitHub reports for the token; safe to show, it matches GitHub's login syntax. */
  login: string;
}

interface Entry<T> {
  value: T;
  until: number;
}

const users = new Map<string, Entry<AuthUser>>();
// Tokens GitHub refused, so a client retrying a garbage bearer does not reach GitHub each time.
const rejected = new Map<string, Entry<true>>();

/** For tests: the cache lives in module memory, as it does per isolate in production. */
export function clearAuthCache(): void {
  users.clear();
  rejected.clear();
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function bearer(request: Request): string | null {
  const match = /^Bearer ([^\s]{1,512})$/.exec(request.headers.get('Authorization') ?? '');
  return match?.[1] ?? null;
}

function remember<T>(
  cache: Map<string, Entry<T>>,
  key: string,
  value: T,
  now: number,
  ttl: number,
): void {
  if (cache.size >= CACHE_LIMIT) {
    for (const [k, entry] of cache) if (entry.until <= now) cache.delete(k);
    // Still full of live entries: drop the oldest rather than grow without bound.
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
  }
  cache.set(key, { value, until: now + ttl });
}

function lookup<T>(cache: Map<string, Entry<T>>, key: string, now: number): T | undefined {
  const entry = cache.get(key);
  return entry && entry.until > now ? entry.value : undefined;
}

export async function authUser(
  request: Request,
  env: Env,
  fetchImpl: typeof fetch = fetch,
  now: () => number = Date.now,
): Promise<AuthUser | Response> {
  const token = bearer(request);
  if (!token || !TOKEN_SHAPE.test(token)) return error(SIGN_IN_AGAIN, 401);

  const key = await sha256(token);
  const cached = lookup(users, key, now());
  if (cached !== undefined) return cached;
  if (lookup(rejected, key, now())) return error(SIGN_IN_AGAIN, 401);

  let response: Response;
  try {
    const clientId = encodeURIComponent(env.GITHUB_CLIENT_ID);
    response = await fetchImpl(`https://api.github.com/applications/${clientId}/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${btoa(`${env.GITHUB_CLIENT_ID}:${env.GITHUB_CLIENT_SECRET}`)}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'kaihuman-share',
      },
      body: JSON.stringify({ access_token: token }),
    });
  } catch {
    return error(GITHUB_DOWN, 502);
  }
  // 404: not a live token of our app. 422: GitHub rejected the token value.
  if (response.status === 404 || response.status === 422) {
    remember(rejected, key, true as const, now(), REJECTED_MS);
    return error(SIGN_IN_AGAIN, 401);
  }
  if (!response.ok) return error(GITHUB_DOWN, 502);

  const body = (await response.json().catch(() => null)) as {
    user?: { id?: unknown; login?: unknown };
  } | null;
  const id = body?.user?.id;
  const login = body?.user?.login;
  if (typeof id !== 'number' || !Number.isSafeInteger(id)) return error(GITHUB_DOWN, 502);
  // The login is shown to recipients, so only the shape GitHub itself allows gets through.
  if (typeof login !== 'string' || !LOGIN_SHAPE.test(login)) return error(GITHUB_DOWN, 502);

  const user = { id, login };
  remember(users, key, user, now(), CACHE_MS);
  return user;
}
