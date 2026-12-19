import { SEASON_ONE_START } from '../lib/seasons';
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { useChartScrub } from '../hooks/useChartScrub';
import { eloDelta, eloNumber, type EloGame, type EloRow } from '../lib/elo';
import { eloExplanation } from '../lib/eloExplanation';
import { gameDate, shortTime } from '../lib/time';

const recentCount = 20;
const x = (i:number, total:number) => 8 + i / (total || 1) * 304;

function plot(row:EloRow, recent:boolean) {
  // A season boundary belongs on the chart, never in game history or weekly movers.
  const history: (EloRow['history'][number] | {gameId:null; at:string; before:number; rating:number; delta:number; participated:false})[] =
    recent ? row.history.slice(-recentCount) : [...row.history];
  const reset=row.season0;
  if(reset && reset.opening!==reset.closing) {
    const next=history.findIndex(p=>Date.parse(p.at)>=SEASON_ONE_START);
    if(next!==0 || !recent) history.splice(next<0?history.length:next,0,{
      gameId:null,at:new Date(SEASON_ONE_START).toISOString(),before:reset.closing,
      rating:reset.opening,delta:reset.opening-reset.closing,participated:false,
    });
  }
  const initial = history[0]?.before ?? row.rating;
  const values = [initial, ...history.map(p => p.rating)];
  const low = Math.min(...values) - 20, high = Math.max(...values) + 20;
  const ys = values.map(n => 92 - (n-low)/(high-low)*80);
  const times = values.map((_,i) => i);
  const points = ys.map((y,i) => `${x(i,history.length)},${y}`).join(' ');
  return {initial, history, ys, times, points};
}

type Props = {row:EloRow; compact?:boolean; impacts?:ReadonlyMap<string,EloGame>; format?:string; archived?:boolean};

export function RatingTrail({row,compact=false,impacts,format,archived=false}:Props) {
  // On release keep the chosen match still while the mouse moves to its link.
  const pinned = useRef(false);
  const [recent,setRecent] = useState(false);
  const [index,setIndex] = useState<number|null>(null);
  const {initial,history,ys,times,points} = useMemo(()=>plot(row,recent),[row,recent]);
  const total = history.length;
  const at = Math.min(index ?? total,total);
  const scrub = useChartScrub({
    total, position:at, times, left:8, right:312, width:320, height:104,
    stretch:true, hover:true, seek:n=>setIndex(Math.round(n)),
  });
  const curve = <>
    <polygon points={'8,104 '+points+' 312,104'} fill="currentColor" opacity=".09"/>
    <polyline points={points} fill="none" stroke="currentColor" strokeWidth={compact?3:2.5} strokeLinejoin="round" strokeLinecap="round"/>
  </>;
  if (compact) return <svg className="profile-trail" preserveAspectRatio="none" viewBox="0 0 320 104" role="img" aria-label={`Career Elo from ${initial} to ${eloNumber(row.rating)}, peak ${eloNumber(row.peak)}`}>
    {curve}<circle cx={x(total,total)} cy={ys[total]} r="5" fill="currentColor"/>
  </svg>;

  const point = history[at-1];
  const impact = point?.gameId ? impacts?.get(point.gameId) : undefined;
  const reason = impact && point.participated ? eloExplanation(impact,row.player.id) : null;
  const rating = eloNumber(point?.rating ?? initial);
  const when = point ? gameDate(point.at)+' · '+shortTime(point.at) : recent ? 'Before the last 20 changes' : 'Starting rating';
  const match = point?.gameId===null ? 'Season 1 reset' : reason ? `${reason.outcome} ${reason.ownScore}–${reason.opponentScore} vs ${reason.opponents.map(p=>p.name).join(' & ')}`
    : point?.participated ? 'Game result' : impact ? `Opponent adjustment · ${impact.rivalry.player_a} vs ${impact.rivalry.player_b}` : 'Opponent adjustment';
  const delta = point ? eloDelta(point.delta) : '';
  return <div className="elo-plot">
    <div className="elo-plot-top">
      <span>{format} · {at===total && total ? (archived?'Season 0 final':'Current rating') : at ? 'Past rating' : 'Opening rating'}</span>
      {row.history.length>recentCount && <div role="group" aria-label="Chart range">
        {[false,true].map(short=><button key={String(short)} aria-pressed={short===recent} onClick={()=>{setRecent(short);setIndex(null);}}>{short?'Last 20':archived?'Season 0':'Career'}</button>)}
      </div>}
    </div>
    <div className="elo-detail-score">
      <strong>{rating}</strong>
      {point && <b className={point.delta>=.05?'elo-positive':point.delta<=-.05?'elo-negative':''}>{delta}</b>}
    </div>
    <div className="elo-plot-caption">
      <span>{when}</span>
      {impact ? <Link title={match} to={'/game/'+point.gameId}><span>{match}</span><ArrowUpRight size={14}/></Link> : point && <span>{match}</span>}
    </div>
    {total>0 && <div className="elo-plot-area">
      <svg className="elo-trail" viewBox="0 0 320 104" preserveAspectRatio="none" {...scrub}
        onPointerMove={e=>{if (!pinned.current || e.buttons) scrub.onPointerMove(e);}}
        onPointerUp={e=>{scrub.onPointerUp(e);pinned.current=e.pointerType==='mouse';}}
        onPointerLeave={()=>{pinned.current=false;}}
        role="slider" tabIndex={0} aria-label="Explore Elo history" aria-valuemin={0} aria-valuemax={total}
        aria-valuenow={at} aria-valuetext={[when,rating,delta,point && match].filter(Boolean).join(', ')}>
        <line x1="8" x2="312" y1={ys[0]} y2={ys[0]} className="elo-baseline"/>
        {curve}
        <line x1={x(at,total)} x2={x(at,total)} y1="0" y2="104" stroke="currentColor" strokeDasharray="3 3" opacity=".6"/>
      </svg>
      <i aria-hidden="true" style={{left:x(at,total)/320*100+'%',top:ys[at]/104*100+'%'}}/>
    </div>}
  </div>;
}
