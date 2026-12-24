export type Side = 'white' | 'black';
export type Level = 'beginner' | 'intermediate' | 'advanced' | 'core';
export type Kind = 'main' | 'punish';

/** A line exactly as it appears in data/repertoire.json. */
export interface Line {
  id: string;
  opening: string;
  side: Side;
  level: Level;
  kind: Kind;
  title: string;
  trigger: string;
  startPly: number;
  moves: string[];
  lesson: string;
  finalEvalCp: number;
  evalAfterTriggerCp?: number;
  mistakePly?: number;
  mistakeCostCp?: number;
  mark?: '?!' | '?' | '??';
}
