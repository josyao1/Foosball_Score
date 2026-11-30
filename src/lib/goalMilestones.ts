import { goalCredit, hasDistinctSides, sidePlayers } from './participants';
import type { Game, Rivalry } from './types';

export interface GoalMilestone { playerId: string; name: string; total: number }
/** Same personal goal credit as profile totals, including legacy split credit; own goals excluded. */
export function careerGoalMilestones(games: Game[], rivalries: Rivalry[]) {
  const rivals = new Map(rivalries.filter(r=>!r.deleted_at && hasDistinctSides(r)).map(r=>[r.id,r]));
  const totals = new Map<string,number>(), result = new Map<string,GoalMilestone[]>();
  const completed = games.filter(g=>g.ended_at && !g.deleted_at)
    .sort((a,b)=>Date.parse(a.ended_at!)-Date.parse(b.ended_at!) || a.id.localeCompare(b.id));
  for (const game of completed) {
    const rivalry = rivals.get(game.rivalry_id);
    if (!rivalry) continue;
    const milestones: GoalMilestone[] = [];
    for (const side of ['a','b'] as const) for (const person of sidePlayers(rivalry,side)) {
      const before = totals.get(person.id) ?? 0;
      const after = before + game.goals.filter(g=>g.actor_side===side && !g.flags.includes('own_goal'))
        .reduce((n,g)=>n+goalCredit(g,rivalry,person.id),0);
      for(let total=(Math.floor(before/100)+1)*100;total<=after;total+=100) milestones.push({playerId:person.id,name:person.name,total});
      totals.set(person.id,after);
    }
    if(milestones.length) result.set(game.id,milestones);
  }
  return result;
}
export const milestoneText = (milestone: GoalMilestone) => `${milestone.name} reached ${milestone.total.toLocaleString('en-US')} career goals.`;
