/** Progress lives in this browser, in IndexedDB. Falls back to memory if storage is blocked. */
import { openDB, type IDBPDatabase } from 'idb';
import type { Attempt } from '../core/trainer';

let db: Promise<IDBPDatabase | null> | undefined;
const memory: Saved[] = [], kv = new Map<string, unknown>();
const open = () => (db ??= openDB('move-first', 1, {
  upgrade(d) {
    const s = d.createObjectStore('attempts', { autoIncrement: true });
    s.createIndex('key', 'key'); s.createIndex('at', 'at');
    d.createObjectStore('kv');
  },
}).catch(() => null));

/** `owner` is the account an answer belongs to. Answers from before the first sign-in have none until then. */
export type Saved = Attempt & { owner?: string };
/** The same on every device, so an answer is never counted twice. */
export const idOf = (a: Attempt) => `${a.session}-${a.at}-${a.ply}-${a.attempt}`;
const byTime = (a: Attempt, b: Attempt) => a.at - b.at || a.attempt - b.attempt;

/** The answers of whoever used this browser last. Another account's stay stored, but out of sight. */
export async function loadAttempts(): Promise<Saved[]> {
  const d = await open(), all: Saved[] = d ? await d.getAll('attempts') : [...memory], owner = await getValue<string>('owner');
  return all.filter((a) => !a.owner || a.owner === owner).sort(byTime);
}
export async function addAttempts(list: Attempt[], owner?: string) {
  const d = await open(), rows = list.map((a) => (owner ? { ...a, owner } : a));
  if (!d) { memory.push(...rows); return; }
  const t = d.transaction('attempts', 'readwrite'); for (const a of rows) void t.store.add(a); await t.done;
}
export async function saveAttempt(a: Attempt) { await addAttempts([a], await getValue<string>('owner')); }
/** Hands answers without an owner to this account, and returns all of its answers. */
export async function claim(owner: string): Promise<Saved[]> {
  const d = await open(); await setValue('owner', owner);
  if (!d) memory.forEach((a: Saved) => { a.owner ??= owner; });
  else {
    const t = d.transaction('attempts', 'readwrite');
    for (let c = await t.store.openCursor(); c; c = await c.continue()) if (!c.value.owner) void c.update({ ...c.value, owner });
    await t.done;
  }
  return loadAttempts();
}
export async function getValue<T>(k: string): Promise<T | undefined> { const d = await open(); return (d ? await d.get('kv', k) : kv.get(k)) as T | undefined; }
export async function setValue(k: string, v: unknown) { const d = await open(); if (d) await d.put('kv', v, k); else kv.set(k, v); }

let asked = false;
/** Asks the browser not to clear saved progress when it needs space. */
export function keepData() { if (!asked) { asked = true; void navigator.storage?.persist?.().catch(() => false); } }
