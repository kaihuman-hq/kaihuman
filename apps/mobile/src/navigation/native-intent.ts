import { routeToHref } from '../runtime/pending-url.js';
import { APP_SCHEME, parseDeepLink } from './routes.js';

/**
 * expo-router's hook for every URL the OS hands the app (see `app/+native-intent.ts`). Without it
 * each route file is a deep link; with it only what `parseDeepLink` accepts reaches a screen (N4).
 * Pure: the link handler in `pending-url.ts` does the side effects (demo mode).
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  // Expo Go and some launches pass a bare path instead of the full `kaihuman://` URL.
  const url = path.startsWith('/') ? `${APP_SCHEME}://${path.slice(1)}` : path;
  const route = parseDeepLink(url);
  return route ? routeToHref(route) : '/';
}
