import {allPlayers,goalPlayer,hasDistinctSides,sidePlayers} from './participants';
import {orderedGoals} from './stats';
import type {Game,Player,Rivalry} from './types';

/** Caller supplies the period-filtered games; never guess a scorer for old team goals. */
export function leagueGoalWall(games:Game[],rivalries:Rivalry[],registry:Player[]) {
  const parents=new Map(rivalries.filter(r=>!r.deleted_at&&hasDistinctSides(r)).map(r=>[r.id,r]));
  const people=new Map(allPlayers([...parents.values()],registry).map(p=>[p.id,p]));
  return games.filter(g=>!g.deleted_at&&g.ended_at&&parents.has(g.rivalry_id)).flatMap(game=>{
    const rivalry=parents.get(game.rivalry_id)!,start=Date.parse(game.started_at),end=Date.parse(game.ended_at!);
    return orderedGoals(game.goals).map((goal,order)=>{
      const id=goalPlayer(goal,rivalry),actor=sidePlayers(rivalry,goal.actor_side);
      const player=id&&actor.some(p=>p.id===id)?people.get(id)??null:null;
      const recorded=Date.parse(goal.occurred_at);
      const time=Number.isFinite(recorded)&&recorded>=start&&recorded<=end?recorded
        :Number.isFinite(start)?Math.min(end,start+Math.max(0,Number.isFinite(goal.elapsed_ms)?goal.elapsed_ms:0)):end;
      return {goal,game,rivalry,player,team:actor.map(p=>p.name).join(' & '),time,order};
    });
  }).sort((a,b)=>b.time-a.time||b.game.started_at.localeCompare(a.game.started_at)||b.game.id.localeCompare(a.game.id)||b.order-a.order);
}
