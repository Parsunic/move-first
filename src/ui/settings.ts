import { useSyncExternalStore } from 'react';
import type { Level } from '../core/types';
import type { MascotId } from './Brand';
import { setHaptics } from './haptics';
import type { PieceSetId } from './pieces';

export interface Settings { pieces: PieceSetId; mascot: MascotId; haptics: boolean; level: Level; opening: string }
const KEY = 'move-first-settings', listeners = new Set<() => void>();
let value: Settings = { pieces: 'club', mascot: 'effie', haptics: true, level: 'beginner', opening: 'scotch' };
try { value = { ...value, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* storage blocked: keep the defaults */ }
// Mascots saved by earlier versions no longer exist.
if (value.mascot !== 'skye') value.mascot = 'effie';
setHaptics(value.haptics);
export const setSettings = (v: Partial<Settings>) => {
  value = { ...value, ...v }; setHaptics(value.haptics);
  try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* not saved */ }
  listeners.forEach((l) => l());
};
export const useSettings = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => value);
