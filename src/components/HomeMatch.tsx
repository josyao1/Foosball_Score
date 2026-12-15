import { Link } from 'react-router-dom';
import { ArrowUpRight, Trophy, Timer, ChevronRight } from 'lucide-react';
import { LeadTime } from './LeadTime';
import { sidePlayers } from '../lib/participants';
import { gameDate } from '../lib/time';
import { gameStats, clock } from '../lib/stats';
import type { Game, Rivalry } from '../lib/types';
import type { useWeeklyFeature } from '../lib/useWeeklyFeature';
import { PlayerJersey } from './PlayerJersey';

type Feature = ReturnType<typeof useWeeklyFeature>;
const forTeam = (r:Rivalry,s:'a'|'b')=>sidePlayers(r,s).map(p=>p.name).join(' & ');

function leadSummary(path:number[]){
  let ties=0, changes=0, leader=0;
  for(const lead of path.slice(1)){
    if(!lead){ties++;continue;}
    if(leader*lead<0) changes++;
    leader=lead;
  }
  return [
    ties && (ties===1?'Tied once':`Tied ${ties} times`),
    changes && `${changes} lead ${changes===1?'change':'changes'}`,
  ].filter(Boolean).join(' · ') || (leader?'Led from the opening goal':'');
}

export function HomeMatch({game,rivalry,weekly,rank,result}:{game:Game;rivalry:Rivalry;weekly?:Feature['best'];rank?:number;result?:'W'|'L'|'D'}){
  const {momentum}=gameStats(game);
  const scores=momentum.at(-1)!;
  const path=momentum.map(point=>point.lead);
  const max=Math.max(1,...path.map(Math.abs));
  const caption=weekly?weekly.captions[0]:leadSummary(path);
  return <Link to={'/game/'+game.id} className={weekly ? 'match' : 'match last-game'}>
    <div className="match-top">
      <span>{weekly&&<Trophy size={17}/>}{weekly?'Game of the week':'Your last game'}
        {result&&<b className="result-stamp" data-result={result}>{{W:'Win',L:'Loss',D:'Draw'}[result]}</b>}
      </span>
      <span><Timer size={14}/>{clock(scores.elapsed)} <ArrowUpRight size={16}/></span>
    </div>
    <div className="duel">
      {!weekly&&<div className="duel-pitch" aria-hidden="true"><i/></div>}
      {(['a','b'] as const).map(s=><div key={s} className="player"><div>{sidePlayers(rivalry,s).map(p=><PlayerJersey key={p.id} name={p.name} decorative/>)}</div><b>{forTeam(rivalry,s)}</b></div>)}
      <div className="score" data-lead={Math.sign(scores.lead)}><b>{scores.a}</b><i>–</i><b>{scores.b}</b></div>
    </div>
    {path.length>1&&<div className="trail">
      <svg viewBox="0 0 300 44" preserveAspectRatio="none" aria-label="Goal difference after each goal" role="img">
        <path d="M0 22H300" stroke="currentColor" opacity=".35" strokeDasharray="3 3"/>
        <polyline points={path.map((v,i)=>[3+i*294/Math.max(path.length-1,1),22-v/max*17].join(',')).join(' ')} stroke="currentColor" fill="none" strokeWidth="2" strokeLinejoin="round"/>
        {path.map((v,i)=><circle key={i} cx={3+i*294/Math.max(path.length-1,1)} cy={22-v/max*17} r="2.6" fill="currentColor"/>)}
      </svg>
      {caption&&<strong>{caption}</strong>}
    </div>}
    <LeadTime rivalry={rivalry} momentum={momentum}/>
    <div className="match-foot">
      <span>{gameDate(game.ended_at!)}</span>
      {weekly ? <>
        {rank && <b className="match-rank" title={rank<=20?'Hall of Fame':undefined}>All-time #{rank}</b>}
        <span>{weekly.rating.total.toFixed(1)} intensity</span>
      </> : <span>Match report <ChevronRight size={14}/></span>}
    </div>
  </Link>
}
