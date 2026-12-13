import { hasDistinctSides, sidePlayers } from './participants';
import { otherSide, playerName } from './types';
import type { Game, Rivalry, Side } from './types';
import { gameScore } from './stats';
import type { PassportGameEntry } from '../components/PassportGameList';

export type PlayerGameEntry = PassportGameEntry & {team: boolean};

/** All completed, active games for this exact player; solo means 1v1. */
export function playerGameHistory(games:Game[], rivalries:Rivalry[], playerId:string):PlayerGameEntry[] {
  const byRivalry = new Map(rivalries.filter(r=>!r.deleted_at && hasDistinctSides(r)).map(r=>[r.id,r]));
  const entries:PlayerGameEntry[] = [];
  for(const game of games) {
    if(!game.ended_at || game.deleted_at)continue;
    const rivalry=byRivalry.get(game.rivalry_id);
    if(!rivalry)continue;
    const side:Side|undefined = (['a','b'] as const).find(s=>sidePlayers(rivalry,s).some(p=>p.id===playerId));
    if(!side)continue;
    const opponent=otherSide(side), totals=gameScore(game);
    entries.push({
      game,opponent:playerName(rivalry,opponent),
      teammates:sidePlayers(rivalry,side).filter(p=>p.id!==playerId).map(p=>p.name),
      own:totals[side],against:totals[opponent],
      result:totals[side]>totals[opponent]?'W':totals[side]<totals[opponent]?'L':'D',
      team:sidePlayers(rivalry,'a').length>1 || sidePlayers(rivalry,'b').length>1,
    });
  }
  return entries.sort((a,b)=>Date.parse(b.game.ended_at!)-Date.parse(a.game.ended_at!) || b.game.id.localeCompare(a.game.id));
}
