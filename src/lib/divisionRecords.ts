import { eligible } from './tournaments';
import { SEASON_ONE_START } from './seasons';
import { playerDivision, visibleInDivisions, type Division } from './divisions';
import { allPlayers, hasDistinctSides, sidePlayers } from './participants';
import { score, winner } from './stats';
import type { Game, Player, Rivalry } from './types';

export interface DivisionMatch { game:Game; opponent:Player; playerScore:number; opponentScore:number; result:'Win'|'Loss'|'Draw' }
export const MIN_DIVISION_SOLOS = 10;

// Other singles histories can reuse this pass without scoring the same games twice.
type SinglesVisitor = (game: Game, ended: number, winner: Player, loser: Player, won: number, lost: number) => void;

export function divisionQualifiers(games:Game[],rivalries:Rivalry[],now=Date.now(),visit?: SinglesVisitor){
  const singles=new Map<string,Player[]>();
  for(const r of rivalries){
    if(r.deleted_at||!hasDistinctSides(r))continue;
    const a=sidePlayers(r,'a'),b=sidePlayers(r,'b');
    if(a.length===1&&b.length===1) singles.set(r.id,[a[0],b[0]]);
  }
  const counts=new Map<string,number>();
  const qualified=new Set<string>();
  for(const g of games){
    const pair=singles.get(g.rivalry_id);
    if(!pair||g.deleted_at||!g.ended_at||!eligible(g))continue;
    const ended=Date.parse(g.ended_at);
    if(!(ended<=now))continue;
    const {a,b}=score(g.goals);
    if(a===b)continue;
    if(visit){
      if(a>b)visit(g,ended,pair[0],pair[1],a,b);
      else visit(g,ended,pair[1],pair[0],b,a);
    }
    for(const p of pair){
      const count=(counts.get(p.id)??0)+1;
      counts.set(p.id,count);
      if(count===MIN_DIVISION_SOLOS&&visibleInDivisions(p))qualified.add(p.id);
    }
  }
  return qualified;
}

// Preserve match histories and division totals, even for players still qualifying.
export function divisionStandings(games:Game[],rivalries:Rivalry[],registry:Player[]=[],now=Date.now()){
  return divisionRecords(games,rivalries,registry,now,divisionQualifiers(games,rivalries,now));
}
export const DIVISION_PROMOTION_TARGET = 4;
export interface DivisionRecord { player:Player; wins:number; losses:number; draws:number; ownWins:number; ownLosses:number; promotionProgress:number; promotionReset?:PromotionReset; matches:DivisionMatch[] }
type PromotionReset = { match:DivisionMatch; before:number; after:number; repeat:boolean; andrew:boolean };
const isAndrew = (opponent:Player) => opponent.name.trim().toLowerCase()==='andrew';

// Expiration affects only promotion. An ordinary repeat can take over the
// expired match. Andrew keeps two credits until a new-season win restores three.
function promotion(wins:DivisionMatch[], now:number) {
  const earliest = wins.filter(m=>Date.parse(m.game.ended_at!)<SEASON_ONE_START)
    .sort((a,b)=>Date.parse(a.game.ended_at!)-Date.parse(b.game.ended_at!) || a.game.id.localeCompare(b.game.id))[0];
  const credits = new Map<string,number>();
  for(const {opponent} of wins) credits.set(opponent.id,isAndrew(opponent)?3:1);
  const total = [...credits.values()].reduce((a,b)=>a+b,0);
  const before = Math.min(DIVISION_PROMOTION_TARGET,total);
  if(!earliest) return {promotionProgress:before};
  const andrew=isAndrew(earliest.opponent);
  const repeat=wins.some(m=>m!==earliest && m.opponent.id===earliest.opponent.id &&
    (!andrew || Date.parse(m.game.ended_at!)>=SEASON_ONE_START));
  const after=Math.min(DIVISION_PROMOTION_TARGET,total-(repeat?0:1));
  return now>=SEASON_ONE_START ? {promotionProgress:after} : {
    promotionProgress:before,promotionReset:{match:earliest,before,after,repeat,andrew},
  };
}

export interface UpsetWatchGame { game:Game; challenger:Player; opponent:Player; challengerScore:number; opponentScore:number; margin:number }
function closestFirst(a:UpsetWatchGame,b:UpsetWatchGame) {
  return a.margin-b.margin || b.challengerScore-a.challengerScore || Date.parse(b.game.ended_at!)-Date.parse(a.game.ended_at!) || a.game.id.localeCompare(b.game.id);
}

export function divisionRecords(games:Game[], rivalries:Rivalry[], registry:Player[]=[], now=Date.now(), qualified?:ReadonlySet<string>) {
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
    const wins=record.matches.filter(match=>match.result==='Win' && playerDivision(match.opponent)==='d1');
    const beaten=new Set(wins.map(match=>match.opponent.id));
    Object.assign(record,promotion(wins,now));
    if(!visibleInDivisions(record.player)||(qualified&&!qualified.has(record.player.id)))continue;
    // Use the full promotion history so a first win retires even earlier close losses.
    const closest=new Map<string,UpsetWatchGame>();
    for(const {game,opponent,playerScore,opponentScore,result} of record.matches) {
      if(result!=='Loss' || beaten.has(opponent.id) || (qualified&&!qualified.has(opponent.id)))continue;
      const candidate={game,challenger:record.player,opponent,challengerScore:playerScore,opponentScore,margin:opponentScore-playerScore};
      const previous=closest.get(opponent.id);
      if(!previous || closestFirst(candidate,previous)<0)closest.set(opponent.id,candidate);
    }
    nearMisses.push(...closest.values());
  }
  const roster=(division:Division)=>[...records.values()].filter(row=>playerDivision(row.player)===division&&(!qualified||qualified.has(row.player.id)))
    .sort((a,b)=>(division==='d2' ? b.losses-a.losses || b.wins-a.wins : b.wins-a.wins || a.losses-b.losses) || a.player.name.localeCompare(b.player.name));
  const upsetWatch=nearMisses.sort(closestFirst).slice(0,5);
  return {totals,d1:roster('d1'),d2:roster('d2'),upsetWatch};
}
