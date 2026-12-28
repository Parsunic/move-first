import { useSyncExternalStore } from 'react';
import type { Band } from '../core/play';
import type { Site } from '../core/player';
import type { Level, Side } from '../core/types';
import type { MascotId } from './Brand';
import { setHaptics } from './haptics';
import type { PieceSetId } from './pieces';

export interface Settings { pieces: PieceSetId; mascot: MascotId; haptics: boolean; level: Level; opening: string; /** board size on desktop, in percent of the room there is */ size: number; play: { side: Side | 'random'; band: Band; length: number; foe: 'rating' | 'player'; site: Site; name: string } }
const KEY = 'move-first-settings', listeners = new Set<() => void>();
let value: Settings = { pieces: 'club', mascot: 'effie', haptics: true, level: 'beginner', opening: 'scotch', size: 100, play: { side: 'white', band: 1, length: 10, foe: 'rating', site: 'chesscom', name: '' } };
try { const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}'); value = { ...value, ...saved, play: { ...value.play, ...saved.play } }; } catch { /* storage blocked: keep the defaults */ }
// Mascots saved by earlier versions no longer exist.
if (value.mascot !== 'skye') value.mascot = 'effie';
setHaptics(value.haptics);
export const setSettings = (v: Partial<Settings>) => {
  value = { ...value, ...v }; setHaptics(value.haptics);
  try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* not saved */ }
  listeners.forEach((l) => l());
};
export const useSettings = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => value);
