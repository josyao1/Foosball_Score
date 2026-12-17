import { leagueDays } from '../lib/weeklyFeature';
import { Timer } from 'lucide-react';
import { clock } from '../lib/stats';
import { dateFormatter } from '../lib/time';
import { goalPlayer, sidePlayers } from '../lib/participants';
import type { Game, GoalFlag, Rivalry } from '../lib/types';
import type { BookCandidate } from '../lib/recordBook';
import { GoalBall, goalKind, GOAL_LABELS } from './GoalBall';
import { PlayerJersey } from './PlayerJersey';

const weekday = dateFormatter({weekday:'short'});
const hour = dateFormatter({hour:'numeric', hourCycle:'h23'});
const duration = (g:Game) => g.goals.reduce((max,goal)=>Math.max(max,goal.elapsed_ms),0);

export function TableSketch() {
  return <svg className="book-table-sketch" viewBox="0 0 162 102" aria-hidden="true">
    <rect x="10" y="10" width="142" height="82" rx="5" fill="#5d856c20" strokeWidth="2"/>
    <path d="M81 11v80 M11 31h18v40H11 M151 31h-18v40h18 M10 41H5v20h5 M152 41h5v20h-5"/>
    <circle cx="81" cy="51" r="14"/>
    {[1,2,3,5,5,3,2,1].map((count,i)=>{
      const dark = [0,1,3,5].includes(i);
      return <g key={i} transform={`translate(${21+i*17} 0)`}>
        <path d="M0 5v92"/>
        <path d={dark?'M0 92v7':'M0 3v7'} strokeWidth="4" strokeLinecap="round"/>
        {Array.from({length:count},(_,j)=><rect key={j} x="-3" y={47+(j-(count-1)/2)*(count===2?33:count===3?24:15)}
          width="6" height="8" rx="1.5" fill={dark?'#714332':'#fff6df'}/>)}
      </g>;
    })}
    <circle cx="81" cy="59" r="3" fill="#c48d39"/>
  </svg>;
}

function GoalMix({games}:{games:Game[]}) {
  const totals = {regular:0,dunk:0,bank:0,combo:0,own:0};
  for (const game of games) for (const goal of game.goals) totals[goalKind(goal.flags)]++;
  const flags:GoalFlag[][] = [[],['dunk'],['bank'],['bank','dunk'],['own_goal']];
  return <span className="book-goal-mix">{flags.map(group=>{
    const kind=goalKind(group);
    return <span key={kind}><GoalBall flags={group} size={24}/><b>{totals[kind].toLocaleString()}</b><small>{GOAL_LABELS[kind]}</small></span>;
  })}</span>;
}

function DayScorers({games,rivalries}:{games:Game[];rivalries:Map<string,Rivalry>}) {
  const scorers = new Map<string,{name:string; goals:number}>();
  for (const game of games) {
    const r=rivalries.get(game.rivalry_id);
    if (!r) continue;
    const members=[...sidePlayers(r,'a'),...sidePlayers(r,'b')];
    for (const goal of game.goals) {
      if (goal.flags.includes('own_goal')) continue;
      const id=goalPlayer(goal,r);
      const p=members.find(member=>member.id===id);
      if (!p) continue;
      scorers.set(p.id,{name:p.name,goals:(scorers.get(p.id)?.goals??0)+1});
    }
  }
  const ranked=[...scorers.entries()].sort((a,b)=>b[1].goals-a[1].goals);
  if (!ranked.length) return <GoalMix games={games}/>;
  const cutoff = ranked[2]?.[1].goals ?? 0;
  return <span className="book-day-scorers">
    {ranked.filter(([,p])=>p.goals>=cutoff).map(([id,p])=>
      <span key={id}><PlayerJersey name={p.name} decorative/><span>{p.name}<b>{p.goals} goals</b></span></span>)}
  </span>;
}

function HourlyGames({games}:{games:Game[]}) {
  const counts=Array<number>(24).fill(0);
  for (const g of games) counts[Number(hour(g.ended_at!))]++;
  const max=Math.max(...counts);
  const label=(i:number)=>`${i%12 || 12} ${i<12?'am':'pm'}`;
  const summary=counts.flatMap((n,i)=>n?[`${label(i)}: ${n}`]:[]).join(', ');
  return <span className="book-hours">
    <span role="img" aria-label={`Games by Pacific hour, ${summary}`}>{counts.map((n,i)=><i key={i} title={`${label(i)} · ${n} ${n===1?'game':'games'}`} style={{opacity:.09+.91*n/max}}/>)}</span>
    <small>Peak · {counts.flatMap((n,i)=>n===max?[label(i)]:[]).join(', ')} PT · {max} {max===1?'game':'games'} per hour</small>
  </span>;
}

function WeekStrip({games,timed}:{games:Game[];timed:boolean}) {
  const days=leagueDays(Date.parse(games[0].ended_at!)).map(day=>day.slice(0,3));
  const totals=days.map(()=>0);
  for (const g of games) totals[days.indexOf(weekday(g.ended_at!))]+=timed?duration(g):1;
  const peak=Math.max(...totals);
  return <span className={timed?'book-dials':'book-calendar'}>{days.map((day,i)=>{
    const n=totals[i], minutes=Math.round(n/60000);
    if ((day==='Sat'||day==='Sun') && !n) return null;
    const detail=timed?`${minutes} min`:`${n} ${n===1?'game':'games'}`;
    return <span key={day} role="img" aria-label={`${day}: ${detail}`} data-peak={n===peak || undefined}>
      <small>{day}</small>
      {timed && <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r="16" fill="none" stroke="currentColor"/>
        <circle cx="18" cy="18" r="13" fill="none" stroke="currentColor" strokeDasharray="1 5.8"/>
        <path d="M18 18V7" stroke="currentColor" strokeWidth="2" transform={`rotate(${minutes*6} 18 18)`}/>
        <path d="M18 18V11" stroke="currentColor" strokeWidth="2.5" transform={`rotate(${minutes*.5} 18 18)`}/>
        <circle cx="18" cy="18" r="1.7" fill="currentColor"/>
      </svg>}
      <b>{timed?`${Math.floor(minutes/60)}:${String(minutes%60).padStart(2,'0')}`:n}</b>
    </span>;
  })}</span>;
}

export function LeagueRecordArt({id,entry,games,rivalries}:{
  id:string;entry:BookCandidate;games:Map<string,Game>;rivalries:Map<string,Rivalry>;
}) {
  const matches=entry.gameIds.map(key=>games.get(key)).filter((g):g is Game=>!!g);
  if (!matches.length) return null;
  switch(id) {
    case 'weekGames': case 'weekTime': return <WeekStrip games={matches} timed={id==='weekTime'}/>;
    case 'weekGoals': return <GoalMix games={matches}/>;
    case 'dayGames': return <HourlyGames games={matches}/>;
    case 'dayGoals': return <DayScorers games={matches} rivalries={rivalries}/>;
    case 'dayTime': return <span className="book-day-time">
      <Timer size={34} strokeWidth={1.3} aria-hidden="true"/>
      <span>Avg. game<b>{clock(Math.round(entry.value/matches.length))}</b></span>
      <span>Longest game<b>{clock(Math.max(...matches.map(duration)))}</b></span>
    </span>;
    default: return null;
  }
}
