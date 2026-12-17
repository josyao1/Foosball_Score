import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellOff, Pencil, Plus, X } from 'lucide-react';
import { prepareBackfill, type Backfill, type DraftGoal } from '../lib/backfill';
import { eloDelta, eloNumber, eloRatings, type EloChange } from '../lib/elo';
import { hybridEloRatings } from '../lib/hybridElo';
import type { GameFormat, Rosters } from '../lib/gameStart';
import { allPlayers } from '../lib/participants';
import { clock, duration, isWinningScore, score } from '../lib/stats';
import { useStore } from '../lib/store';
import { gameDate, gameTime } from '../lib/time';
import { RUNGS, type Game, type GoalFlag, type Rung } from '../lib/types';
import { pacificDay } from '../lib/weeklyFeature';
import { ConfirmDialog } from './Dialog';
import { GoalBall, goalKind, GOAL_LABELS } from './GoalBall';
import { PlayerJersey } from './PlayerJersey';
import { RivalryBench, RIVALRY_CAPACITIES } from './RivalryBench';
import { SegmentedSwitch } from './SegmentedSwitch';
import './backfill.css';

const kinds:Record<keyof typeof GOAL_LABELS,GoalFlag[]> = {
  regular:[], dunk:['dunk'], bank:['bank'], combo:['dunk','bank'], own:['own_goal'],
};
type Preview = {game:Game; changes:EloChange[]};
const blankTeams = ():Rosters => ({Black:[], White:[]});
const message = (e:unknown)=>e instanceof Error ? e.message : 'Could not save the game.';

