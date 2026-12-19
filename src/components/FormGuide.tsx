import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { eloDelta } from '../lib/elo';
import type { formBook } from '../lib/formBook';
import { TREND_RUNGS, TREND_RUNG_NAMES } from '../lib/personalTrends';
import { gameDate } from '../lib/time';
import { RungStrip, TrendComparison } from './HomeTrends';

const signed=(value:number)=>value>0?'+'+value:value<0?'−'+Math.abs(value):'0';

export function FormGuide({book,id}:{book:ReturnType<typeof formBook>;id:string}) {
  const {current:c,previous:p,comparable,points:rolling}=book;
  const [cursor,track]=useState<number|null>(null);
  const selected=cursor!==null&&rolling.length>1?rolling[cursor]:null;
  const at=selected?.game.ended_at;
  const opponent=selected?.opponents.join(' & ');
  const inspect=(e:React.PointerEvent<HTMLDivElement>)=>{
    if(rolling.length<2||e.currentTarget.tabIndex<0)return;
    const {left,width}=e.currentTarget.getBoundingClientRect();
    const pct=((e.clientX-left)/width*112-7)/98;
    track(Math.round(Math.max(0,Math.min(1,pct))*(rolling.length-1)));
  };
  const mix=comparable && c.goals>0 && p.goals>0;
  const metrics=[
    {key:'pace',label:'Scoring pace',digits:2,unit:' goals per minute',current:c.pace,
      prior:book.paceDelta===null?null:p.pace,delta:book.paceDelta,values:rolling.map(v=>v.pace)},
    {key:'elo',label:'Overall Elo',digits:1,unit:' Elo',current:book.elo,prior:book.before,
      delta:book.eloDelta,values:rolling.map(v=>v.elo)}
  ];
  return <section className="guide" aria-label="Your recent trends">
    <header><h2>Your recent trends</h2><Link to={'/players/'+encodeURIComponent(id)+'/games'}>{c.count===1?'Last game':c.count?'Last '+c.count+' games':'Games'} <ArrowUpRight size={15}/></Link></header>
    {!c.count?<p>Your first result goes here.</p>:<>
      <div className="trio">
      {metrics.map(({key,label,digits,unit,current,prior,delta,values})=>{
        const pace=key==='pace', elo=key==='elo';
        const change=delta===null?null:+delta.toFixed(digits);
        const movement=elo?selected?.eloDelta:selected?.paceDelta;
        const step=movement==null?null:+movement.toFixed(digits);
        const pointChange=step===null?null:(step>0?'+':step<0?'−':'')+Math.abs(step).toFixed(digits);
        const reading=selected&&cursor!==null?values[cursor]:current;
        const scope=elo?'after each game':'per game';
        return <div className={'measure '+key} key={key}>
          <div className="measure-label">{label}
            {selected?step!==null&&<span className="point-change" data-sign={Math.sign(step)}>{pointChange}</span>
              :prior!==null&&<small>was {prior.toFixed(digits)}</small>}
          </div>
          <div className="reading"><b>{reading==null?'—':reading.toFixed(digits)}</b>{pace&&<small>goals/min</small>}</div>
          <div className="graph" onPointerMove={inspect} onPointerDown={inspect}
            onPointerLeave={()=>track(null)} onPointerCancel={()=>track(null)} onPointerUp={e=>{if(e.pointerType==='touch')track(null)}}
            tabIndex={rolling.length>1&&current!==null?0:undefined} role={rolling.length>1&&current!==null?'slider':undefined} aria-label={label+' '+scope}
            aria-valuemin={1} aria-valuemax={rolling.length} aria-valuenow={(selected?cursor!:rolling.length-1)+1}
            aria-valuetext={(opponent?'vs '+opponent+' · ':'')+(at?gameDate(at)+' · ':'')+(reading===null?'No data':reading.toFixed(digits)+unit)
              +(pointChange===null?'':' · '+pointChange+unit+(pace?' vs previous game':' this game'))}
            onBlur={()=>track(null)} onKeyDown={e=>{
              if(e.key==='Escape')track(null);
              if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
                e.preventDefault();track(Math.max(0,Math.min(rolling.length-1,(cursor??rolling.length-1)+(e.key==='ArrowLeft'?-1:1))));
              }
            }}>
            {selected&&<i className="cursor" style={{left:((7+cursor!*98/(rolling.length-1))/112*100)+'%'}}/>}
            <TrendComparison wide label={label} current={current} previous={prior} values={values} digits={digits}
              perGame domain={elo?book.bounds:undefined} reference={elo?prior??undefined:undefined} unit={unit}/></div>
          {selected&&opponent?<div className="baseline matchup">vs <strong>{opponent}</strong></div>:
            selected&&at?<div className="baseline"><strong>Game {cursor!+1}</strong> · {gameDate(at).replace(/, .*/, '')}</div>:
            change!==null?<div className="baseline"><strong data-sign={Math.sign(change)}>{elo?eloDelta(change):signed(change)}</strong> {elo?'in '+c.count+(c.count===1?' game':' games'):'vs previous ten'}</div>:
            <div className="baseline">{pace?c.timedCount+(c.timedCount===1?' timed game':' timed games'):'No rated games'}</div>}
        </div>
      })}
      <div className="mix">
        <div className="measure-label">Rung mix <small>{c.goals} {c.goals===1?'goal':'goals'}</small></div>
        <RungStrip current={c}/>
        {TREND_RUNGS.map((r,i)=>{
          const v=c.goals?100*c.rungs[r]/c.goals:0;
          const diff=mix?Math.round(v-100*p.rungs[r]/p.goals):0;
          return <div className="rod" key={r} title={c.rungs[r]+' goals from '+TREND_RUNG_NAMES[r].toLowerCase()}>
            <span><i aria-hidden="true" data-rung={i}/>{TREND_RUNG_NAMES[r]}</span>
            <div aria-hidden="true" className="rail"><i style={{width:v+'%'}}/><em style={{left:v+'%'}}><u/></em></div>
            <b>{c.goals?Math.round(v)+'%':'—'}</b>
            {mix&&<small data-sign={Math.sign(diff)} aria-label={signed(diff)+' percentage points vs previous ten'}>{signed(diff)}</small>}
          </div>
        })}
        {mix&&<small className="mix-note"><span>Change in points</span><span className="mix-short">Pts</span> vs previous ten</small>}
      </div>
      </div>
    </>}
  </section>
}
