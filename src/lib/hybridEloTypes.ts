import type { FormatRecord, EloMode } from './elo';

export type FrozenHistoryEntry = [gameIndex:number, ratingAfter:number, participated:0|1];
export type FrozenChange = [playerId:string, side:'a'|'b', before:number, after:number, expected:number];
export interface FrozenModePlayer {
  rating:number;
  peak:number;
  played:number;
  wins:number;
  losses:number;
  draws:number;
  history:FrozenHistoryEntry[];
}
export interface FrozenImpact {
  multiplier:number;
  changes:FrozenChange[];
}
export interface FrozenModeSnapshot {
  rows:Record<string,FrozenModePlayer>;
  impacts:Record<string,FrozenImpact>;
}
export interface EloCalibration {
  version:string;
  /** Last historical game end time INCLUDED in the immutable snapshot. */
  cutoff:string;
  /** Ordered historical game ID/end-time pairs referenced by trail indices. */
  catalog:[id:string,endedAt:string][];
  playerNames:Record<string,string>;
  records:Record<string,Record<'singles'|'doubles'|'uneven',FormatRecord>>;
  modes:Record<EloMode,FrozenModeSnapshot>;
}