export function BackfillGame() {
  const store=useStore(), navigate=useNavigate();
  const [format,setFormat]=useState<GameFormat>('1v1');
  const [draft,setDraft]=useState<Backfill>(()=>({id:crypto.randomUUID(),date:pacificDay(Date.now()),time:'',rosters:blankTeams(),goals:[]}));
  const [review,setReview]=useState<Preview|null>(null);
  const [error,setError]=useState('');
  const lock=useRef(false);
  const {rosters,goals}=draft;
  const players=allPlayers(store.rivalries,store.players);
  const selected=[...rosters.Black,...rosters.White].map(id=>players.find(p=>p.id===id)!);
  const capacity=RIVALRY_CAPACITIES[format];
  const ready=rosters.Black.length===capacity.Black && rosters.White.length===capacity.White && selected.every(Boolean);
  function edit(patch:Partial<Backfill>) {setDraft({...draft,...patch});setError('');}
  function changeGoal(id:string,patch:Partial<DraftGoal>) {
    edit({goals:goals.map(g=>g.id===id?{...g,...patch}:g)});
  }
  function add(player:string) {
    const id=crypto.randomUUID();
    edit({goals:[...goals,{id,at:'',player,rung:'attacker',flags:[]}]});
    requestAnimationFrame(()=>document.getElementById('elapsed-'+id)?.focus());
  }
  function preview() {
    try {
      const {game,rivalry}=prepareBackfill(draft,{games:store.allGames,rivalries:store.rivalries,players});
      const ratings=store.cloud?hybridEloRatings:eloRatings;
      const table=ratings([...store.games,game],rivalry.id?store.rivalries:[...store.rivalries,rivalry],players,'all');
      const changes=table.impacts.get(game.id)?.changes;
      if(!changes?.length)throw Error('This result cannot be rated. Check the players and score.');
      setError('');
      setReview({game,changes});
    } catch(e) {setError(message(e));}
  }
  async function save() {
    if(lock.current)return;
    lock.current=true;
    try {
      const saved=await store.saveBackfill(draft);
      navigate('/game/'+saved.id,{replace:true});
    } finally {lock.current=false;}
  }
  const label=(side:keyof Rosters)=>rosters[side].map(id=>players.find(p=>p.id===id)?.name).join(' & ');
  const totals={Black:0,White:0};
  const rows=goals.map((goal,i)=>{
    const black=rosters.Black.includes(goal.player)!==goal.flags.includes('own_goal');
    totals[black?'Black':'White']++;
    return <li key={goal.id}>
      <span className="bf-progress"><GoalBall size={19} flags={goal.flags}/>{totals.Black}–{totals.White}</span>
      <input id={'elapsed-'+goal.id} aria-label={`Goal ${i+1} elapsed time`} type="text" inputMode="numeric" maxLength={7}
        placeholder="m:ss" value={goal.at} onChange={e=>changeGoal(goal.id,{at:e.target.value})}
        onBlur={e=>{const t=e.target.value.trim();if(/^\d{1,6}$/.test(t))changeGoal(goal.id,{at:clock(Number(t)*1000)});}}/>
      <select aria-label={`Goal ${i+1} player`} value={goal.player} onChange={e=>changeGoal(goal.id,{player:e.target.value})}>
        {selected.map(p=>p&&<option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <select aria-label={`Goal ${i+1} rod`} value={goal.rung} onChange={e=>changeGoal(goal.id,{rung:e.target.value as Rung})}>
        {RUNGS.map(rod=><option key={rod} value={rod}>{rod[0].toUpperCase()+rod.slice(1)}</option>)}
      </select>
      <select aria-label={`Goal ${i+1} type`} value={goalKind(goal.flags)} onChange={e=>changeGoal(goal.id,{flags:kinds[e.target.value as keyof typeof kinds]})}>
        {Object.entries(GOAL_LABELS).map(([kind,label])=><option key={kind} value={kind}>{label}</option>)}
      </select>
      <button className="icon-button" aria-label={`Remove goal ${i+1}`} onClick={()=>edit({goals:goals.filter(g=>g.id!==goal.id)})}><X size={17}/></button>
    </li>;
  });
  return <section className="bf" aria-label="Backfill game">
    <header><h2>Backfill game</h2><span><BellOff size={15}/> Slack off</span></header>
    <p className="muted">Add a finished league game. Stats and Elo update from the date played.</p>
    <div className="bf-card">
      <div className="bf-fields">
        <label>Game date<input type="date" max={pacificDay(Date.now())} value={draft.date} onChange={e=>edit({date:e.target.value})}/></label>
        <label>Start time · Pacific<input type="time" value={draft.time} onChange={e=>edit({time:e.target.value})}/></label>
      </div>
      {ready ? <div className="bf-score">
        {(['Black','White'] as const).map(side=><div key={side}><small>{side}</small>
          <strong>{label(side)}</strong>
          <b>{totals[side]}</b></div>)}
        {!goals.length&&<button className="text-button" onClick={()=>edit({rosters:blankTeams()})}><Pencil size={14}/> Change players</button>}
      </div> : <>
        <SegmentedSwitch options={['1v1','1v2','2v1','2v2'] as const} label="Game format" value={format}
          change={f=>{setFormat(f);edit({rosters:blankTeams()});}}/>
        <RivalryBench players={players} format={format} rosters={rosters} busy={store.busy} onChange={rosters=>edit({rosters})}/>
      </>}
    </div>
    {ready&&<div className="bf-card">
      <h3>Goals</h3>
      <p className="muted">Pick who hit the ball. Enter elapsed seconds or m:ss. Own goals count for the other side.</p>
      {rows.length>0&&<ol className="bf-list">{rows}</ol>}
      <div className="bf-add">{selected.map(p=><button className="button secondary" key={p.id} onClick={()=>add(p.id)}>
        <PlayerJersey name={p.name} decorative/>{p.name}<Plus size={16}/></button>)}</div>
    </div>}
    {error&&<p role="alert" className="form-error">{error}</p>}
    {ready&&<button className="button primary full" disabled={store.busy||!goals.length} onClick={preview}>Review game</button>}
    {review&&<ConfirmDialog title="Review game" confirm="Save game" onClose={()=>setReview(null)} onConfirm={save}
      description={`${gameDate(review.game.started_at)} · ${gameTime(review.game.started_at)} · ${clock(duration(review.game))}`}
      content={()=><div className="bf-review">
        <h3>{label('Black')} {totals.Black}–{totals.White} {label('White')}</h3>
        {!isWinningScore(score(review.game.goals))&&<p>Early finish. This score counts as a win.</p>}
        <strong>All-games Elo at the time</strong>
        {review.changes.map(c=><div key={c.player.id}>{c.player.name}<span>{eloNumber(c.before)} → {eloNumber(c.after)} <b>({eloDelta(c.delta)})</b></span></div>)}
        <p className="muted">Later ratings will recalculate. No Slack message or tournament entry.</p>
      </div>}/>
    }
  </section>;
}
