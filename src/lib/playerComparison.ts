import { goalPlayer, hasDistinctSides, sidePlayers } from './participants';
import { leaderPeriodStart, type LeaderPeriod } from './leaderboard';
import { gameHighlights } from './records';
import { creditedSide, score } from './stats';
import { otherSide, type Game, type Player, type Rivalry, type Rung, type Side } from './types';

export type ComparisonFormat = 'solo' | 'team';
export type ComparisonEntry = { game:Game; rivalry:Rivalry; side:Side; playerId:string };
/** Individual scoring is never split arbitrarily between teammates. Per-game
 * personal counts use only games with complete attribution on that player's side. */
export function comparisonStats(entries:ComparisonEntry[]) {
 const result={played:entries.length,wins:0,losses:0,draws:0,goals:0,against:0,for:0,dunks:0,banks:0,ownGoals:0,unknownGoals:0,scoringGames:0,
  closeWins:0,closeGames:0,openingWins:0,openingGames:0,comebackWins:0,shutouts:0,rateGoals:0,rateDunks:0,rateBanks:0,rateOwnGoals:0,minutes:0,timedGoals:0,timedGames:0,
  rungs:{attacker:0,middle:0,defender:0,goalie:0} as Record<Rung,number>,biggestRun:0,comeback:0,quickest:null as number|null};
 for(const {game,rivalry,side,playerId} of entries){
  const s=score(game.goals),h=gameHighlights(game),won=s[side]>s[otherSide(side)];
  result.for+=s[side];result.against+=s[otherSide(side)];
  if(Math.abs(s.a-s.b)===2){result.closeGames++;if(won)result.closeWins++;}
  if(h.goals[0]&&creditedSide(h.goals[0])===side){result.openingGames++;if(won)result.openingWins++;}
  if(won&&s[otherSide(side)]===0)result.shutouts++;
  if(won&&h.largestDeficit[side]>=3)result.comebackWins++;
  if(won)result.wins++;else if(s[side]<s[otherSide(side)])result.losses++;else result.draws++;
  const own=game.goals.filter(g=>g.actor_side===side),members=sidePlayers(rivalry,side);
  const attributed=own.filter(g=>{const id=goalPlayer(g,rivalry);return id&&members.some(p=>p.id===id);});
  const personal=attributed.filter(g=>goalPlayer(g,rivalry)===playerId);
  const goals=personal.filter(g=>!g.flags.includes('own_goal'));
  const dunks=goals.filter(g=>g.flags.includes('dunk')).length,banks=goals.filter(g=>g.flags.includes('bank')).length,ownGoals=personal.length-goals.length;
  result.goals+=goals.length;result.dunks+=dunks;result.banks+=banks;result.ownGoals+=ownGoals;
  result.unknownGoals+=own.length-attributed.length;
  for(const goal of goals)result.rungs[goal.rung]++;
  if(attributed.length===own.length){result.scoringGames++;result.rateGoals+=goals.length;result.rateDunks+=dunks;result.rateBanks+=banks;result.rateOwnGoals+=ownGoals;}
  if(members.length===1&&Number.isFinite(h.totalMs)&&h.totalMs>0){result.minutes+=h.totalMs/60000;result.timedGoals+=goals.length;result.timedGames++;}
  // Personal bests are side results and are shown only in 1v1 mode.
  let run=0;for(const goal of h.goals){run=goal.actor_side===side&&!goal.flags.includes('own_goal')?run+1:0;result.biggestRun=Math.max(result.biggestRun,run);}
  if(won){result.comeback=Math.max(result.comeback,h.largestDeficit[side]);if(h.totalMs>0)result.quickest=Math.min(result.quickest??Infinity,h.totalMs);}
 }
 return {...result,winRate:result.wins+result.losses?result.wins/(result.wins+result.losses)*100:null,
  gpm:result.minutes?result.timedGoals/result.minutes:null,goalShare:result.for+result.against?result.for/(result.for+result.against)*100:null,
  averageMargin:result.played?(result.for-result.against)/result.played:null,entries};
}
export type ComparisonStats=ReturnType<typeof comparisonStats>;
export function comparePlayers(games:Game[],rivalries:Rivalry[],leftId:string,rightId:string,period:LeaderPeriod,format:ComparisonFormat,now:number){
 const parents=new Map(rivalries.filter(r=>!r.deleted_at&&hasDistinctSides(r)).map(r=>[r.id,r]));
 const cutoff=leaderPeriodStart(period,now),entries:ComparisonEntry[]=[];
 for(const game of games){
  const r=parents.get(game.rivalry_id),end=Date.parse(game.ended_at??'');
  if(!r||game.deleted_at||!Number.isFinite(end)||end<cutoff||end>now||!Number.isFinite(Date.parse(game.started_at))||Date.parse(game.started_at)>end)continue;
  const a=sidePlayers(r,'a'),b=sidePlayers(r,'b'),size=format==='solo'?1:2;
  if(a.length!==size||b.length!==size)continue;
  for(const side of ['a','b'] as const)for(const player of sidePlayers(r,side))if(player.id===leftId||player.id===rightId)entries.push({game,rivalry:r,side,playerId:player.id});
 }
 entries.sort((a,b)=>Date.parse(b.game.ended_at!)-Date.parse(a.game.ended_at!)||b.game.id.localeCompare(a.game.id));
 const left=entries.filter(e=>e.playerId===leftId),right=entries.filter(e=>e.playerId===rightId);
 const faces=(e:ComparisonEntry,id:string)=>sidePlayers(e.rivalry,otherSide(e.side)).some(p=>p.id===id);
 const opponents=new Map<string,Player>();for(const e of left)for(const p of sidePlayers(e.rivalry,otherSide(e.side)))if(p.id!==rightId&&p.id!==leftId)opponents.set(p.id,p);
 const common=[...opponents.values()].flatMap(player=>{
  const l=left.filter(e=>faces(e,player.id)),r=right.filter(e=>faces(e,player.id));
  return r.length?[{player,left:comparisonStats(l),right:comparisonStats(r)}]:[];
 }).sort((a,b)=>Math.min(b.left.played,b.right.played)-Math.min(a.left.played,a.right.played)||a.player.name.localeCompare(b.player.name));
 return {left:comparisonStats(left),right:comparisonStats(right),h2h:{left:comparisonStats(left.filter(e=>faces(e,rightId))),right:comparisonStats(right.filter(e=>faces(e,leftId)))},common};
}
