import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight, Flag, Flame, Medal, Target, Trophy, Zap } from 'lucide-react';
import { goalCredit, goalPlayer } from '../../lib/participants';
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
  const events = new Map<string, { milestones:string[]; bests:string[]; icon:typeof Medal }>();
  function mark(id:string|undefined, title:string, icon=Medal, best=false) {
    if (!id) return;
    const event = events.get(id) ?? { milestones:[], bests:[], icon };
    (best ? event.bests : event.milestones).push(title);
    if (best) event.icon = icon;
    events.set(id, event);
  }

  const rivals = new Map(p.rivals.map(r => [r.rivalry.id, r.rivalry]));
  let wins=0, streak=0, goals=0;
  let streakGame:string|undefined;
  let firstTeamWin=false, firstOvertime=false, firstDunk=false, firstBank=false;
  const best = {goals:0, dunks:0, banks:0};
  const holder = {goals:'', dunks:'', banks:''};
  // Replay only this player's finished games. Keep the first game to set each personal best.
  for (let i=entries.length-1; i>=0; i--) {
    const {game,result,teammates,against} = entries[i];
    const number = entries.length-i;
    if (number===1) mark(game.id,'Debut',Flag);
    if (number%50===0) mark(game.id,'Game no. '+number);
    if (result==='W') {
      wins++;
      streak++;
      if (wins===1) mark(game.id,'First win',Trophy);
      if (wins%25===0) mark(game.id,'Win no. '+wins,Trophy);
      if (teammates.length && !firstTeamWin) {
        firstTeamWin=true;
        mark(game.id,'First team win',Trophy);
      }
      if (against>=9 && !firstOvertime) {
        firstOvertime=true;
        mark(game.id,'First OT win',Zap);
      }
      if (streak===p.bestStreak && streak>=2) streakGame ??= game.id;
    } else streak=0;

    const rivalry=rivals.get(game.rivalry_id);
    if (!rivalry) continue;
    const tally = {goals:0, dunks:0, banks:0};
    const before = goals;
    for (const goal of game.goals) {
      if (goal.flags.includes('own_goal')) continue;
      // Legacy shared credit counts toward career totals, never toward individual shot records.
      const scorer=goalPlayer(goal,rivalry);
      if (!scorer) goals+=goalCredit(goal,rivalry,p.key);
      if (scorer!==p.key) continue;
      goals++;
      tally.goals++;
      if (goal.flags.includes('dunk')) tally.dunks++;
      if (goal.flags.includes('bank')) tally.banks++;
    }
    for (let n=(Math.floor(before/100)+1)*100; n<=goals; n+=100) {
      mark(game.id,'Goal no. '+n.toLocaleString('en-US'),Target);
    }
    if (tally.dunks && !firstDunk) {firstDunk=true;mark(game.id,'First dunk',Target);}
    if (tally.banks && !firstBank) {firstBank=true;mark(game.id,'First bank shot',Target);}
    for (const key of ['goals','dunks','banks'] as const) {
      if (tally[key]<=best[key]) continue;
      best[key]=tally[key];
      holder[key]=game.id;
    }
  }
  mark(streakGame,p.bestStreak+' wins in a row',Flame,true);
  mark(p.achievements.perfect?.id,'First shutout',Trophy);
  mark(p.mastery.allRungs.earned[0]?.id,'Scored from all four rungs',Target);
  mark(p.mastery.recovery.earned[0]?.id,'First win from match point down',Zap);
  if (best.goals>=2) mark(holder.goals,best.goals+' goals in one game',Target,true);
  if (best.dunks>=2) mark(holder.dunks,best.dunks+' dunks in one game',Target,true);
  if (best.banks>=2) mark(holder.banks,best.banks+' banks in one game',Target,true);
  if (p.bestRun && p.bestRun.value>=2) mark(p.bestRun.game.id,p.bestRun.value+' straight goals',Flame,true);
  if (p.quickestWin) mark(p.quickestWin.game.id,'Quickest win · '+clock(p.quickestWin.value),Zap,true);
  if (p.bestComeback) mark(p.bestComeback.game.id,'Won from '+p.bestComeback.value+' down',Zap,true);
  return entries.flatMap(entry => {
    const event=events.get(entry.game.id);
    return event ? [{...entry,...event}] : [];
  });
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
const maxPerPage=7;

export function Career({model}:{model:Model}) {
  const {entries,passport:p}=model;
  const events=useMemo(()=>timeline(model),[model]);
  const [page,setPage]=useState(0);
  const pages=Math.max(1,Math.ceil(events.length/maxPerPage));
  const lastPage=pages-1;
  const current=Math.min(page,lastPage);
  // Keep recent pages full without stranding the debut on a page of its own.
  const boundary = (index:number) => index*maxPerPage -
    (index===lastPage && lastPage>0 && events.length%maxPerPage===1 ? 1 : 0);
  const start=boundary(current), end=boundary(current+1);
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
      {events.slice(start,end).map(({game,icon:Icon,milestones,bests,opponent,own,against})=><Link key={game.id} to={'/game/'+game.id}>
        <span><Icon size={15}/></span>
        <span>
          {milestones.length>0 && <b>{milestones.join(' · ')}</b>}
          {bests.length>0 && <b><span className="career-pb" aria-label="Personal best" title="Personal best">PB</span>{bests.join(' · ')}</b>}
          <small>{gameDate(game.ended_at!)} · vs {opponent}</small>
        </span>
        <strong>{own}–{against}</strong>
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
