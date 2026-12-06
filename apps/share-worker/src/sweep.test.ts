import { describe, expect, it } from 'vitest';
import worker from './index.js';
import { sweep } from './sweep.js';
import { makeWorld, tokenOf } from './testing/world.js';

const DAY = 86_400_000;

describe('sweep', () => {
  it('deletes expired, long-revoked and stale pending files with their objects and events', async () => {
    const world = makeWorld();
    const now = world.clock.now;
    const iso = (ms: number) => new Date(now + ms).toISOString();
    const rows = {
      live: { token: tokenOf('l'), user_id: 101 },
      expired: { token: tokenOf('e'), user_id: 101, expires_at: '2026-11-01' },
      today: { token: tokenOf('t'), user_id: 101, expires_at: '2026-11-02' },
      oldRevoked: { token: tokenOf('o'), user_id: 202, revoked_at: iso(-31 * DAY) },
      newRevoked: { token: tokenOf('n'), user_id: 202, revoked_at: iso(-5 * DAY) },
      stalePending: {
        token: tokenOf('s'),
        user_id: 101,
        pending: true,
        created_at: iso(-2 * 3_600_000),
      },
      freshPending: { token: tokenOf('f'), user_id: 101, pending: true, created_at: iso(-600_000) },
    };
    for (const row of Object.values(rows)) world.seedFile(row);
    world.seedEvent({ id: 'ev1', token: rows.expired.token, user_id: 101 });
    world.seedEvent({ id: 'ev2', token: rows.live.token, user_id: 101 });

    await sweep(world.env, now);

    expect(world.db.tables.files.map((f) => f.token).sort()).toEqual(
      [rows.live, rows.today, rows.newRevoked, rows.freshPending].map((r) => r.token).sort(),
    );
    expect([...world.files.objects.keys()].sort()).toEqual(
      [rows.live, rows.today, rows.newRevoked, rows.freshPending]
        .map((r) => `${r.user_id}/${r.token}`)
        .sort(),
    );
    expect(world.db.tables.events.map((e) => e.id)).toEqual(['ev2']);
  });

  it('works through more files than one batch holds', async () => {
    const world = makeWorld();
    for (let i = 0; i < 250; i++) {
      world.seedFile({
        token: String(i).padStart(22, 'x'),
        user_id: 101,
        expires_at: '2026-10-01',
      });
    }
    await sweep(world.env, world.clock.now);
    expect(world.db.tables.files).toEqual([]);
    expect(world.files.objects.size).toBe(0);
  });

  it('runs from the scheduled handler', async () => {
    const world = makeWorld();
    world.seedFile({ token: tokenOf('e'), user_id: 101, expires_at: '2026-01-01' });
    const waiting: Promise<unknown>[] = [];

    worker.scheduled({}, world.env, { waitUntil: (p) => void waiting.push(p) });
    await Promise.all(waiting);

    expect(waiting).toHaveLength(1);
    expect(world.db.tables.files).toEqual([]);
  });
});
