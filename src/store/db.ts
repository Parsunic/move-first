/** Progress lives in this browser, in IndexedDB. Falls back to memory if storage is blocked. */
import { openDB, type IDBPDatabase } from 'idb';
import type { Attempt } from '../core/trainer';

let db: Promise<IDBPDatabase | null> | undefined;
const memory: Attempt[] = [], kv = new Map<string, unknown>();
const open = () => (db ??= openDB('move-first', 1, {
  upgrade(d) {
    const s = d.createObjectStore('attempts', { autoIncrement: true });
    s.createIndex('key', 'key'); s.createIndex('at', 'at');
    d.createObjectStore('kv');
  },
}).catch(() => null));

export async function loadAttempts(): Promise<Attempt[]> { const d = await open(); return d ? d.getAll('attempts') : [...memory]; }
export async function saveAttempt(a: Attempt) { const d = await open(); if (d) await d.add('attempts', a); else memory.push(a); }
export async function getValue<T>(k: string): Promise<T | undefined> { const d = await open(); return (d ? await d.get('kv', k) : kv.get(k)) as T | undefined; }
export async function setValue(k: string, v: unknown) { const d = await open(); if (d) await d.put('kv', v, k); else kv.set(k, v); }

let asked = false;
/** Asks the browser not to clear saved progress when it needs space. */
export function keepData() { if (!asked) { asked = true; void navigator.storage?.persist?.().catch(() => false); } }
