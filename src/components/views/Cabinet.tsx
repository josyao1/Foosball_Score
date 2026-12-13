import { useState, type CSSProperties } from 'react';
import { LockKeyhole, Sparkles } from 'lucide-react';
import { ACHIEVEMENTS, type AchievementId } from '../../lib/achievements';
import type { fullPlayerProfile } from '../../lib/playerProfile';
import { gameDate } from '../../lib/time';
import { AchievementIcon } from '../AchievementIcon';
import './cabinet.css';

type Model=NonNullable<ReturnType<typeof fullPlayerProfile>>;
type Medal=typeof ACHIEVEMENTS[number];

export function Cabinet({model,select}:{model:Model;select:(id:AchievementId)=>void}) {
  const {passport:p,people,rare,activePlayers,entries}=model;
  const [filter,setFilter]=useState('All');
  const recent=[...rare].sort((a,b)=>Date.parse(b.game.ended_at!)-Date.parse(a.game.ended_at!)).slice(0,3);
  const earned=rare.length;
  const totals={All:ACHIEVEMENTS.length,Earned:earned,Locked:ACHIEVEMENTS.length-earned};
  const progress:Partial<Record<AchievementId,string>>={
    streak:`Best ${p.bestStreak}/5`,comeback:`Solo best ${p.bestComeback?.value??0}/6`,
    extra:`Best ${entries.reduce((max,e)=>e.result==='W'?Math.max(max,e.own):max,0)}/14`
  };
  function medal(badge:Medal,spotlight=false) {
    const {id,name,color}=badge,game=p.achievements[id];
    const secret=!game&&(id==='fourTwenty'||id==='sixtySeven');
    const owners=people.filter(person=>person.played&&person.achievements[id]).length;
    const share=owners/Math.max(1,activePlayers);
    const metal=share<=.2?'Gold':share<=.5?'Silver':'Bronze';
    const count=p.achievementHistory[id]?.length??1;
    const note=spotlight?`${owners} of ${activePlayers} players`:game?(count>1?'×'+count:metal):secret?'Tap to reveal':progress[id]??'Locked';
    return <button className="cab-badge" data-metal={game?metal:'Locked'} key={id} onClick={()=>select(id)}
      title={game?`${metal} · ${owners} of ${activePlayers} players`:secret?'Reveal secret':badge.requirement}
      style={{'--badge-ink':color} as CSSProperties} aria-haspopup="dialog">
      <span className="cab-coin">{secret?<LockKeyhole/>:<AchievementIcon id={id}/>}</span>
      <span><b>{secret?'Secret badge':name}</b><small>{note}</small></span>
    </button>;
  }
  return <div className="cabinet">
    <header><h2>Trophy cabinet <small>{earned} / {ACHIEVEMENTS.length}</small></h2></header>
    {earned>0&&<aside>
        <section className="cab-shelf"><h3><Sparkles size={15}/> Rarest earned</h3>
          <div>{rare.slice(0,3).map(b=>medal(b,true))}</div>
        </section>
        <section className="cab-new"><h3>Recently unlocked</h3>
          {recent.map(b=><button key={b.id} aria-label={b.name} title={b.name} onClick={()=>select(b.id)} style={{'--badge-ink':b.color} as CSSProperties}><AchievementIcon id={b.id}/><b>{b.name}</b><small>{gameDate(b.game.ended_at!)}</small></button>)}
        </section>
    </aside>}
    <section>
      <div className="cab-filters" role="group" aria-label="Filter badges">{Object.entries(totals).map(([key,n])=><button key={key} aria-pressed={key===filter} onClick={()=>setFilter(key)}>{key} <small>{n}</small></button>)}</div>
      <div className="cab-grid">{ACHIEVEMENTS.filter(b=>filter==='All'||!!p.achievements[b.id]===(filter==='Earned')).map(b=>medal(b))}</div>
      {totals[filter as keyof typeof totals]===0&&<p>{earned?'Every badge unlocked.':'No badges earned yet.'}</p>}
    </section>
  </div>;
}
