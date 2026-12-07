import { authStore, demoMode, enterDemoMode } from '@kaihuman/core';
import { parseDeepLink, type Route, routeQuery } from '../navigation/routes.js';
import { parseTodoRef, todoDetailHref } from '../screens/todo-detail.js';

/** Enters demo mode unless already in it, so a deep link plus its route file do not reseed twice. */
export function enterDemoOnce(): void {
  if (!demoMode.value) enterDemoMode();
}

export const routeToHref = (route: Route): string => {
  switch (route.name) {
    case 'auth-callback':
      return '/';
    case 'quick-capture':
      return routeQuery(`/quick-${route.kind}`, { idea: route.idea, text: route.text });
    case 'ideas':
      return routeQuery('/ideas', { status: route.status });
    case 'board':
      // Widget and notification links name one todo: open it, unless the link also scopes a milestone.
      if (route.item && !route.milestone && parseTodoRef(route.item)) {
        return todoDetailHref(route.item);
      }
      return routeQuery('/board', { milestone: route.milestone, item: route.item });
    case 'inbox': // no dedicated inbox screen yet; the board lists inbox items
      return '/board';
    case 'demo':
      return '/dashboard';
    case 'search':
      return routeQuery('/search', { q: route.q });
    case 'file':
      return `/files/${route.path.split('/').map(encodeURIComponent).join('/')}`;
    case 'today':
      return '/dashboard';
    case 'capture':
      return '/capture';
    case 'scan':
      return routeQuery('/scan', { kind: route.kind, text: route.text });
    case 'weekly-review':
      return '/weekly-review';
  }
};

/**
 * Where a URL came from: `link` is the OS (any app or page can send one), `pending` is the URL
 * our widget and intents stored in the shared container, or a notification we scheduled.
 */
export type LinkSource = 'link' | 'pending';

/**
 * Routes one incoming URL; unknown URLs are ignored. A sign-in callback is never acted on here:
 * only the login screen that holds the PKCE verifier redeems it (H2). `demo` replaces the
 * session, so it only works while signed out and never from a stored URL (N5, M9).
 */
export function handleUrl(
  url: string,
  navigate: (href: string) => void,
  source: LinkSource = 'pending',
): void {
  const route = parseDeepLink(url);
  if (!route || route.name === 'auth-callback') return;
  if (route.name === 'demo') {
    if (source === 'pending' || authStore.token.value !== null) return;
    enterDemoOnce();
  }
  navigate(routeToHref(route));
}

/** Consumes the URL a widget intent stored for us, if any. Returns true when one was consumed. */
export function handlePendingUrl(
  consume: () => string | null,
  navigate: (href: string) => void,
): boolean {
  const url = consume();
  if (!url) return false;
  handleUrl(url, navigate, 'pending');
  return true;
}

export interface LinkDeps {
  consumePendingUrl: () => string | null;
  getInitialUrl: () => Promise<string | null>;
  onUrl: (listener: (url: string) => void) => () => void;
  onForeground: (listener: () => void) => () => void;
  navigate: (href: string) => void;
}

export function startLinkHandling(deps: LinkDeps): () => void {
  const pending = () => handlePendingUrl(deps.consumePendingUrl, deps.navigate);
  pending();
  void deps.getInitialUrl().then((url) => {
    if (url) handleUrl(url, deps.navigate, 'link');
  });
  const offUrl = deps.onUrl((url) => handleUrl(url, deps.navigate, 'link'));
  const offForeground = deps.onForeground(pending);
  return () => {
    offUrl();
    offForeground();
  };
}
