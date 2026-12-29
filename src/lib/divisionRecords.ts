import { eligible } from './tournaments';
import { SEASON_ONE_START } from './seasons';
import { playerDivision, promotionTarget, visibleInDivisions, type Division } from './divisions';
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

// Qualification is earned across seasons. Only the board resets, never the career record.
type DivisionScope = 'season' | 'career';
export function divisionStandings(games:Game[],rivalries:Rivalry[],registry:Player[]=[],now=Date.now(),scope:DivisionScope='season'){
  // Reuse the career qualification pass. Each actual win counts once, including repeats.
  const careerD1Wins=new Map<string,number>();
  const countWin:SinglesVisitor=(_game,ended,won,lost)=>{
    if(playerDivision(won,ended)==='d2'&&playerDivision(lost,ended)==='d1')
      careerD1Wins.set(won.id,(careerD1Wins.get(won.id)??0)+1);
  };
  const qualified=divisionQualifiers(games,rivalries,now,scope==='season'&&now>=SEASON_ONE_START?countWin:undefined);
  return {...divisionRecords(games,rivalries,registry,now,qualified,scope),careerD1Wins};
}
export interface DivisionRecord { player:Player; wins:number; losses:number; draws:number; ownWins:number; ownLosses:number; promotionProgress:number; matches:DivisionMatch[] }
export const isAndrew = (opponent:Player) => opponent.name.trim().toLowerCase()==='andrew';

export const andrewPromotionCredits = (at:number) => at >= SEASON_ONE_START ? 2 : 3;
export const promotionCreditValue = (opponent:Player, at:number) => isAndrew(opponent) ? andrewPromotionCredits(at) : 1;

// Advisory only. The current D1 board already excludes Andrew from opponents' own-division records.
export const D1_RISK = { minGames:10, vsD1:30, vsD2:60 } as const;
export function demotionRisk({wins,losses,ownWins,ownLosses}:Pick<DivisionRecord,'wins'|'losses'|'ownWins'|'ownLosses'>) {
  const below=(won:number,lost:number,percent:number)=>
    won+lost>=D1_RISK.minGames && won*100<(won+lost)*percent;
  const d1=below(ownWins,ownLosses,D1_RISK.vsD1);
  const d2=below(wins,losses,D1_RISK.vsD2);
  if(d1 && d2)return 'D1 & D2';
  return d1?'D1':d2?'D2':null;
}

export interface UpsetWatchGame { game:Game; challenger:Player; opponent:Player; challengerScore:number; opponentScore:number; margin:number }
function closestFirst(a:UpsetWatchGame,b:UpsetWatchGame) {
  return a.margin-b.margin || b.challengerScore-a.challengerScore || Date.parse(b.game.ended_at!)-Date.parse(a.game.ended_at!) || a.game.id.localeCompare(b.game.id);
}

export function divisionRecords(games:Game[], rivalries:Rivalry[], registry:Player[]=[], now=Date.now(), qualified?:ReadonlySet<string>, scope:DivisionScope='season') {
  const seasonStart=now>=SEASON_ONE_START ? SEASON_ONE_START : -Infinity;
  const start=scope==='season' ? seasonStart : -Infinity;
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
    if(!pair || game.deleted_at || !game.ended_at)continue;
    const ended=Date.parse(game.ended_at);
    if(!(ended>=start && ended<=now))continue;
    const win=winner(game),scores=score(game.goals);
    const divisionA=playerDivision(records.get(pair.a)!.player,ended);
    const divisionB=playerDivision(records.get(pair.b)!.player,ended);
    if(divisionA===divisionB) {
      if(win)for(const side of ['a','b'] as const) {
        // Only the seasonal D1 rate and its sample size exclude games against Andrew.
        // Andrew's own opponents, career stats and Season 0 still count normally.
        if(start>=SEASON_ONE_START && divisionA==='d1' && isAndrew(records.get(pair[side==='a'?'b':'a'])!.player))continue;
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
      else if(win===side){record.wins++;totals[side==='a'?divisionA:divisionB]++;}
      else record.losses++;
    }
  }
  for(const record of records.values()) {
    record.matches.sort((a,b)=>Date.parse(b.game.started_at)-Date.parse(a.game.started_at) || a.game.id.localeCompare(b.game.id));
    if(playerDivision(record.player,now)!=='d2')continue;
    // Career totals span the move, but promotion and first upsets are seasonal.
    const current=scope==='career'?record.matches.filter(m=>Date.parse(m.game.ended_at!)>=seasonStart):record.matches;
    const wins=current.filter(match=>match.result==='Win');
    const beaten=new Map(wins.map(({opponent})=>[opponent.id,promotionCreditValue(opponent,now)]));
    record.promotionProgress=Math.min(promotionTarget(now),[...beaten.values()].reduce((a,b)=>a+b,0));
    if(!visibleInDivisions(record.player)||(qualified&&!qualified.has(record.player.id)))continue;
    // A first win retires earlier close losses in the same season.
    const closest=new Map<string,UpsetWatchGame>();
    for(const {game,opponent,playerScore,opponentScore,result} of current) {
      if(result!=='Loss' || beaten.has(opponent.id) || (qualified&&!qualified.has(opponent.id)))continue;
      const candidate={game,challenger:record.player,opponent,challengerScore:playerScore,opponentScore,margin:opponentScore-playerScore};
      const previous=closest.get(opponent.id);
      if(!previous || closestFirst(candidate,previous)<0)closest.set(opponent.id,candidate);
    }
    nearMisses.push(...closest.values());
  }
  const roster=(division:Division)=>[...records.values()].filter(row=>playerDivision(row.player,now)===division&&(!qualified||qualified.has(row.player.id)))
    .sort((a,b)=>(division==='d2' ? b.losses-a.losses || b.wins-a.wins : b.wins-a.wins || a.losses-b.losses) || a.player.name.localeCompare(b.player.name));
  const upsetWatch=nearMisses.sort(closestFirst).slice(0,5);
  return {totals,d1:roster('d1'),d2:roster('d2'),upsetWatch};
}
