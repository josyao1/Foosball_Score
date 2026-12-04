import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import type { fullPlayerProfile } from '../lib/playerProfile';
import { sidePlayers } from '../lib/participants';
import { otherSide, type Rivalry } from '../lib/types';
import { clock } from '../lib/stats';
import { gameDate, gameTime } from '../lib/time';
import { playerAppearance } from '../lib/playerAppearance';
import { PlayerJersey } from './PlayerJersey';
import { RecordVisual } from './HomePersonalBests';

type Model=NonNullable<ReturnType<typeof fullPlayerProfile>>;
export function ProfileArchrival({model}:{model:Model}) {
  const candidates=model.chemistry?.singles.filter(pair=>pair.wins+pair.losses>0) ?? [];
  const distance=(pair:typeof candidates[number])=>Math.abs(pair.wins/(pair.wins+pair.losses)-0.5);
  const closest=Math.min(...candidates.map(distance));
  // Treat win rates within five percentage points of the closest matchup as
  // similarly balanced, then prefer the rivalry backed by more decided games.
  const rival=candidates.filter(pair=>distance(pair)<=closest+0.05+Number.EPSILON).sort((a,b)=>
    (b.wins+b.losses)-(a.wins+a.losses) || distance(a)-distance(b)
    || a.person.name.localeCompare(b.person.name)
  )[0];
  if(!rival)return <div className="profile-archrival-empty"><span>Archrival · 1v1</span><small>No decided 1v1 games yet</small></div>;
  const latest=rival.recent.at(-1)!;
  return <Link className="profile-archrival" to={`/rivalry/${latest.game.rivalry_id}`} aria-label={`View 1v1 archrival ${rival.person.name}`}>
    <PlayerJersey name={rival.person.name} appearance={playerAppearance(rival.person)} decorative/>
    <span className="profile-archrival-person"><small>Archrival · 1v1</small><strong>{rival.person.name}</strong><small>{rival.played} {rival.played===1?'game':'games'} · closest matchup</small></span>
    <span className="profile-archrival-record"><strong>{rival.wins}W–{rival.losses}L</strong>{rival.draws>0&&<small>{rival.draws} drawn</small>}</span>
    <ArrowUpRight size={15} aria-hidden="true"/>
  </Link>;
}
export function ProfileBestGames({model,rivalries}:{model:Model;rivalries:Rivalry[]}) {
  const p=model.passport,parents=new Map(rivalries.map(r=>[r.id,r]));
  const records=[
    {kind:'run' as const,label:'Biggest run',best:p.bestRun,value:p.bestRun?.value,unit:'straight'},
    {kind:'comeback' as const,label:'Best comeback',best:p.bestComeback,value:p.bestComeback?.value,unit:'goals down'},
    {kind:'quickest' as const,label:'Quickest win',best:p.quickestWin,value:p.quickestWin?clock(p.quickestWin.value):null,unit:''},
  ];
  return <section className="profile-panel profile-record-book"><header><h2>Personal bests</h2><span>Playing solo</span></header>{records.map(({kind,label,best,value,unit},index)=>{
    const r=best&&parents.get(best.game.rivalry_id),entry=best&&model.entries.find(e=>e.game.id===best.game.id);
    const side=r?(['a','b'] as const).find(side=>sidePlayers(r,side).some(person=>person.id===p.key)):undefined;
    const content=<><span className="profile-record-number" aria-hidden="true">0{index+1}</span><div className="profile-record-copy"><span>{label}</span><strong>{value??'—'}{best&&unit&&<small>{unit}</small>}</strong><span>{entry?`${entry.own}–${entry.against} vs ${entry.opponent}`:'No qualifying game yet'}</span>{best&&<time>{gameDate(best.game.started_at)}</time>}</div>{best&&side&&<div className="profile-record-art"><RecordVisual kind={kind} game={best.game} side={side}/></div>}{best&&<ArrowUpRight className="profile-record-arrow" size={14} aria-hidden="true"/>}</>;
    return best?<Link key={kind} className="profile-record-feature" to={`/game/${best.game.id}`} aria-label={`View ${label.toLowerCase()} game`}>{content}</Link>:<div key={kind} className="profile-record-feature">{content}</div>;
  })}<div className="profile-streak-feature"><span>Longest win streak<small>All formats</small></span><div className="profile-streak-dots" aria-hidden="true">{Array.from({length:Math.min(p.bestStreak,10)},(_,i)=><i key={i}/>)}</div><strong>{p.bestStreak}<small> wins</small></strong></div></section>;
}
export function ProfileRecentGames({model,rivalries}:{model:Model;rivalries:Rivalry[]}) {
  const parents=new Map(rivalries.map(r=>[r.id,r]));
  return <section className="profile-panel profile-recent profile-recent-journal"><header><h2>Recent games</h2><Link to={`/players/${encodeURIComponent(model.player.id)}/games`}>View all <ArrowUpRight size={14}/></Link></header>{model.entries.length?<ol className="profile-game-journal" aria-label={`${model.player.name} recent games`}>{model.entries.slice(0,5).map(entry=>{
    const r=parents.get(entry.game.rivalry_id),side=r&&(['a','b'] as const).find(s=>sidePlayers(r,s).some(p=>p.id===model.player.id));
    const opponents=r&&side?sidePlayers(r,otherSide(side)):[];
    return <li key={entry.game.id}><Link to={`/game/${entry.game.id}`} aria-label={`${entry.result==='W'?'Won':entry.result==='L'?'Lost':'Drew'} ${entry.own}–${entry.against} vs ${entry.opponent}. View game`}><span className="profile-journal-result" data-result={entry.result}>{entry.result}</span><span className="profile-journal-copy"><strong>vs {entry.opponent}</strong><small>{gameDate(entry.game.started_at)} · {gameTime(entry.game.started_at)}</small>{entry.teammates.length>0&&<small>with {entry.teammates.join(' & ')}</small>}</span><span className="profile-journal-kits" aria-hidden="true">{opponents.map(p=><PlayerJersey key={p.id} name={p.name} appearance={playerAppearance(p)} decorative/>)}</span><strong className="profile-journal-score">{entry.own}<span>–</span>{entry.against}</strong><ArrowUpRight size={14} aria-hidden="true"/></Link></li>;
  })}</ol>:<p className="profile-caption">Finished games will appear here.</p>}</section>;
}
