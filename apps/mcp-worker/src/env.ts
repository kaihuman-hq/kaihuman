import type { OAuthHelpers } from '@cloudflare/workers-oauth-provider';

export interface Env {
  /** Where the OAuth library keeps clients, grants and tokens (hashed or encrypted). */
  OAUTH_KV: unknown;
  /** Injected by the OAuth library. */
  OAUTH_PROVIDER: OAuthHelpers;
  /** Where the worker is served, without a trailing slash. */
  PUBLIC_ORIGIN: string;
  /** Client id of the GitHub App (or OAuth app) made for this worker. Secret. */
  GITHUB_CLIENT_ID: string;
  /** Secret. */
  GITHUB_CLIENT_SECRET: string;
  /** Where users add repositories to the GitHub App; shown when it can reach none. Optional. */
  GITHUB_INSTALL_URL?: string;
}

/** What GitHub gives for a sign-in. Expiry and refresh token only exist for GitHub Apps. */
export interface GithubTokens {
  accessToken: string;
  refreshToken?: string;
  /** Epoch ms. */
  expiresAt?: number;
}

/** Stored with each grant, encrypted by the OAuth library with a key only the token holds. */
export interface Props {
  github: GithubTokens;
  /** `owner/name` of the one repository this connection works on. */
  repo: string;
  branch: string;
  /** IANA zone that decides what "today" and "now" mean. */
  timeZone: string;
}

/** The part of the Workers runtime context the worker uses; `props` is set by the OAuth library. */
export interface WorkerContext {
  props: unknown;
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}
