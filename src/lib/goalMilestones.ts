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
export type GameMilestone = GoalMilestone | { kind: 'games' | 'goals'; total: number };

/** Completed games across every format; each scored goal counts once, including own goals. */
export function gameMilestones(games: Game[], rivalries: Rivalry[]) {
  const result = new Map<string,GameMilestone[]>(careerGoalMilestones(games,rivalries));
  const rivals = new Set(rivalries.filter(r=>!r.deleted_at && hasDistinctSides(r)).map(r=>r.id));
  const completed = games.filter(g=>g.ended_at && !g.deleted_at && rivals.has(g.rivalry_id))
    .sort((a,b)=>Date.parse(a.ended_at!)-Date.parse(b.ended_at!) || a.id.localeCompare(b.id));
  let goals = 0;
  completed.forEach((game,index)=>{
    const milestones: GameMilestone[] = [...(result.get(game.id)??[])];
    if((index+1)%50===0) milestones.push({kind:'games',total:index+1});
    const after = goals + game.goals.length;
    for(let total=(Math.floor(goals/250)+1)*250;total<=after;total+=250) milestones.push({kind:'goals',total});
    goals=after;
    if(milestones.length) result.set(game.id,milestones);
  });
  return result;
}

export const milestoneText = (milestone: GameMilestone) => {
  const total=milestone.total.toLocaleString('en-US');
  if(!('kind' in milestone)) return `${milestone.name} reached ${total} career goals.`;
  return milestone.kind==='games' ? `The ${total}th game in foosball history.`
    : `The ${total}th goal in foosball history was scored in this game.`;
};
