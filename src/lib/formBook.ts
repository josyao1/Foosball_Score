import { SEASON_ONE_START, type SeasonRating } from './seasons';
import type { Game, Rivalry, Side } from './types';
import type { EloPoint } from './elo';
import { otherSide } from './types';
import { goalCredit, sidePlayers } from './participants';
import { playingTime } from './stats';
import { TREND_RUNGS } from './personalTrends';

type Result = { game: Game; rivalry: Rivalry; side: Side };

// Results are newest first. Keep unrated and untimed games on the same x-axis.
export function formBook(results: Result[], id: string, history: EloPoint[], season0?:SeasonRating) {
  const ratings = new Map(history.filter(p=>p.participated).map(p=>[p.gameId,p]));
  const entries = results.slice(0,20).map(({game,rivalry,side})=>{
    const rungs = {attacker:0,middle:0,defender:0,goalie:0};
    let goals = 0;
    for (const goal of game.goals) {
      if (goal.actor_side!==side || goal.flags.includes('own_goal')) continue;
      const credit=goalCredit(goal,rivalry,id);
      rungs[goal.rung]+=credit;
      goals+=credit;
    }
    const ms=playingTime([game]);
    const point=ratings.get(game.id);
    const opponents=sidePlayers(rivalry,otherSide(side)).map(player=>player.name);
    return {game,opponents,rungs,goals,ms,pace:ms>0?goals*60000/ms:null,
      elo:point?.rating??null,before:point?.before??null,eloDelta:point?.delta??null};
  });
  function summarize(batch: typeof entries) {
    const rungs = {attacker:0,middle:0,defender:0,goalie:0};
    const timed=batch.filter(e=>e.pace!==null);
    const ms=timed.reduce((sum,e)=>sum+e.ms,0);
    for(const e of batch) for(const rung of TREND_RUNGS) rungs[rung]+=e.rungs[rung];
    return {count:batch.length, timedCount:timed.length, rungs, goals:batch.reduce((sum,e)=>sum+e.goals,0),
      pace:ms?timed.reduce((sum,e)=>sum+e.goals,0)*60000/ms:null};
  }
  // The first visible dot can still have a preceding game outside the chart.
  const points=entries.slice(0,10).map((entry,i)=>{
    const earlier=entries[i+1]?.pace;
    return {...entry,paceDelta:entry.pace!==null&&earlier!=null?entry.pace-earlier:null};
  }).reverse();
  const current=summarize(points),previous=summarize(entries.slice(10));
  const comparable=previous.count===10;
  const elo=points.slice().reverse().find(point=>point.elo!==null)?.elo??null;
  const before=points.find(point=>point.before!==null)?.before??null;
  // Report only changes from play when the last ten games span a reset.
  const spansReset=season0 && points.some(p=>p.elo!==null && Date.parse(p.game.ended_at!)<SEASON_ONE_START) &&
    points.some(p=>p.elo!==null && Date.parse(p.game.ended_at!)>=SEASON_ONE_START);
  const adjustment=spansReset ? season0.opening-season0.closing : 0;
  const levels=points.flatMap(point=>point.elo===null?[]:[point.elo]);
  if(before!==null) levels.push(before);
  const low=Math.min(...levels),high=Math.max(...levels);
  const pad=Math.max(5,(high-low)*.12);
  return {points,current,previous,comparable,elo,before,
    bounds:levels.length?[low-pad,high+pad] as const:undefined,
    paceDelta:comparable&&current.timedCount===10&&previous.timedCount===10?current.pace!-previous.pace!:null,
    eloDelta:elo!==null&&before!==null?elo-before-adjustment:null};
}
