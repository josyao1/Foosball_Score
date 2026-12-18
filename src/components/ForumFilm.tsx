import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight, Film, Play, X } from 'lucide-react';
import { sidePlayers } from '../lib/participants';
import { gameDate, shortTime } from '../lib/time';
import { clock, gameScore, gameStats, orderedGoals } from '../lib/stats';
import { matchupSearch } from '../lib/matchupSearch';
import { clipUrl, type Details, type Match } from '../lib/forum';
import { PlayerJersey } from './PlayerJersey';

function Scoreline({match}:{match:Match}) {
  const {game,rivalry} = match;
  const result = gameScore(game);
  return <span className="film-score">
    {(['a','b'] as const).map(side=><span key={side}>
      <span className="film-kits">{sidePlayers(rivalry,side).map(p=><PlayerJersey key={p.id} name={p.name} decorative/>)}</span>
      <span>{side==='a'?rivalry.player_a:rivalry.player_b}</span>
      <b>{result[side]}</b>
    </span>)}
  </span>;
}

export function ForumFilm({details,match}:{details:Details;match?:Match}) {
  const video = details.clip && clipUrl(details.clip);
  return <>
    {details.gameId && (match ? <Moment match={match} goalId={details.goalId}/> :
      <small className="film-missing">Game unavailable</small>)}
    {video && <a className="film-video" href={video.href} target="_blank" rel="noopener noreferrer">
      <Film size={16}/> Watch clip <span>{video.hostname}</span><ArrowUpRight size={15}/>
    </a>}
  </>;
}

function Moment({match,goalId}:{match:Match;goalId?:string}) {
  const {game} = match;
  const goals = orderedGoals(game.goals);
  const index = goals.findIndex(g=>g.id===goalId);
  const marked = goals[index];
  const {momentum} = gameStats(game);
  const total = Math.max(1,momentum.at(-1)!.elapsed);
  const max = Math.max(2,...momentum.map(p=>Math.abs(p.lead)));
  const x = (i:number)=>6+momentum[i].elapsed*228/total;
  const y = (i:number)=>28-22*momentum[i].lead/max;
  const path = momentum.map((_,i)=>i?'H'+x(i)+'V'+y(i):'M6 '+y(0)).join(' ');
  const url = '/game/'+encodeURIComponent(game.id)+(marked?'?goal='+encodeURIComponent(marked.id):'?play=1');
  return <Link className="film-strip" to={url}>
    <Scoreline match={match}/>
    <span className="film-trace">
      <svg viewBox="0 0 240 56" aria-hidden="true">
        <path d="M0 28H240" stroke="currentColor" opacity=".4" strokeDasharray="4 4"/>
        <path d={path} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"/>
        {marked && <g>
          <path d={'M'+x(index+1)+' 0v56'} stroke="currentColor" strokeDasharray="3 3"/>
          <circle cx={x(index+1)} cy={y(index+1)} r="5" fill="#efbd51" stroke="currentColor" strokeWidth="2"/>
        </g>}
      </svg>
    </span>
    <span className="film-caption"><span>{gameDate(game.ended_at!)}</span>
      <strong>{marked ? <>Goal {index+1} · {clock(marked.elapsed_ms)} <ArrowUpRight size={15}/></> :
        <><Play size={12}/> Replay game</>}</strong>
    </span>
  </Link>;
}

type Selection = Pick<Details,'gameId'|'goalId'>;
export function GamePicker({matches,value,choose}:{matches:Match[];value:Selection;choose:(s:Selection)=>void}) {
  const [search,setSearch] = useState('');
  const [limit,setLimit] = useState(20);
  const selected = matches.find(m=>m.game.id===value.gameId);
  if (!selected) {
    const test = matchupSearch(search);
    const options = matches.filter(m=>!search.trim() || test(m.rivalry));
    return <div className="film-picker">
      <input type="search" aria-label="Find a game" placeholder="Player or matchup…" value={search}
        onKeyDown={event=>{if(event.key==='Enter') event.preventDefault();}}
        onChange={e=>{setSearch(e.target.value);setLimit(20);}}/>
      <div className="film-results">
        {options.slice(0,limit).map(({game,rivalry})=>{
          const score=gameScore(game);
          return <button type="button" key={game.id} onClick={()=>choose({gameId:game.id})}>
            <span>{rivalry.player_a} <b>{score.a}–{score.b}</b> {rivalry.player_b}</span>
            <small>{gameDate(game.ended_at!)} · {shortTime(game.ended_at!)}</small>
          </button>;
        })}
        {options.length>limit && <button type="button" onClick={()=>setLimit(limit+20)}>Older games</button>}
        {!options.length && <p>No finished games found.</p>}
      </div>
    </div>;
  }
  const goals = orderedGoals(selected.game.goals);
  const {momentum} = gameStats(selected.game);
  const step = goals.findIndex(g=>g.id===value.goalId)+1;
  const change = (i:number)=>choose({gameId:selected.game.id,goalId:goals[i-1]?.id});
  return <div className="film-picker">
    <div className="film-selection">
      <span>{selected.rivalry.player_a} vs {selected.rivalry.player_b} · {gameDate(selected.game.ended_at!)}</span>
      <button type="button" aria-label="Change game" onClick={()=>choose({})}><X size={17}/></button>
    </div>
    {goals.length>0 && <div className="film-scrub">
      <button type="button" aria-label="Previous moment" disabled={!step} onClick={()=>change(step-1)}><ChevronLeft size={17}/></button>
      <label>{step ? 'Goal '+step+' · '+clock(momentum[step].elapsed)+' · '+momentum[step].a+'–'+momentum[step].b : 'Full game'}
        <input aria-label="Choose a goal" type="range" min={0} max={goals.length} value={step}
          onChange={e=>change(Number(e.target.value))}/>
      </label>
      <button type="button" aria-label="Next moment" disabled={step===goals.length} onClick={()=>change(step+1)}><ChevronRight size={17}/></button>
    </div>}
  </div>;
}
