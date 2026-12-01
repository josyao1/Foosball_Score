import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CircleDot, Eye, Radio, Timer, Zap } from 'lucide-react';
import { PlayerJersey } from '../components/PlayerJersey';
import { GoalBall } from '../components/GoalBall';
import { goalPlayer, sidePlayers } from '../lib/participants';
import { clock, creditedSide, duration, matchPointSide, orderedGoals, score } from '../lib/stats';
import { playerName } from '../lib/types';
import type { Side } from '../lib/types';
import { useStore } from '../lib/store';
import './live-watch.css';

type Burst = {id:string;side:Side};
const SIDES:Side[]=['a','b'];

export function LiveWatch() {
  const {id} = useParams();
  const {games,rivalries} = useStore();
  const [now,setNow] = useState(Date.now());
  const [burst,setBurst] = useState<Burst|null>(null);
  const seen=useRef<{gameId:string;goalId:string|null}|null>(null);
  const game=games.find(g=>g.id===id && !g.deleted_at);
  const rivalry=rivalries.find(r=>r.id===game?.rivalry_id && !r.deleted_at);
  const goals=useMemo(()=>orderedGoals(game?.goals??[]),[game?.goals]);
  const last=goals.at(-1),lastId=last?.id??null;
  useEffect(()=>{
    const timer=window.setInterval(()=>setNow(Date.now()),1000);
    return ()=>window.clearInterval(timer);
  },[]);
  useEffect(()=>{
    if(!game)return;
    if(seen.current?.gameId===game.id && seen.current.goalId!==lastId && last)
      setBurst({id:last.id,side:creditedSide(last)});
    seen.current={gameId:game.id,goalId:lastId};
  },[game?.id,lastId]);
  useEffect(()=>{
    if(!burst)return;
    const timeout=window.setTimeout(()=>setBurst(null),3600);
    return ()=>window.clearTimeout(timeout);
  },[burst]);

  if(!game || !rivalry) return <div className="empty-state"><h1>Game not found</h1><Link className="button secondary" to="/">Back to home</Link></div>;

  const scores=score(game.goals),point=matchPointSide(scores);
  const ended=Boolean(game.ended_at);
  const elapsed=clock(duration(game,now));
  const timeline=goals.reduce<{goal:typeof goals[number];a:number;b:number}[]>((history,goal)=>{
    const previous=history.at(-1);
    const current={a:previous?.a??0,b:previous?.b??0};
    current[creditedSide(goal)]++;
    history.push({goal,...current});
    return history;
  },[]).slice(-6).reverse();

  return <div className="live-watch-page">
    <div className="watch-topline">
      <Link className="rivalry-directory-back" to="/"><ArrowLeft size={16} aria-hidden="true"/>Home</Link>
      <span className="watch-viewer-label"><Eye size={15} aria-hidden="true"/>Spectator view · Read only</span>
    </div>
    <section className="watch-arena" aria-label="Spectator scoreboard">
      <header className="watch-arena-header">
        <span className={'watch-broadcast-status'+(ended?' is-final':'')}><Radio size={14} aria-hidden="true"/>{ended?'Final score':game.paused_at?'Game paused':'Live from the table'}</span>
        <span className="watch-arena-tag">TABLETALK <b>{ended?'FINAL':'LIVE'}</b></span>
      </header>
      <div className="watch-arena-title"><span>Tabletalk match center</span><h1>{ended?'Full time':'At the table'}</h1><p>First to 10 · Win by two</p></div>
      <div className="watch-table-plan" aria-hidden="true">
        <span className="watch-table-goal watch-table-goal-a"/>
        <span className="watch-table-goal watch-table-goal-b"/>
        <span className="watch-table-midline"/>
        <span className="watch-table-center-ring"/>
        {([3,2,5,3,3,5,2,3] as const).map((count,index)=><span key={index} className={'watch-table-rod watch-table-rod-'+index}>{Array.from({length:count},(_,i)=><i key={i}/>)}</span>)}
        <span className="watch-table-ball"/>
      </div>
      <div className="watch-scoreboard" role="group" aria-label={'Score: '+rivalry.player_a+' '+scores.a+', '+rivalry.player_b+' '+scores.b}>
        {SIDES.map(side=><div className={'watch-team watch-team-'+side+(burst?.side===side?' is-scoring':'')} key={side}>
          <div className="watch-team-identity">
            <span className={'watch-kit-badge watch-kit-'+side}>{side==='a'?'Black':'White'}</span>
            <div className="watch-team-jerseys" aria-hidden="true">{sidePlayers(rivalry,side).map(p=><PlayerJersey key={p.id} name={p.name} decorative/>)}</div>
            <strong className="watch-team-name">{playerName(rivalry,side)}</strong>
          </div>
          <div className="watch-score-value">
            <strong key={burst?.side===side?burst.id:side}>{scores[side]}</strong>
            {point===side && !ended && <span className="watch-match-point">Match point</span>}
          </div>
          <div className="watch-goal-progress" aria-label={scores[side]+' goals for '+playerName(rivalry,side)} title="Goal counter">
            {Array.from({length:10},(_,i)=><i key={i} className={i<scores[side]?'filled':''}/>)}
          </div>
        </div>)}
        <span className="watch-versus" aria-hidden="true">VS</span>
        {burst && !ended && <div key={burst.id} className={'watch-goal-burst watch-goal-'+burst.side} role="status">
          <Zap size={24} aria-hidden="true"/> GOAL! <span>{playerName(rivalry,burst.side)}</span>
        </div>}
      </div>
      <footer className="watch-arena-footer">
        <span><Timer size={16} aria-hidden="true"/><b>{elapsed}</b><small>{game.paused_at?'Clock stopped':ended?'Full time':'Match clock'}</small></span>
        <span className="watch-ball-mark" aria-hidden="true"><GoalBall size={28}/></span>
        <span><CircleDot size={15} aria-hidden="true"/><b>{goals.length}</b><small>{goals.length===1?'Goal recorded':'Goals recorded'}</small></span>
      </footer>
    </section>
    <div className="watch-lower">
      <section className="watch-events" aria-label="Latest goals">
        <div className="watch-section-heading"><div><span>Play by play</span><h2>Latest goals</h2></div><small>Newest first</small></div>
        {timeline.length?<ol>{timeline.map(({goal,a,b})=>{
          const beneficiary=creditedSide(goal);
          const scorer=sidePlayers(rivalry,goal.actor_side).find(p=>p.id===goalPlayer(goal,rivalry));
          const label=goal.flags.includes('own_goal')?'Own goal':goal.flags.includes('dunk')&&goal.flags.includes('bank')?'Dunk + bank':goal.flags.includes('dunk')?'Dunk':goal.flags.includes('bank')?'Bank':goal.rung.charAt(0).toUpperCase()+goal.rung.slice(1);
          return <li key={goal.id} className={'watch-event watch-event-'+beneficiary}>
            <span className="watch-event-ball"><GoalBall size={24}/></span>
            <time>{clock(goal.elapsed_ms)}</time>
            <div><strong>{scorer?.name??playerName(rivalry,goal.actor_side)}</strong><small>{label} · {playerName(rivalry,beneficiary)}</small></div>
            <b>{a}–{b}</b>
          </li>;
        })}</ol>:<p className="watch-empty">The match has started. Waiting for the first goal.</p>}
      </section>
      <aside className="watch-info"><span>From the sidelines</span><h2>Just watch the game.</h2><p>This is a viewing-only scoreboard. Scores refresh automatically while the page is open, and new goals get a moment in the spotlight.</p><p className="watch-info-note">To record goals, use the separate scoring screen from Home.</p></aside>
    </div>
  </div>;
}
