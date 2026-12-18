import type { Data, Goal, Rivalry } from '../../../src/lib/types.ts';

type GoalRow = [number, Goal['actor_side'], Goal['rung'], Goal['flags'], Goal['lineup']];
type GameRow = [string, string, string, string, string|null, number, number, GoalRow[]];
export type StoryContext = { rivalries: Rivalry[]; games: GameRow[] };

/** Read-only history for highlights. The current game's immutable snapshot
 * still comes from the queue. Never use these synthetic goal keys for writes. */
export function storyHistory(context:StoryContext|null):Data|null {
  if(!context) return null;
  return {
    rivalries:context.rivalries,
    games:context.games.map(([id,rivalry_id,started_at,ended_at,paused_at,paused_ms,revision,rows])=>({
      id,rivalry_id,started_at,ended_at,paused_at,paused_ms,revision,
      // SQL ties are already ordered by occurred_at and id. Keep that order
      // when shared stats helpers re-sort goals with identical elapsed times.
      goals:rows.map(([elapsed_ms,actor_side,rung,flags,lineup],i)=>({
        elapsed_ms,actor_side,rung,flags,lineup,occurred_at:started_at,id:String(i).padStart(10,'0')
      }))
    }))
  };
}
