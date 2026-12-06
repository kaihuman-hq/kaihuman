/**
 * A worker under test: fake D1 and R2, production limits, a movable clock and a stubbed
 * GitHub check-token endpoint that maps bearer tokens to user ids.
 */

import { vi } from 'vitest';
import { clearAuthCache } from '../auth.js';
import type { EventRow, FileRecord } from '../db.js';
import type { Env } from '../env.js';
import { handle } from '../index.js';
import { FakeD1, FakeR2 } from './fakes.js';

export const BASE = 'https://docs.kaihuman.com';
export const CONSOLE = 'https://app.kaihuman.com';

/**
 * Names of bearer tokens the GitHub stub knows. `gho_down` makes GitHub answer 500. A name is
 * padded to a token of the real shape, which the worker requires before calling GitHub.
 */
export const USERS = { gho_alice: 101, gho_bob: 202 } as const;
export type UserToken = keyof typeof USERS | 'gho_down' | 'gho_unknown';

export const bearerOf = (name: UserToken): string => name.padEnd(40, 'x');
const CLIENT_ID = 'Iv1.testclientid';
const CLIENT_SECRET = 'test-client-secret';

export interface CallOptions {
  token?: UserToken | null;
  headers?: Record<string, string>;
  /** A Uint8Array gets a matching Content-Length unless `headers` sets one; a stream gets none. */
  body?: Uint8Array | ReadableStream<Uint8Array>;
}

export function makeWorld() {
  clearAuthCache();
  const db = new FakeD1();
  const files = new FakeR2();
  const env: Env = {
    DB: db,
    FILES: files,
    CONSOLE_ORIGINS: `${CONSOLE}, http://localhost:4300`,
    QUOTA_BYTES: '524288000',
    MAX_BYTES: '10485760',
    UPLOADS_PER_HOUR: '30',
    ABUSE_EMAIL: 'abuse@kaihuman.com',
    GITHUB_CLIENT_ID: CLIENT_ID,
    GITHUB_CLIENT_SECRET: CLIENT_SECRET,
  };
  // What `ctx.waitUntil` was given, so a test can wait for work the response did not.
  const background: Promise<unknown>[] = [];
  const ctx = { waitUntil: (promise: Promise<unknown>) => void background.push(promise) };
  const settle = () => Promise.allSettled(background);
  const clock = { now: Date.parse('2026-11-02T10:00:00.000Z') };
  const known = new Map(
    Object.entries(USERS).map(([name, id]) => [bearerOf(name as UserToken), { id, name }]),
  );
  const gitHub = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const auth = new Headers(init?.headers).get('Authorization');
    const ourApp = `https://api.github.com/applications/${CLIENT_ID}/token`;
    if (String(input) !== ourApp || auth !== `Basic ${btoa(`${CLIENT_ID}:${CLIENT_SECRET}`)}`) {
      return Response.json({ message: 'Requires authentication' }, { status: 401 });
    }
    const token = (JSON.parse(String(init?.body)) as { access_token: string }).access_token;
    if (token === bearerOf('gho_down')) return new Response('boom', { status: 500 });
    const user = known.get(token);
    if (!user) return Response.json({ message: 'Not Found' }, { status: 404 });
    return Response.json({ user: { id: user.id, login: user.name.slice(4) } });
  });

  function call(method: string, path: string, options: CallOptions = {}): Promise<Response> {
    const headers = new Headers({ Origin: CONSOLE, ...options.headers });
    const token = options.token === undefined ? 'gho_alice' : options.token;
    if (token) headers.set('Authorization', `Bearer ${bearerOf(token)}`);
    const body = options.body;
    if (body instanceof Uint8Array && !headers.has('Content-Length')) {
      headers.set('Content-Length', String(body.byteLength));
    }
    // `duplex` is required by Node for stream bodies and missing from the DOM typings.
    const init = { method, headers, body: body as BodyInit | undefined, duplex: 'half' };
    const request = new Request(`${BASE}${path}`, init as RequestInit);
    return handle(request, env, { fetch: gitHub as typeof fetch, now: () => clock.now, ctx });
  }

  /** Uploads `size` bytes (or the given body) with valid headers unless overridden. */
  function upload(size: number, options: CallOptions = {}): Promise<Response> {
    return call('POST', '/api/files', {
      ...options,
      body: options.body ?? new Uint8Array(size).fill(7),
      headers: {
        'X-KH-Kind': 'pdf',
        'X-KH-Label': '2026-001.pdf',
        'X-KH-Business': 'Acme%20GmbH',
        ...options.headers,
      },
    });
  }

  /** A files row (and, unless `object` is null, its R2 object) written straight to the fakes. */
  function seedFile(
    row: Partial<FileRecord> & Pick<FileRecord, 'token' | 'user_id'>,
    object: Uint8Array | null = new Uint8Array(40).fill(3),
  ): FileRecord {
    const file: FileRecord = {
      label: '2026-001',
      business: 'Acme GmbH',
      kind: 'pdf',
      size: object?.byteLength ?? 40,
      created_at: '2026-11-01T09:00:00.000Z',
      expires_at: null,
      revoked_at: null,
      pending: false,
      github_login: 'alice',
      ...row,
    };
    db.tables.files.push(file);
    if (object) files.objects.set(`${file.user_id}/${file.token}`, object);
    return file;
  }

  function seedEvent(row: Partial<EventRow> & Pick<EventRow, 'id' | 'token' | 'user_id'>) {
    db.tables.events.push({ at: '2026-11-01T12:00:00.000Z', client: 'browser', ...row });
  }

  /** A public request: no Origin, no Authorization. */
  function visit(method: string, path: string, headers: Record<string, string> = {}) {
    const request = new Request(`${BASE}${path}`, { method, headers });
    return handle(request, env, { fetch: gitHub as typeof fetch, now: () => clock.now, ctx });
  }

  return { db, files, env, clock, gitHub, settle, call, upload, seedFile, seedEvent, visit };
}

/** A 22-character token made of one repeated character, for seeded files. */
export const tokenOf = (c: string): string => c.repeat(22);

/**
 * A body stream that yields `chunks` chunks of `chunkSize` bytes and counts how many were
 * pulled; a zero high-water mark means nothing is pulled until the worker reads.
 */
export function countingStream(chunks: number, chunkSize: number) {
  const counter = { pulls: 0 };
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        if (counter.pulls >= chunks) {
          controller.close();
          return;
        }
        counter.pulls++;
        controller.enqueue(new Uint8Array(chunkSize).fill(9));
      },
    },
    { highWaterMark: 0 },
  );
  return { stream, counter };
}

export type World = ReturnType<typeof makeWorld>;
