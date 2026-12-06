import { authStore, enterDemoMode, getCoreStorage } from '@kaihuman/core';
import { sha256 } from '@noble/hashes/sha2.js';
import { APP_SCHEME, parseDeepLink } from '../navigation/routes.js';

/** Where the auth-worker sends the browser when `client=mobile`; the auth session watches for it. */
export const AUTH_CALLBACK_URL = `${APP_SCHEME}://auth/callback`;

/** Structural subset of expo-web-browser's `WebBrowserAuthSessionResult`. */
export type AuthSessionResult =
  | { type: 'success'; url: string }
  | { type: 'cancel' | 'dismiss' | 'locked' | 'opened' };

export type BrowserAuthOutcome = 'signed-in' | 'cancelled' | 'no-token';

export type OpenAuthSession = (url: string, redirectUrl: string) => Promise<AuthSessionResult>;

const base64url = (bytes: Uint8Array): string => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** 32 random bytes as base64url (43 characters), like core's web `login()`. */
export const createVerifier = (): string => base64url(crypto.getRandomValues(new Uint8Array(32)));

/**
 * The S256 challenge. Synchronous with @noble/hashes because the native crypto polyfill has no
 * `subtle.digest`, which core's WebCrypto version needs.
 */
export const challengeOf = (verifier: string): string =>
  base64url(sha256(new TextEncoder().encode(verifier)));

/**
 * Login view-model. `gatewayUrl` is the auth-worker `/login` endpoint. The PKCE verifier lives
 * only in this object's memory, so only the sign-in this app started can be finished (H2).
 */
export class LoginScreenController {
  private verifier: string | null = null;
  /** The redemption of the current sign-in; Android can deliver its callback twice. */
  private redemption: Promise<boolean> | null = null;

  constructor(
    private readonly gatewayUrl: string,
    private readonly newVerifier: () => string = createVerifier,
  ) {}

  /** URL to open in the system browser; `client=mobile` makes the worker redirect to the app scheme. */
  buildLoginUrl(): string {
    this.verifier = this.newVerifier();
    this.redemption = null;
    const url = new URL(this.gatewayUrl);
    url.searchParams.set('client', 'mobile');
    url.searchParams.set('code_challenge', challengeOf(this.verifier));
    return url.toString();
  }

  /**
   * Handles `kaihuman://auth/callback?code=...` of the sign-in started here. Without a pending
   * verifier every callback is ignored; a token in the URL is never accepted. True when signed in.
   */
  handleDeepLink(url: string): Promise<boolean> {
    if (parseDeepLink(url)?.name !== 'auth-callback') return Promise.resolve(false);
    const verifier = this.verifier;
    if (!verifier) return this.redemption ?? Promise.resolve(false);
    // Consumed before the request, so a second delivery of the callback cannot redeem again.
    this.verifier = null;
    this.redemption = authStore.redeemCallbackUrl(
      url,
      verifier,
      new URL('/token', this.gatewayUrl).toString(),
    );
    return this.redemption;
  }

  /** Feeds an auth-session result into the same path as the deep-link handler. */
  async handleAuthResult(result: AuthSessionResult): Promise<BrowserAuthOutcome> {
    if (result.type !== 'success') return 'cancelled';
    return (await this.handleDeepLink(result.url)) ? 'signed-in' : 'no-token';
  }

  async signInWithBrowser(open: OpenAuthSession): Promise<BrowserAuthOutcome> {
    return this.handleAuthResult(await open(this.buildLoginUrl(), AUTH_CALLBACK_URL));
  }

  /** Sign in with a personal access token; blank input is rejected. */
  signInWithToken(token: string): boolean {
    const trimmed = token.trim();
    if (!trimmed) return false;
    // Like the OAuth callback: a persisted logout flag would wipe this token on the next launch.
    getCoreStorage().removeItem('lifeos_logged_out');
    // A PAT does not expire like a GitHub App token: drop any refresh token of the last sign-in.
    authStore.setSession({ accessToken: trimmed });
    return true;
  }

  enterDemo(): void {
    enterDemoMode();
  }
}
