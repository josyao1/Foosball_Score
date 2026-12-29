export type Side = "a" | "b";
export const RUNGS = ["goalie", "defender", "middle", "attacker"] as const;
export type Rung = (typeof RUNGS)[number];
export type GoalFlag = "dunk" | "bank" | "own_goal";
export interface PlayerAppearance { letters: string; color: string; trim: string; lettering: string; subtitle: string }
export interface ScoutingOverride { noteId: string; scores: Record<string, number> }
export type AvailabilityDraft = { status: 'available' | 'out'; reason: string; startDate?: string; returnDate: string };
export interface Player { seasonOnePromoted?: boolean; availability?: AvailabilityDraft | null; availability_revision?: number; id: string; name: string; created_at: string; appearance?: PlayerAppearance | null; settings_revision?: number; scouting_override?: ScoutingOverride | null; scouting_revision?: number }
export interface PlayerSettings { name: string; appearance: PlayerAppearance }
export type Lineup = Record<Side, { defense: string; attack: string; swapped_at_ms?: number }> & { black_side?: Side };
export interface Goal {
  /** Snapshot of who held each position when this goal was recorded. */
  lineup?: Lineup | null;
  id: string;
  actor_side: Side;
  rung: Rung;
  flags: GoalFlag[];
  elapsed_ms: number;
  occurred_at: string;
}
export interface Game {
  tournament?: import("./tournaments").Ticket;
  paused_at?: string | null;
  paused_ms?: number;
  deleted_at?: string | null;
  lineup?: Lineup | null;
  id: string;
  rivalry_id: string;
  started_at: string;
  ended_at: string | null;
  revision: number;
  goals: Goal[];
}
export interface Rivalry {
  deleted_at?: string | null;
  members?: Record<Side, Player[]>;
  id: string;
  player_a: string;
  player_b: string;
  created_at: string;
}
export interface Data {
  training?: import('./training').TrainingSession[];
  // Only local demo storage embeds the diary. Cloud reads fetch it on demand.
  trainingNotes?: Record<string, (import('./training').TrainingNote & {id:string})[]>;
  tournaments?: import("./tournaments").Tournament[];
  record_choices?: import('./scorigamiDiscoveries').RecordChoice[];
  weekly_settings?: import('./weeklyFeature').WeeklySettings;
  players?: Player[];
  rivalries: Rivalry[];
  games: Game[];
}
export const otherSide = (side: Side): Side => (side === "a" ? "b" : "a");
export const playerName = (r: Rivalry, s: Side) =>
  s === "a" ? r.player_a : r.player_b;

/** Includes deleted rivalries and parents of individually deleted games. */
export type BacklogData = Pick<Data, "rivalries" | "games">;
