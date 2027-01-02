import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Workers always run in UTC and `clock.ts` relies on it, so the tests do too.
process.env.TZ = 'UTC';

export default defineConfig({
  resolve: {
    alias: {
      // Only exists inside workerd; the OAuth library needs its `WorkerEntrypoint` class.
      'cloudflare:workers': fileURLToPath(
        new URL('./src/testing/cloudflare-workers.ts', import.meta.url),
      ),
    },
  },
  test: {
    env: { TZ: 'UTC' },
    // Inlined so the alias above also applies inside the library.
    server: { deps: { inline: ['@cloudflare/workers-oauth-provider'] } },
  },
});
