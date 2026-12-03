import { useMemo, useState } from 'react';
import { CountUp } from './CountUp';
import { Link } from 'react-router-dom';
import { Activity, ArrowUpRight, Swords, Target, Timer } from 'lucide-react';
import type { Game, Rivalry } from '../lib/types';
import { hasDistinctSides } from '../lib/participants';
import { leaderPeriodStart } from '../lib/leaderboard';
import { playingTime, playingTimeLabel } from '../lib/stats';

export function HomeLeagueOverview({games,rivalries,now}:{games:Game[];rivalries:Rivalry[];now:number}) {
  const [period,setPeriod]=useState<'week'|'all'>('week');
  const totals=useMemo(()=>{
    const active=rivalries.filter(r=>!r.deleted_at && hasDistinctSides(r));
    const parents=new Set(active.map(r=>r.id)), cutoff=leaderPeriodStart(period,now);
    const completed=games.filter(g=>!g.deleted_at && g.ended_at && Date.parse(g.ended_at)>=cutoff && Date.parse(g.ended_at)<=now && parents.has(g.rivalry_id));
    return {games:completed.length,goals:completed.reduce((sum,g)=>sum+g.goals.length,0),
      rivalries:period==='all'?active.length:new Set(completed.map(g=>g.rivalry_id)).size,time:playingTime(completed)};
  },[games,rivalries,now,period]);
  return <section className="home-league-overview" aria-label="League overview">
    <header><div><h2>League overview</h2><p>{period==='week'?'Everyone · since Monday, Pacific time':'Everyone · all time'}</p></div>
      <div className="home-league-period" role="group" aria-label="League overview period">{(['week','all'] as const).map(value=><button key={value} type="button" aria-pressed={period===value} onClick={()=>setPeriod(value)}>{value==='week'?'This week':'All time'}</button>)}</div>
    </header>
    <div className="home-league-totals" aria-live="polite">
      <div><Activity size={18} aria-hidden="true"/><strong><CountUp value={totals.games} replayKey={period}/></strong><span>League games</span></div>
      <div><Target size={18} aria-hidden="true"/><strong><CountUp value={totals.goals} replayKey={period}/></strong><span>League goals</span></div>
      <div><Swords size={18} aria-hidden="true"/><strong><CountUp value={totals.rivalries} replayKey={period}/></strong><span>League rivalries</span></div>
      <div><Timer size={18} aria-hidden="true"/><strong><CountUp value={totals.time} replayKey={period} format={playingTimeLabel}/></strong><span>Total table time</span></div>
    </div>
    <Link className="home-league-explore" to="/league-stats">Explore league stats <ArrowUpRight size={14}/></Link>
  </section>;
}
