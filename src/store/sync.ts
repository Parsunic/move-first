/** Optional sign-in. Without the two settings below the app works as before and shows nothing about accounts. */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Attempt } from '../core/trainer';
import { addAttempts, claim, getValue, idOf, setValue } from './db';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined, key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;
export const canSync = !!url && !!key;
const PAGE = 500, OVERLAP_MS = 60_000;

let client: Promise<SupabaseClient> | undefined;
const connect = () => (client ??= import('@supabase/supabase-js').then((m) => m.createClient(url!, key!, { auth: { storageKey: 'move-first-account' } })));

export type Status = 'idle' | 'syncing' | 'synced' | 'offline';
export interface Account { email: string | null; status: Status }
let now: Account = { email: null, status: 'idle' };
const listeners = new Set<() => void>();
const set = (v: Partial<Account>) => { now = { ...now, ...v }; listeners.forEach((l) => l()); };
export const account = { get: () => now, subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; } };

/** Sends an email with a six-digit code. The same email makes an account the first time. */
export async function sendCode(email: string) {
  const { error } = await (await connect()).auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin } });
  if (error) throw error;
}
export async function enterCode(email: string, token: string) {
  const { error } = await (await connect()).auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
}
/** Signs out on this device only. Progress stays here and in the account. */
export async function signOut() { await sync(); await (await connect()).auth.signOut({ scope: 'local' }); }

const real = (d: unknown): d is Attempt => { const a = d as Attempt; return !!a && typeof a.key === 'string' && typeof a.wanted === 'string' && typeof a.result === 'string' && typeof a.at === 'number'; };
let changed: () => void = () => {}, running: Promise<void> | undefined, again = false;

async function pass() {
  const c = await connect(), user = (await c.auth.getSession()).data.session?.user;
  if (!user) return;
  set({ status: 'syncing' });
  try {
    const local = await claim(user.id), have = new Set(local.map(idOf));
    const saved = new Set((await getValue<string[]>(`saved-${user.id}`)) ?? []);
    // Look a minute further back than last time, in case an answer arrived late.
    const since = await getValue<string>(`since-${user.id}`), from = since ? new Date(Date.parse(since) - OVERLAP_MS).toISOString() : undefined;
    let latest = since;
    for (let page = 0; ; page++) {
      let q = c.from('attempts').select('id,data,saved_at').order('saved_at').order('id').range(page * PAGE, page * PAGE + PAGE - 1);
      if (from) q = q.gte('saved_at', from);
      const { data, error } = await q;
      if (error) throw error;
      const fresh = data.filter((r) => !have.has(r.id) && real(r.data)).map((r) => r.data as Attempt);
      if (fresh.length) { await addAttempts(fresh, user.id); fresh.forEach((a) => have.add(idOf(a))); changed(); }
      for (const r of data) { saved.add(r.id); if (!latest || r.saved_at > latest) latest = r.saved_at; }
      if (data.length < PAGE) break;
    }
    const mine = local.filter((a) => !saved.has(idOf(a)));
    for (let i = 0; i < mine.length; i += PAGE) {
      const rows = mine.slice(i, i + PAGE).map((a) => { const { owner: _, ...data } = a; return { id: idOf(a), data }; });
      const { error } = await c.from('attempts').upsert(rows, { onConflict: 'user_id,id', ignoreDuplicates: true });
      if (error) throw error;
      rows.forEach((r) => saved.add(r.id));
    }
    await setValue(`saved-${user.id}`, [...saved]);
    if (latest) await setValue(`since-${user.id}`, latest);
    set({ status: 'synced' });
  } catch { set({ status: 'offline' }); }
}
/** Brings this device and the account level. Asking while it runs makes it run once more after. */
export function sync(): Promise<void> {
  if (!canSync) return Promise.resolve();
  if (running) { again = true; return running; }
  running = (async () => { do { again = false; await pass(); } while (again); })().finally(() => { running = undefined; });
  return running;
}
let timer: ReturnType<typeof setTimeout> | undefined;
export const syncSoon = () => { if (canSync && now.email) { clearTimeout(timer); timer = setTimeout(() => void sync(), 3000); } };

/** Starts listening. `onChange` runs when answers from another device have arrived. */
export function startSync(onChange: () => void) {
  if (!canSync) return () => {};
  changed = onChange;
  let stop = () => {};
  void connect().then((c) => {
    const { data } = c.auth.onAuthStateChange((event, session) => {
      set({ email: session?.user.email ?? null, ...(session ? {} : { status: 'idle' }) });
      // Supabase holds a lock while this runs, so the work has to wait a moment.
      if (session && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) setTimeout(() => void sync(), 0);
    });
    stop = () => data.subscription.unsubscribe();
  }).catch(() => set({ status: 'offline' }));
  const wake = () => { if (now.email && document.visibilityState === 'visible') void sync(); };
  addEventListener('online', wake); document.addEventListener('visibilitychange', wake);
  return () => { stop(); removeEventListener('online', wake); document.removeEventListener('visibilitychange', wake); };
}
