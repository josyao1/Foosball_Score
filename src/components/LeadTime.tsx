import { memo } from 'react';
import { usePlayerAppearance } from '../lib/PlayerAppearanceContext';
import { sidePlayers } from '../lib/participants';
import { clock, type gameStats } from '../lib/stats';
import type { Rivalry } from '../lib/types';
import './lead-time.css';

export const LeadTime = memo(function LeadTime({rivalry,momentum}:{
  rivalry:Rivalry;
  momentum:ReturnType<typeof gameStats>['momentum'];
}) {
  const left=usePlayerAppearance(sidePlayers(rivalry,'a')[0]?.name??"");
  const right=usePlayerAppearance(sidePlayers(rivalry,'b')[0]?.name??"");
  const colors={a:left.color,tied:'#bc9c79',b:right.color===left.color?'var(--grass, #21584c)':right.color};
  const order=['a','tied','b'] as const;
  // Each interval belongs to the score before the goal. Stop at the last goal.
  const times={a:0,b:0,tied:0};
  for(let i=1;i<momentum.length;i++){
    const {lead,elapsed}=momentum[i-1];
    const interval=momentum[i].elapsed-elapsed;
    if(!Number.isFinite(interval)||interval<0)return null;
    times[lead===0?'tied':lead>0?'a':'b']+=interval;
  }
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
        <span><i style={{background:colors[key]}}/>{key==='tied'?'Tied':sidePlayers(rivalry,key).map(p=>p.name).join(' & ')}</span>
        <b>{clock(display[key])}</b>
      </span>)}
    </div>
  </div>
});
