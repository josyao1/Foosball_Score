import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight, Flag, Medal, Trophy, Zap } from 'lucide-react';
import { members } from '../../lib/doubles';
import { isTournamentScheduled } from '../../lib/tournamentSchedule';
import { bracket } from '../../lib/tournaments';
import { useStore } from '../../lib/store';
import type { fullPlayerProfile } from '../../lib/playerProfile';
import { gameDate } from '../../lib/time';
import { clock } from '../../lib/stats';
import './career.css';

type Model=NonNullable<ReturnType<typeof fullPlayerProfile>>;

function timeline({entries,passport:p}:Model) {
  const games=[...entries].reverse();
  const wins=games.filter(e=>e.result==='W');
  const events=new Map<string,string[]>();
  function mark(id:string|undefined,title:string) {
    if(id)events.set(id,[...(events.get(id)??[]),title]);
  }
  mark(games[0]?.game.id,'Debut');
  mark(wins[0]?.game.id,'First win');
  for(let i=25;i<=wins.length;i+=25)mark(wins[i-1].game.id,'Win no. '+i);
  for(let i=50;i<=games.length;i+=50)mark(games[i-1].game.id,'Game no. '+i);
  if(p.bestRun)mark(p.bestRun.game.id,p.bestRun.value+' straight goals');
  if(p.quickestWin)mark(p.quickestWin.game.id,'Quickest win · '+clock(p.quickestWin.value));
  if(p.bestComeback)mark(p.bestComeback.game.id,'Won from '+p.bestComeback.value+' down');
  return entries.filter(e=>events.has(e.game.id)).map(e=>({...e,title:events.get(e.game.id)!.join(' · ')}));
}
function Titles({model}:{model:Model}) {
  const {tournaments=[],games}=useStore();
  const cups=tournaments.flatMap(t=>{
    if(t.deleted_at||t.cancelled||isTournamentScheduled(t,model.now))return [];
    const entrant=t.entries.find(e=>members(e).some(m=>m.id===model.player.id));
    if(!entrant)return [];
    const draw=bracket(t,games);
    const won=draw.champion===entrant.id;
    if(draw.champion&&!won)return [];
    const played=draw.matches.filter(m=>!m.bye&&m.winner&&(m.a===entrant.id||m.b===entrant.id));
    const wins=played.filter(m=>m.winner===entrant.id).length;
    const out=draw.matches.some(m=>m.eliminated===entrant.id);
    return [{t,won,out,wins,losses:played.length-wins,partner:members(entrant).find(m=>m.id!==model.player.id)}];
  }).sort((a,b)=>Number(b.won)-Number(a.won)||b.t.created.localeCompare(a.t.created));
  const count=cups.filter(c=>c.won).length;
  return <section className="career-cups">
    <header><Trophy size={26} fill={count?'#eabb5f':'none'}/><h2>{count} tournament {count===1?'title':'titles'}</h2></header>
    {cups.map(({t,won,out,wins,losses,partner})=><Link key={t.id} to={'/tournaments/'+t.id}>
      <span><b>{t.name}</b><small>{won?'Champion':out?'Eliminated':'In contention'}{partner?' · with '+partner.name:''} · {wins}–{losses} series</small></span>
      {won?<Trophy size={18}/>:<ArrowUpRight size={15}/>}
    </Link>)}
    {!cups.length&&<Link to="/tournaments">Explore tournaments <ArrowUpRight size={15}/></Link>}
  </section>;
}
const maxPerPage=5;

export function Career({model}:{model:Model}) {
  const {entries,passport:p}=model;
  const events=timeline(model);
  const [page,setPage]=useState(0);
  // Balance the pages so an older page never has a lone milestone to stretch.
  const pages=Math.max(1,Math.ceil(events.length/maxPerPage));
  const lastPage=pages-1;
  const current=Math.min(page,lastPage);
  const start=Math.ceil(current*events.length/pages);
  const end=Math.ceil((current+1)*events.length/pages);
  const recent=entries.slice(0,10).reverse();
  const next=(Math.floor(p.goals/100)+1)*100;
  return <div className="career-spread">
    <section className="career-chronicle profile-panel">
      <header>
        <h2>Career timeline</h2>
        {lastPage>0&&<nav className="career-pages" aria-label="Career milestones">
          <button aria-label="Newer milestones" disabled={!current} onClick={()=>setPage(current-1)}><ChevronLeft size={16}/></button>
          <span aria-live="polite">{current+1} / {lastPage+1}</span>
          <button aria-label="Older milestones" disabled={current===lastPage} onClick={()=>setPage(current+1)}><ChevronRight size={16}/></button>
        </nav>}
      </header>
      {events.length===0&&<p>Your first game starts the timeline.</p>}
      {events.slice(start,end).map((e,i)=><Link key={e.game.id} to={'/game/'+e.game.id}>
        <span>{start+i===events.length-1?<Flag size={14}/>:e.title.includes('Quickest')?<Zap size={15}/>:<Medal size={15}/>}</span>
        <span><b>{e.title}</b><small>{gameDate(e.game.ended_at!)} · vs {e.opponent}</small></span>
        <strong>{e.own}–{e.against}</strong>
      </Link>)}
    </section>
    <div className="career-summary profile-panel">
      <section className="career-now">
        <h2>Current form</h2>
        <div className="career-results">{recent.map(e=><Link key={e.game.id} to={'/game/'+e.game.id} data-result={e.result}
          aria-label={`${e.result} ${e.own}–${e.against} vs ${e.opponent}`} title={`${e.own}–${e.against} vs ${e.opponent}`}>{e.result}</Link>)}</div>
        <p>Win streak <strong>{p.currentStreak}</strong><span>Career best <strong>{p.bestStreak}</strong></span></p>
        <div className="career-progress"><i style={{width:(p.goals%100)+'%'}}/></div>
        <p>{p.goals.toLocaleString()} goals <span><strong>{next-p.goals}</strong> to {next.toLocaleString()}</span></p>
      </section>
      <Titles model={model}/>
    </div>
  </div>;
}
