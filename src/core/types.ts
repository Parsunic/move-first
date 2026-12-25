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
  /** the opening's real name, or a nickname of ours when it has none */
  title: string;
  nick?: true;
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

/** Nicknames are in quotes, so they can't be mistaken for real opening names. */
export const nameOf = (l: Line) => (l.nick ? `“${l.title}”` : l.title);
