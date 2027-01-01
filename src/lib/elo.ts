import { SEASON_ONE_START, seasonTransition, type SeasonRating } from './seasons';
import { allPlayers, hasDistinctSides, sidePlayers } from './participants';
import { score } from './stats';
import { leaderPeriodStart } from './leaderboard';
import { fitRatings, probability, RATING_SCALE, type RatingEvidence } from './eloFit';
import type { Game, Player, Rivalry, Side } from './types';
export type EloMode = 'all' | 'solo' | 'team';
export const ELO_MODES: {id:EloMode;label:string}[]=[{id:'all',label:'All games'},{id:'solo',label:'Solo · 1v1'},{id:'team',label:'Team'}];
export const ELO_RULES={initial:1500,handicap:100,priorSigma:200,teamWeight:.5,unevenWeight:.25} as const;
export type FormatRecord={played:number;wins:number;losses:number;draws:number};
export type EloChange={player:Player;side:Side;before:number;after:number;delta:number;expected:number};
export type EloGame={game:Game;rivalry:Rivalry;changes:EloChange[];marginMultiplier:number;method?:'legacy'|'standard';
  doubles?:{baseExpected:number;meetings:number}};
export type EloPoint={gameId:string;at:string;before:number;rating:number;delta:number;participated:boolean};
export type EloRow={season0?:SeasonRating;player:Player;rating:number;rank:number|null;played:number;wins:number;losses:number;draws:number;peak:number;weekDelta:number;weekGames:number;history:EloPoint[];records:{singles:FormatRecord;doubles:FormatRecord;uneven:FormatRecord}};
export const eloNumber=(n:number)=>n.toFixed(1);
// A midweek season kickoff starts a short Elo week until the next Sunday.
export function eloWeekStart(now:number) {
  const week=leaderPeriodStart('week',now);
  return now>=SEASON_ONE_START ? Math.max(week,SEASON_ONE_START) : week;
}

export function weeklyMovers(rows:EloRow[]) {
  return {
    risers:rows.filter(r=>r.weekDelta>=.05).sort((a,b)=>b.weekDelta-a.weekDelta).slice(0,3),
    fallers:rows.filter(r=>r.weekDelta<=-.05).sort((a,b)=>a.weekDelta-b.weekDelta).slice(0,3)
  };
}

export const MIN_ELO_STANDINGS_GAMES = 10;

export function qualifiedStandings(rows:EloRow[]) {
  const eligible = rows.filter(({records}) =>
    records.singles.played + records.doubles.played + records.uneven.played >= MIN_ELO_STANDINGS_GAMES
  );
  let rank = 0;
  return eligible.map((row, index) => {
    if (index === 0 || row.rank !== eligible[index - 1].rank) rank = index + 1;
    return {...row, rank: row.rank === null ? null : rank};
  });
}

export const eloDelta=(n:number)=>`${Math.abs(n)<.05?'':n>0?'+':'−'}${Math.abs(n).toFixed(1)}`;
export const formatRecord=(r:FormatRecord)=>r.played?`${r.wins}W–${r.losses}L${r.draws?` · ${r.draws}D`:''}`:'—';
export const eloMarginWeight=(margin:number,draw=false)=>draw?1:1+Math.min(1,Math.max(0,margin-2)/8);
const seasonOffset=(row:EloRow)=>row.season0 ? row.season0.opening-row.season0.closing : 0;
const emptyRecord=():FormatRecord=>({played:0,wins:0,losses:0,draws:0});
const addResult=(record:FormatRecord,outcome:number)=>{record.played++;if(outcome===1)record.wins++;else if(outcome===0)record.losses++;else record.draws++;};
/** Elo-scale schedule-adjusted ratings. Fit all results jointly after each finish.
 * Team-only players influence results but cannot enter the table until a 1v1.
 * Historical refits also capture indirect changes when an opponent plays again.
 */
