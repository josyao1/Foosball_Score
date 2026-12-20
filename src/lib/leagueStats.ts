import { trainingTime, type TrainingSession } from './training';
import { hasDistinctSides, sidePlayers } from './participants';
import { leaderPeriodStart, type LeaderPeriod } from './leaderboard';
import { gameHighlights } from './records';
import { creditedSide, winner } from './stats';
import { leagueDays, pacificDay } from './weeklyFeature';
import type { Game, Rivalry, Rung } from './types';

export const LEAGUE_RUNGS: Rung[] = ['attacker', 'middle', 'defender', 'goalie'];
const localStart = new Intl.DateTimeFormat('en-US', {timeZone:'America/Los_Angeles',weekday:'short',hour:'numeric',hourCycle:'h23'});
export const leaguePercent = (value:number,total:number) => total ? Math.round(value/total*100) : 0;

/** Periods use completion time, like the leaderboard; activity buckets use Pacific start time. */
export function leagueStats(games:Game[],rivalries:Rivalry[],period:LeaderPeriod,now:number,training?:TrainingSession[]) {
  const active=rivalries.filter(r=>!r.deleted_at&&hasDistinctSides(r));
  const parents=new Map(active.map(r=>[r.id,r])),cutoff=leaderPeriodStart(period,now);
  const completed=games.filter(g=>!g.deleted_at&&g.ended_at&&Date.parse(g.ended_at)>=cutoff&&Date.parse(g.ended_at)<=now&&parents.has(g.rivalry_id));
  const rungs:Record<Rung,number>={attacker:0,middle:0,defender:0,goalie:0};
  const types={regular:0,dunk:0,bank:0,combo:0,own:0};
  const days=Array<number>(7).fill(0),hours=Array<number>(24).fill(0),lengths=Array<number>(4).fill(0);
  const dayLabels=leagueDays(now).map(day=>day.slice(0,3));
  const activity=dayLabels.map(()=>Array<number>(24).fill(0));
  const formats={singles:0,doubles:0,uneven:0},people=new Set<string>(),playedRivals=new Set<string>();
  const dates=new Map<string,number>(),scores=new Map<string,number>(),times:number[]=[];
  let goals=0,totalMs=0,timedGoals=0,close=0,comebacks=0,deuce=0,openerWins=0,openerGames=0,decided=0;
  for(const game of completed) {
    const rivalry=parents.get(game.rivalry_id)!,a=sidePlayers(rivalry,'a'),b=sidePlayers(rivalry,'b');
    [...a,...b].forEach(p=>people.add(p.id));playedRivals.add(rivalry.id);
    if(a.length===1&&b.length===1)formats.singles++;else if(a.length===2&&b.length===2)formats.doubles++;else formats.uneven++;
    for(const goal of game.goals) {
      goals++;
      if(goal.flags.includes('own_goal')){types.own++;continue;}
      rungs[goal.rung]++;
      if(goal.flags.includes('dunk')&&goal.flags.includes('bank'))types.combo++;
      else if(goal.flags.includes('dunk'))types.dunk++;
      else if(goal.flags.includes('bank'))types.bank++;
      else types.regular++;
    }
    const start=Date.parse(game.started_at);
    if(Number.isFinite(start)&&start<=Date.parse(game.ended_at!)) {
      const parts=localStart.formatToParts(start),day=parts.find(p=>p.type==='weekday')!.value,hour=Number(parts.find(p=>p.type==='hour')!.value);
      const weekday=dayLabels.indexOf(day);
      days[weekday]++;hours[hour]++;activity[weekday][hour]++;
      const date=pacificDay(start);dates.set(date,(dates.get(date)??0)+1);
    }
    // Playing time ends at the last recorded goal, never at a delayed Finish tap.
    const ms=game.goals.reduce((last,g)=>Number.isFinite(g.elapsed_ms)?Math.max(last,g.elapsed_ms):last,0);
    if(ms>0){times.push(ms);totalMs+=ms;timedGoals+=game.goals.length;lengths[ms<300000?0:ms<600000?1:ms<900000?2:3]++;}
    const highlights=gameHighlights(game),final=highlights.scores.at(-1)!,win=winner(game);
    const score=`${Math.max(final.a,final.b)}–${Math.min(final.a,final.b)}`;
    scores.set(score,(scores.get(score)??0)+1);
    if(highlights.reachedDeuce)deuce++;
    if(win){
      decided++;if(Math.abs(final.a-final.b)===2)close++;
      if(highlights.largestDeficit[win]>=3)comebacks++;
      if(highlights.goals.length){openerGames++;if(creditedSide(highlights.goals[0])===win)openerWins++;}
    }
  }
  times.sort((a,b)=>a-b);
  const medianMs=times.length?(times[Math.floor((times.length-1)/2)]+times[Math.floor(times.length/2)])/2:null;
  const popular=[...scores].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]??null;
  const busiest=[...dates].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]??null;
  return {completedGames:completed,played:completed.length,goals,totalMs:totalMs+trainingTime(training,undefined,cutoff,now),players:people.size,rivalries:period==='all'?active.length:playedRivals.size,
    rungs,types,dayLabels,days,hours,activity,lengths,formats,timedGames:times.length,medianMs,
    pace:totalMs?timedGoals/(totalMs/60000):null,goalsPerGame:completed.length?goals/completed.length:null,
    close,comebacks,deuce,openerWins,openerGames,decided,popular,busiest};
}
