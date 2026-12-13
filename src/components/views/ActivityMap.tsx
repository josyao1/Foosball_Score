import { useState, type CSSProperties } from 'react';
import { LEAGUE_DAYS } from '../../lib/leagueStats';

const hour=(n:number)=>`${n%12||12}${n%24<12?'am':'pm'}`;
const slots=12;

export function ActivityMap({activity}:{activity:number[][]}) {
  const counts=activity.flatMap(day=>Array.from({length:slots},(_,i)=>day[i*2]+day[i*2+1]));
  const peak=Math.max(...counts);
  const [value,setValue]=useState<number|null>(null);
  if(!peak)return null;
  const index=value??counts.indexOf(peak);
  const start=index%slots*2;
  const total=counts[index]+(counts[index]===1?' game':' games');
  return <section className="table-hours">
    <header><h3>Table traffic</h3><output>{LEAGUE_DAYS[Math.floor(index/slots)]} · {hour(start)}–{hour(start+2)} · <b>{total}</b></output></header>
    <div className="hours-axis" aria-hidden="true">{counts.slice(0,slots).map((_,i)=><small key={i}>{i%2===0?hour(i*2):''}</small>)}</div>
    <div className="hours-grid" tabIndex={0} role="slider" aria-label="Games by weekday and two-hour window" aria-valuemin={0} aria-valuemax={counts.length-1}
      aria-valuenow={index} aria-valuetext={`${LEAGUE_DAYS[Math.floor(index/slots)]} ${hour(start)} to ${hour(start+2)}, ${total}`}
      onKeyDown={e=>{
        const step=({ArrowRight:1,ArrowLeft:-1,ArrowUp:-slots,ArrowDown:slots} as Record<string,number>)[e.key];
        if(!step)return;
        e.preventDefault();
        setValue(Math.max(0,Math.min(index+step,counts.length-1)));
      }}
      onPointerMove={e=>{
        const box=e.currentTarget.getBoundingClientRect();
        const col=Math.floor((e.clientX-box.left)/box.width*slots),row=Math.floor((e.clientY-box.top)/box.height*7);
        if(col>=0&&col<slots&&row>=0&&row<7)setValue(row*slots+col);
      }}>
      {counts.map((n,i)=><span key={i} data-day={i%slots===0?LEAGUE_DAYS[i/slots]:undefined} aria-hidden="true"
        className={index===i?'current':''} onPointerDown={()=>setValue(i)}
        data-empty={!n||undefined} data-dark={n/peak>=.34||undefined}
        style={{'--density':(15+85*Math.sqrt(n/peak))+'%'} as CSSProperties}>{n||null}</span>)}
    </div>
  </section>;
}
