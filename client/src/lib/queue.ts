import { get, set } from 'idb-keyval';
import { ApiError, NetworkError, request } from './api';

/**
 * Offline action queue.
 * Every queued write carries a client-generated UUID (client_id) that the server treats as an
 * idempotency key, so replaying after a dropped response can never double-register or double-claim.
 */

export interface QueuedAction {
  id: string;
  method: 'POST' | 'PUT' | 'DELETE';
  path: string;
  body?: unknown;
  label: string;
  createdAt: number;
}
export interface SyncIssue {
  id: string;
  label: string;
  message: string;
  at: number;
}

const QKEY = 'queue';
const IKEY = 'issues';
const subs = new Set<() => void>();
export const subscribe = (fn: () => void) => {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
};
const emit = () => subs.forEach((f) => f());

export function uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  });
}

// Serialize read-modify-write cycles on IndexedDB.
let chain: Promise<unknown> = Promise.resolve();
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const next = chain.then(fn, fn);
  chain = next.catch(() => undefined);
  return next;
}

export const getQueue = async (): Promise<QueuedAction[]> => (await get(QKEY)) ?? [];
export const getIssues = async (): Promise<SyncIssue[]> => (await get(IKEY)) ?? [];

const push = (a: QueuedAction) =>
  locked(async () => {
    await set(QKEY, [...(await getQueue()), a]);
  }).then(emit);

const remove = (id: string) =>
  locked(async () => {
    await set(QKEY, (await getQueue()).filter((a) => a.id !== id));
  });

const addIssue = (i: SyncIssue) =>
  locked(async () => {
    await set(IKEY, [i, ...(await getIssues())].slice(0, 50));
  });

export const clearIssues = () => locked(() => set(IKEY, [])).then(emit);

export type MutateResult<T> = { queued: false; data: T } | { queued: true };

/** Send now if possible; otherwise store on this device and sync later. */
export async function mutate<T = any>(
  label: string,
  method: 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<MutateResult<T>> {
  if (navigator.onLine) {
    try {
      return { queued: false, data: await request<T>(method, path, body) };
    } catch (e) {
      if (!(e instanceof NetworkError)) throw e;
    }
  }
  await push({ id: uuid(), method, path, body, label, createdAt: Date.now() });
  return { queued: true };
}

let flushing = false;
export async function flush(): Promise<void> {
  if (flushing) return;
  flushing = true;
  let changed = false;
  try {
    for (const a of await getQueue()) {
      try {
        await request(a.method, a.path, a.body);
        await remove(a.id);
        changed = true;
      } catch (e) {
        // Connection / server trouble / bad key: keep the action and try again later.
        if (e instanceof NetworkError) break;
        if (e instanceof ApiError && (e.status >= 500 || e.status === 401)) break;
        // The server rejected it for good (duplicate claim, center full, ...). Surface it to staff.
        await remove(a.id);
        await addIssue({ id: a.id, label: a.label, message: (e as Error).message, at: Date.now() });
        changed = true;
      }
    }
  } finally {
    flushing = false;
    if (changed) emit();
  }
}
