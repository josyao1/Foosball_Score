import type { ChemistryPair } from './chemistry';
import { sidePlayers } from './participants';
import type { PlayerGameEntry } from './playerGameHistory';
import type { Rivalry } from './types';

export type MatchupMode='with'|'singles'|'teams';
/** Full-history score facts for one exact relationship; team opposition includes 1v2. */
export function matchupDetail(entries:PlayerGameEntry[],rivalries:Rivalry[],selfId:string,personId:string,mode:MatchupMode) {
  const parents=new Map(rivalries.map(r=>[r.id,r]));
  const matches=entries.filter(entry=>{
    const r=parents.get(entry.game.rivalry_id);if(!r)return false;
    const a=sidePlayers(r,'a'),b=sidePlayers(r,'b');
    const own=a.some(p=>p.id===selfId)?a:b;
    const opposing=own===a?b:a;
    if(mode==='with')return personId!==selfId && own.some(p=>p.id===personId);
    return opposing.some(p=>p.id===personId) && (mode==='singles'?a.length===1&&b.length===1:a.length>1||b.length>1);
  }).sort((a,b)=>Date.parse(b.game.ended_at!)-Date.parse(a.game.ended_at!)||b.game.id.localeCompare(a.game.id));
  const goalsFor=matches.reduce((sum,e)=>sum+e.own,0),goalsAgainst=matches.reduce((sum,e)=>sum+e.against,0);
  const close=matches.filter(e=>e.result!=='D'&&Math.abs(e.own-e.against)<=2);
  return {matches,goalsFor,goalsAgainst,difference:goalsFor-goalsAgainst,
    averageFor:matches.length?goalsFor/matches.length:null,averageAgainst:matches.length?goalsAgainst/matches.length:null,
    closeWins:close.filter(e=>e.result==='W').length,closeLosses:close.filter(e=>e.result==='L').length};
}
export const matchupWinRate=(pair:Pick<ChemistryPair,'wins'|'losses'>)=>pair.wins+pair.losses?Math.round(pair.wins/(pair.wins+pair.losses)*100):null;
