import { Link } from 'react-router-dom';
import { ArrowUpRight, Trophy, Timer, ChevronRight } from 'lucide-react';
import { usePlayerAppearance } from '../lib/PlayerAppearanceContext';
import { sidePlayers } from '../lib/participants';
import { gameDate } from '../lib/time';
import { creditedSide, orderedGoals, gameScore, playingTime, clock } from '../lib/stats';
import type { Game, Rivalry } from '../lib/types';
import type { useWeeklyFeature } from '../lib/useWeeklyFeature';
import { PlayerJersey } from './PlayerJersey';

type Feature = ReturnType<typeof useWeeklyFeature>;
const forTeam = (r:Rivalry,s:'a'|'b')=>sidePlayers(r,s).map(p=>p.name).join(' & ');

function LeadTime({rivalry, times}:{rivalry:Rivalry;times:Record<'a'|'b'|'tied',number>}) {
  const left=usePlayerAppearance(sidePlayers(rivalry,'a')[0]?.name??"");
  const right=usePlayerAppearance(sidePlayers(rivalry,'b')[0]?.name??"");
  const colors={a:left.color,tied:'#bc9c79',b:right.color===left.color?'var(--grass)':right.color};
  const order=['a','tied','b'] as const;
  const total=times.a+times.tied+times.b;
  if (!total) return null;
  // Allocate the remaining whole seconds to the largest fractions.
  const display={...times};
  let remaining=Math.floor(total/1000)-order.reduce((sum,k)=>sum+Math.floor(times[k]/1000),0);
  for(const key of [...order].sort((a,b)=>times[b]%1000-times[a]%1000)){
    if(remaining<=0) break;
    display[key]+=1000;
    remaining--;
  }
  return <div className="lead-time">
    <h3>Time in the lead</h3>
    <div className="lead-track" aria-hidden="true">
      {order.map(key=>times[key]>0&&<i key={key} style={{flex:times[key],background:colors[key]}}/>)}
    </div>
    <div className="lead-values">
      {order.map(key=><span key={key}>
        <span><i style={{background:colors[key]}}/>{key==='tied'?'Tied':forTeam(rivalry,key)}</span>
        <b>{clock(display[key])}</b>
      </span>)}
    </div>
  </div>
}

export function HomeMatch({game,rivalry,weekly,rank}:{game:Game;rivalry:Rivalry;weekly?:Feature['best'];rank?:number}){
  const scores=gameScore(game);
  const start=game.tournament?.start;
  const path=[(start?.a??0)-(start?.b??0)];
  const times={a:0,b:0,tied:0};
  let last=0;
  for(const goal of orderedGoals(game.goals)){
    const lead=path.at(-1)!;
    const at=Math.max(last,goal.elapsed_ms);
    times[lead===0?'tied':lead>0?'a':'b']+=at-last;
    last=at;
    path.push(lead+(creditedSide(goal)==='a'?1:-1));
  }
  const max=Math.max(1,...path.map(Math.abs));
  return <Link to={'/game/'+game.id} className={'match '+(weekly?'spotlight':'felt')}>
    <div className="match-top"><span>{weekly&&<Trophy size={17}/>}{weekly?'Game of the week':'Your last game'}</span><span><Timer size={14}/>{clock(playingTime([game]))} <ArrowUpRight size={16}/></span></div>
    <div className="duel">
      {(['a','b'] as const).map(s=><div key={s} className="player"><div>{sidePlayers(rivalry,s).map(p=><PlayerJersey key={p.id} name={p.name} decorative/>)}</div><b>{forTeam(rivalry,s)}</b></div>)}
      <div className="score"><b>{scores.a}</b><i>–</i><b>{scores.b}</b></div>
    </div>
    {weekly&&<div className="trail">
      <svg viewBox="0 0 300 44" preserveAspectRatio="none" aria-label="Goal difference after each goal" role="img">
        <path d="M0 22H300" stroke="currentColor" opacity=".35" strokeDasharray="3 3"/>
        <polyline points={path.map((v,i)=>[3+i*294/Math.max(path.length-1,1),22-v/max*17].join(',')).join(' ')} stroke="currentColor" fill="none" strokeWidth="2" strokeLinejoin="round"/>
        {path.map((v,i)=><circle key={i} cx={3+i*294/Math.max(path.length-1,1)} cy={22-v/max*17} r="2.6" fill="currentColor"/>)}
      </svg>
      <strong>{weekly.captions[0]}</strong>
    </div>}
    <LeadTime rivalry={rivalry} times={times}/>
    <div className="match-foot"><span>{gameDate(game.ended_at!)}</span>{weekly?<span>{rank&&rank<=20&&<>Hall of Fame #{rank} · </>}{weekly.rating.total.toFixed(1)} intensity</span>:<span>Match report <ChevronRight size={14}/></span>}</div>
  </Link>
}