export function eloRatings(games:Game[],rivalries:Rivalry[],players:Player[]=[],mode:EloMode='all',now=Date.now()){
  const active=rivalries.filter(r=>!r.deleted_at&&hasDistinctSides(r)&&(['a','b'] as const).every(side=>{
    const team=sidePlayers(r,side);return team.length>=1&&team.length<=2&&new Set(team.map(p=>p.id)).size===team.length;
  }));
  const parents=new Map(active.map(r=>[r.id,r]));
  const roster=allPlayers(active,players).sort((a,b)=>a.id.localeCompare(b.id));
  const index=new Map(roster.map((p,i)=>[p.id,i]));
  const rows:EloRow[]=roster.map(player=>({player,rating:1500,rank:null,played:0,wins:0,losses:0,draws:0,peak:1500,weekDelta:0,weekGames:0,history:[],records:{singles:emptyRecord(),doubles:emptyRecord(),uneven:emptyRecord()}}));
  const cutoff=eloWeekStart(now);
  const completed=games.filter(g=>parents.has(g.rivalry_id)&&!g.deleted_at&&g.ended_at&&Number.isFinite(Date.parse(g.started_at))&&Date.parse(g.started_at)<=Date.parse(g.ended_at)&&Date.parse(g.ended_at)<=now)
    .sort((a,b)=>Date.parse(a.ended_at!)-Date.parse(b.ended_at!)||Date.parse(a.started_at)-Date.parse(b.started_at)||a.id.localeCompare(b.id));
  const records=completed.map(game=>{
    const rivalry=parents.get(game.rivalry_id)!,a=sidePlayers(rivalry,'a'),b=sidePlayers(rivalry,'b');
    const format=a.length===1&&b.length===1?'singles':a.length===2&&b.length===2?'doubles':'uneven';
    const s=score(game.goals),outcome=s.a===s.b?.5:s.a>s.b?1:0;
    for(const [team,result] of [[a,outcome],[b,1-outcome]] as const)for(const player of team)addResult(rows[index.get(player.id)!].records[format],result);
    return {game,rivalry,a,b,format,outcome,margin:Math.abs(s.a-s.b)};
  });
  const eligible=records.filter(r=>mode==='all'||(mode==='solo'?r.format==='singles':r.format!=='singles'));
  const impacts=new Map<string,EloGame>(),evidence:RatingEvidence[]=[];
  let values=roster.map(()=>0);
  const advanceSeason=seasonTransition(rows);
  for(const record of eligible){
    advanceSeason(Date.parse(record.game.ended_at!));
    const {game,rivalry,a,b,format,outcome,margin}=record;
    const multiplier=eloMarginWeight(margin,outcome===.5);
    const members=[...a.map(p=>({index:index.get(p.id)!,coefficient:1/a.length})),...b.map(p=>({index:index.get(p.id)!,coefficient:-1/b.length}))];
    const offset=ELO_RULES.handicap*(a.length-b.length)/RATING_SCALE;
    const expected=probability(offset+members.reduce((sum,m)=>sum+values[m.index]*m.coefficient,0));
    evidence.push({members,outcome,offset,weight:multiplier*(format==='singles'?1:format==='doubles'?ELO_RULES.teamWeight:ELO_RULES.unevenWeight)});
    const next=fitRatings(evidence,values),before=rows.map(row=>row.rating);
    const participants=new Set([...a,...b].map(p=>p.id));
    rows.forEach((row,i)=>{
      const delta=(next[i]-values[i])*RATING_SCALE;
      // The offline schedule fit still uses all results. Carry the fixed
      // season adjustment forward through each subsequent refit.
      row.rating=1500+next[i]*RATING_SCALE+seasonOffset(row);row.peak=Math.max(row.peak,row.rating);
      // Weekly totals include indirect schedule updates, even without a new game.
      if(Date.parse(game.ended_at!)>=cutoff)row.weekDelta+=delta;
      if(participants.has(row.player.id)||Math.abs(delta)>1e-6)row.history.push({gameId:game.id,at:game.ended_at!,before:before[i],rating:row.rating,delta,participated:participants.has(row.player.id)});
    });
    const changes:EloChange[]=[];
    for(const [side,team,result] of [['a',a,outcome],['b',b,1-outcome]] as const)for(const player of team){
      const i=index.get(player.id)!,row=rows[i];addResult(row,result);
      if(Date.parse(game.ended_at!)>=cutoff)row.weekGames++;
      changes.push({player:row.player,side,before:before[i],after:row.rating,delta:row.rating-before[i],expected:side==='a'?expected:1-expected});
    }
    impacts.set(game.id,{game,rivalry,changes,marginMultiplier:multiplier});values=next;
  }
  advanceSeason(now);
  const table=rows.filter(row=>row.records.singles.played>0).sort((a,b)=>Number(b.played>0)-Number(a.played>0)||Number(b.rating.toFixed(1))-Number(a.rating.toFixed(1))||a.player.name.localeCompare(b.player.name)||a.player.id.localeCompare(b.player.id));
  table.forEach((row,i)=>{row.rank=row.played?(i>0&&eloNumber(table[i-1].rating)===eloNumber(row.rating)?table[i-1].rank:i+1):null;});
  return {fit:{evidence,values,roster,ratings:Object.fromEntries(rows.map(r=>[r.player.id,r.rating]))},rows:table,allRows:rows,impacts,gameCount:eligible.length,weekStart:cutoff,
    ...weeklyMovers(table)};
}

/** Largest single-player swing, not the sum across a larger team's roster. */
export function weeklyImpactGames(impacts:Iterable<EloGame>,weekStart:number) {
  return [...impacts].filter(impact=>impact.method!=='legacy'&&Date.parse(impact.game.ended_at!)>=weekStart).flatMap(impact=>{
    const largest=[...impact.changes].sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)||a.player.id.localeCompare(b.player.id))[0];
    return largest&&Math.abs(largest.delta)>=.05?[{...impact,largest}]:[];
  }).sort((a,b)=>Math.abs(b.largest.delta)-Math.abs(a.largest.delta)||Date.parse(b.game.ended_at!)-Date.parse(a.game.ended_at!)||a.game.id.localeCompare(b.game.id)).slice(0,3);
}
