/**
 * The daily sweep: removes what nobody can reach any more, so storage and the database do not
 * grow without bound. Expired files, files revoked more than 30 days ago, and reservations
 * whose upload never finished (pending for over an hour).
 */

import { deleteFilesAndEvents, staleFiles } from './db.js';
import { type Env, objectKey } from './env.js';

const HOUR_MS = 3_600_000;
const REVOKED_KEEP_MS = 30 * 24 * HOUR_MS;
const PENDING_KEEP_MS = HOUR_MS;
// D1 allows 100 bound parameters per statement and 1000 keys per R2 delete.
const BATCH = 100;

export async function sweep(env: Env, nowMs: number): Promise<void> {
  const cutoffs = {
    today: new Date(nowMs).toISOString().slice(0, 10),
    revokedBefore: new Date(nowMs - REVOKED_KEEP_MS).toISOString(),
    pendingBefore: new Date(nowMs - PENDING_KEEP_MS).toISOString(),
  };
  for (;;) {
    const stale = await staleFiles(env.DB, cutoffs, BATCH);
    if (stale.length === 0) return;
    // Objects first: a row left behind is retried next time, an object left behind is lost.
    await env.FILES.delete(stale.map((f) => objectKey(f.user_id, f.token)));
    await deleteFilesAndEvents(
      env.DB,
      stale.map((f) => f.token),
    );
  }
}
