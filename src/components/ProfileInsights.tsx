import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Trophy } from 'lucide-react';
import type { fullPlayerProfile } from '../lib/playerProfile';
import { RUNG_LABELS } from '../lib/players';
import { TREND_RUNGS } from '../lib/personalTrends';
import { gameDate } from '../lib/time';
import { score } from '../lib/stats';
import { AchievementIcon } from './AchievementIcon';
import { GoalBall } from './GoalBall';
type Model = NonNullable<ReturnType<typeof fullPlayerProfile>>;

export function ProfileRarities({model}:{model:Model}) {
  return <section className="profile-rare" aria-label="Rarest achievements"><h3>Rarest in your collection</h3>{model.rare.length ? model.rare.slice(0,3).map(award=><Link className="profile-rare-award" key={award.id} to={`/game/${award.game.id}`} style={{'--award-color':award.color} as CSSProperties}><span className="profile-award-emblem"><AchievementIcon id={award.id}/></span><span><span className="profile-rarity-label">{award.owners===1?'One of a kind':`${award.owners} of ${model.activePlayers} players`}</span><strong>{award.name}</strong><small>{award.requirement}</small><span className="profile-award-earned">Earned {award.times}× · First {gameDate(award.game.started_at)}</span></span><ArrowUpRight size={15}/></Link>):<p className="profile-caption">Your first unlocked achievement will start this collection.</p>}</section>;
}
export function ProfileHall({model}:{model:Model}) {
  return <section className="profile-panel profile-hall"><header><h2>In the Hall of Fame</h2><Trophy size={22}/></header><div className="profile-hall-total"><strong>{model.hall.length}</strong><span>{model.hall.length===1?'game':'games'} in the current top 20</span></div>{model.hall.length ? <><p className="profile-hall-peak">Highest place <b>#{model.hall[0].rank}</b></p><ol>{model.hall.slice(0,3).map(entry=>{const result=score(entry.game.goals);return <li key={entry.game.id}><Link to={`/game/${entry.game.id}`}><b>#{entry.rank}</b><span>{entry.rivalry.player_a} vs {entry.rivalry.player_b}<small>{result.a}–{result.b} · {gameDate(entry.game.started_at)}</small></span><strong>{entry.rating.total.toFixed(1)}<small>Classic score</small></strong><ArrowUpRight size={14}/></Link></li>;})}</ol></>:<p className="profile-caption">Your most dramatic games can earn a place here. Close finishes, comebacks and overtime all contribute to the Classic score.</p>}<Link className="profile-panel-link" to="/hall-of-fame">Explore the Hall of Fame <ArrowUpRight size={15}/></Link></section>;
}
export function ProfileEfficiency({model}:{model:Model}) {
  const e = model.efficiency, minutes = e.ms / 60000;
  const rate = (goals:number,scale=1) => minutes ? (goals / minutes * scale).toFixed(2) : '—';
  const specials = [
    {label:'Dunks',count:e.dunks,flag:'dunk' as const,total:e.goals},
    {label:'Banks',count:e.banks,flag:'bank' as const,total:e.goals},
    {label:'Own goals',count:e.ownGoals,flag:'own_goal' as const,total:e.goals+e.ownGoals},
  ];
  return <section className="profile-panel profile-efficiency">
    <header><h2>Where your pace comes from</h2><span>All time · playing solo</span></header>
    <div className="profile-rates">{TREND_RUNGS.map(rung=><div key={rung}>
      <span>{RUNG_LABELS[rung]}</span><strong>{rate(e.rungs[rung])}</strong><small>goals / min</small>
      <div className="profile-record-track" aria-hidden="true"><i style={{width:`${e.goals?e.rungs[rung]/e.goals*100:0}%`}}/></div><span>{e.rungs[rung]} goals</span>
    </div>)}</div>
    <div className="profile-special-rates">{specials.map(item=><div key={item.label}>
      <GoalBall flags={[item.flag]} size={36}/><span>
        <strong title={item.flag==='own_goal'?'Own goals divided by personal goals plus own goals':undefined}>{item.total?(item.count/item.total*100).toFixed(1)+'%':'—'}</strong>
        <span>{item.label}{item.flag==='own_goal'?'':' · share of personal goals'}</span><small>{rate(item.count,10)} per 10 minutes</small>
      </span>
    </div>)}</div>
  </section>;
}
