import { playerDivision, visibleInDivisions, type Division } from './divisions';
import { allPlayers, hasDistinctSides, sidePlayers } from './participants';
import { score, winner } from './stats';
import type { Game, Player, Rivalry } from './types';

export interface DivisionMatch { game:Game; opponent:Player; playerScore:number; opponentScore:number; result:'Win'|'Loss'|'Draw' }
export const DIVISION_PROMOTION_TARGET = 4;
export interface DivisionRecord { player:Player; wins:number; losses:number; draws:number; ownWins:number; ownLosses:number; promotionProgress:number; matches:DivisionMatch[] }
export interface UpsetWatchGame { game:Game; challenger:Player; opponent:Player; challengerScore:number; opponentScore:number; margin:number }
function closestFirst(a:UpsetWatchGame,b:UpsetWatchGame) {
  return a.margin-b.margin || b.challengerScore-a.challengerScore || Date.parse(b.game.ended_at!)-Date.parse(a.game.ended_at!) || a.game.id.localeCompare(b.game.id);
}

export function divisionRecords(games:Game[], rivalries:Rivalry[], registry:Player[]=[], now=Date.now()) {
  const active=rivalries.filter(r=>!r.deleted_at && hasDistinctSides(r));
  const people=allPlayers(active,registry);
  const records=new Map<string,DivisionRecord>(people.map(player=>[player.id,{player,wins:0,losses:0,draws:0,ownWins:0,ownLosses:0,promotionProgress:0,matches:[]}]));
  const opponents=new Map(active.flatMap(r=>{
    const a=sidePlayers(r,'a'),b=sidePlayers(r,'b');
    return a.length===1 && b.length===1
      ? [[r.id,{a:a[0].id,b:b[0].id}] as const] : [];
  }));
  const totals={d1:0,d2:0,draws:0,games:0};
  const nearMisses:UpsetWatchGame[]=[];
  for(const game of games) {
    const pair=opponents.get(game.rivalry_id);
    if(!pair || game.deleted_at || !game.ended_at || !(Date.parse(game.ended_at)<=now))continue;
    const win=winner(game),scores=score(game.goals);
    if(playerDivision(records.get(pair.a)!.player)===playerDivision(records.get(pair.b)!.player)) {
      if(win)for(const side of ['a','b'] as const) {
        const record=records.get(pair[side])!;
        if(win===side)record.ownWins++;else record.ownLosses++;
      }
      continue;
    }
    totals.games++;
    if(!win)totals.draws++;
    for(const side of ['a','b'] as const) {
      const record=records.get(pair[side])!;
      const other=side==='a'?'b':'a';
      record.matches.push({game,opponent:records.get(pair[other])!.player,playerScore:scores[side],opponentScore:scores[other],result:!win?'Draw':win===side?'Win':'Loss'});
      if(!win)record.draws++;
      else if(win===side){record.wins++;totals[playerDivision(record.player)]++;}
      else record.losses++;
    }
  }
  for(const record of records.values()) {
    record.matches.sort((a,b)=>Date.parse(b.game.started_at)-Date.parse(a.game.started_at) || a.game.id.localeCompare(b.game.id));
    if(playerDivision(record.player)!=='d2')continue;
    // Promotion is based on distinct D1 opponents defeated, not total wins.
    // Andrew is a special three-credit opponent; repeat wins never stack.
    const beaten=new Map(record.matches.filter(match=>match.result==='Win' && playerDivision(match.opponent)==='d1')
      .map(match=>[match.opponent.id,match.opponent]));
    record.promotionProgress=Math.min(DIVISION_PROMOTION_TARGET,[...beaten.values()].reduce((credits,opponent)=>
      credits+(opponent.name.trim().toLowerCase()==='andrew'?3:1),0));
    if(!visibleInDivisions(record.player))continue;
    // Use the full promotion history so a first win retires even earlier close losses.
    const closest=new Map<string,UpsetWatchGame>();
    for(const {game,opponent,playerScore,opponentScore,result} of record.matches) {
      if(result!=='Loss' || beaten.has(opponent.id))continue;
      const candidate={game,challenger:record.player,opponent,challengerScore:playerScore,opponentScore,margin:opponentScore-playerScore};
      const previous=closest.get(opponent.id);
      if(!previous || closestFirst(candidate,previous)<0)closest.set(opponent.id,candidate);
    }
    nearMisses.push(...closest.values());
  }
  const roster=(division:Division)=>[...records.values()].filter(row=>playerDivision(row.player)===division)
    .sort((a,b)=>(division==='d2' ? b.losses-a.losses || b.wins-a.wins : b.wins-a.wins || a.losses-b.losses) || a.player.name.localeCompare(b.player.name));
  const upsetWatch=nearMisses.sort(closestFirst).slice(0,5);
  return {totals,d1:roster('d1'),d2:roster('d2'),upsetWatch};
}
