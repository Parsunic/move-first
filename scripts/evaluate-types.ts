import type { PV } from './engine';
export interface CachedEval { fen: string; d18: PV[]; d22?: PV[]; checked?: boolean }
export type EvalCache = Record<string, CachedEval>;
