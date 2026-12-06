import { authStore } from '@kaihuman/core';
import Constants from 'expo-constants';
import { logoutEndpointFor } from '../sync/token-refresh.js';

// Same source as app/login.tsx; the worker's `/logout` sits next to its `/login`.
export const DEFAULT_GATEWAY = 'https://auth.kaihuman.com/login';

export const authGateway = (): string =>
  ((Constants as { expoConfig?: { extra?: Record<string, unknown> } | null }).expoConfig?.extra
    ?.authGatewayUrl as string | undefined) ?? DEFAULT_GATEWAY;

/**
 * Every native sign-out goes through here: the bundle has no Vite env, so core needs the worker's
 * `/logout` named. Revocation is best effort inside core; it never delays or blocks sign-out.
 */
export function signOut(): void {
  authStore.logout(logoutEndpointFor(authGateway()));
}
