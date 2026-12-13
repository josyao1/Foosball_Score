import { SearchField } from './SearchField';
import { memo, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Search, Timer, Trophy, X } from 'lucide-react';
import type { Game, Rivalry, Side } from '../lib/types';
import { eloDelta, eloNumber, type EloChange, type EloGame } from '../lib/elo';
import { clock, playingTime, gameScore, winner } from '../lib/stats';
import { gameDate, gameTime } from '../lib/time';
import { sidePlayers } from '../lib/participants';
import { PlayerJersey } from './PlayerJersey';
import { rankedClassics } from '../lib/hallOfFame';
import './recent-games.css';

export function gameHistory(games: Game[], rivalries: Rivalry[], knownRanks?: ReadonlyMap<string,number>) {
  const parents = new Map(rivalries.filter(r => !r.deleted_at).map(r => [r.id, r]));
  const ranks = knownRanks ?? new Map(rankedClassics(games, rivalries).slice(0,20).map((entry,index) => [entry.game.id,index+1]));
  return games.filter(g => g.ended_at && !g.deleted_at && parents.has(g.rivalry_id))
    .sort((a,b) => Date.parse(b.ended_at!) - Date.parse(a.ended_at!) || b.id.localeCompare(a.id))
    .map(game => ({game, rivalry: parents.get(game.rivalry_id)!, rank:ranks.get(game.id)}));
}
export function recentGames(games: Game[], rivalries: Rivalry[]) {
  return gameHistory(games, rivalries).slice(0,5);
}
export function filterGameHistory<T extends ReturnType<typeof gameHistory>[number]>(entries:T[], query:string) {
  const name = query.trim().toLowerCase();
  if (!name) return entries;
  const pair = name.split(/\s+vs\.?\s+|\s*[&,]\s*|\s+and\s+|\s+/).filter(Boolean);
  const opposing = /\s+vs\.?\s+/.test(name);
  const together = /&|\s+and\s+/.test(name);
  return entries.filter(({rivalry}) => {
    const players = (['a','b'] as const).flatMap(side =>
      sidePlayers(rivalry,side).map(p=>({name:p.name.toLowerCase(),side})));
    if (players.some(p=>p.name.includes(name))) return true;
    return pair.length===2 && players.some(a=>a.name.includes(pair[0]) && players.some(b=>
      b!==a && b.name.includes(pair[1]) && (!opposing || a.side!==b.side) && (!together || a.side===b.side)));
  });
}
export function GamePlayerSearch({query,onChange}:{query:string;onChange:(query:string)=>void}) {
  const [opened,setOpened] = useState(false);
  const input = useRef<HTMLInputElement>(null), toggle = useRef<HTMLButtonElement>(null);
  const id = useId(), expanded = opened || Boolean(query);
  useEffect(()=>{ if(opened) input.current?.focus(); },[opened]);
  const close = () => { setOpened(false); onChange(''); toggle.current?.focus(); };
  return <>
  <button ref={toggle} type="button" className="game-search-toggle" aria-label={expanded?'Close player search':'Search players'} aria-expanded={expanded} aria-controls={id}
    onClick={()=>expanded?close():setOpened(true)}>{expanded?<X size={20} aria-hidden="true"/>:<Search size={20} aria-hidden="true"/>}</button>
  <SearchField id={id} className={`game-player-search${expanded?' is-open':''}`} inputRef={input}
    label="Search games by player name" placeholder="Player or A vs B…" clearLabel="Clear player search"
    value={query} onChange={onChange} onEscape={opened ? close : undefined}/></>;
}
export function RecentGames({games,rivalries}: {games:Game[];rivalries:Rivalry[]}) {
  const entries = recentGames(games, rivalries);
  if (!entries.length) return null;
  return <section className="recent-results" aria-label="Recent games">
    <header><h2>Recent games</h2><Link className="recent-see-all" to="/games">See all <ChevronRight size={15} aria-hidden="true"/></Link></header>
    <GameHistoryList entries={entries}/>
  </section>;
}

function sharedSwing(changes: EloChange[], won: Side | null) {
  // Uneven teams split the swing differently, and legacy ratings varied by player.
  const gain = changes.find(change => change.side === won)?.delta;
  if (gain === undefined || gain < 0 || !changes.some(change => change.side !== won)) return null;
  const equal = changes.every(({side,delta}) => eloDelta(delta) === eloDelta(side === won ? gain : -gain));
  return equal ? eloNumber(gain) : null;
}

function ResultTeam({rivalry,side,won,changes}: {rivalry:Rivalry;side:Side;won:boolean;changes?:EloChange[]}) {
  const players = sidePlayers(rivalry,side);
  const moves = players.flatMap(player => {
    const change = changes?.find(c => c.side === side && c.player.id === player.id);
    return change ? [change] : [];
  });
  const deltas = [...new Set(moves.map(change => eloDelta(change.delta)))];
  return <span className={`recent-result-team${won?' is-winner':''}`}>
    <span className="recent-result-jerseys" aria-hidden="true">{players.map(player=><PlayerJersey key={player.id} name={player.name} decorative/>)}</span>
    <span>{side === 'a' ? rivalry.player_a : rivalry.player_b}
      {moves.length > 0 && <small className="recent-team-elo" aria-label={moves.map(c => `${c.player.name} Elo ${eloDelta(c.delta)}`).join(', ')}>
        Elo {deltas.join(' / ')}
      </small>}
    </span>
  </span>;
}

export const GameHistoryList=memo(function GameHistoryList({entries,annotations,impacts,grouped=false}: {grouped?:boolean;entries:ReturnType<typeof gameHistory>;annotations?:ReadonlyMap<string,ReactNode>;impacts?:ReadonlyMap<string,EloGame>}) {
  return <ol>{entries.map(entry =>
    <HistoryRow grouped={grouped} key={entry.game.id} entry={entry} changes={impacts?.get(entry.game.id)?.changes} note={annotations?.get(entry.game.id)}/>
  )}</ol>;
});

const HistoryRow = memo(function HistoryRow({entry,changes,note,grouped}: {
  grouped:boolean;
  entry:ReturnType<typeof gameHistory>[number]; changes?:EloChange[]; note?:ReactNode
}) {
  const {game,rivalry,rank} = entry;
  const result = gameScore(game), won = winner(game);
  const elapsed = clock(playingTime([game]));
  const swing = changes && sharedSwing(changes, won);
  const individual = swing ? undefined : changes;
  return <li><Link to={`/game/${game.id}`}>
    <time dateTime={grouped?game.ended_at!:game.started_at}>{!grouped&&<span>{gameDate(game.started_at)}</span>}<small>{gameTime(grouped?game.ended_at!:game.started_at)}</small>{game.tournament&&<span className="recent-tournament-badge"><Trophy size={11} aria-hidden="true"/>Tournament</span>}</time>
    <div className="recent-result-match">
      <ResultTeam rivalry={rivalry} side="a" won={won==='a'} changes={individual}/>
      <strong aria-label={`${result.a} to ${result.b}`}><b className={won==='a'?'is-winner':''}>{result.a}</b><i>–</i><b className={won==='b'?'is-winner':''}>{result.b}</b></strong>
      <ResultTeam rivalry={rivalry} side="b" won={won==='b'} changes={individual}/>
    </div>
    <span className="recent-result-meta">
      {rank && <span className={`recent-rank-stamp${rank > 10 ? ' recent-rank-stamp-subtle' : ''}`} data-rank={rank} role="img" aria-label={`Hall of Fame #${rank}`} title={`Current all-time Hall of Fame rank: #${rank}`}><span>Hall of Fame</span><b>#{rank}</b></span>}
      <span className="recent-result-details">
        {swing && <span className="recent-result-elo">Elo <b>±{swing}</b></span>}
        <span className="recent-result-duration" aria-label={`Game time ${elapsed}`}><Timer size={13}/>{elapsed}</span>
      </span>
    </span>
    <ChevronRight className="recent-result-arrow" size={16} aria-hidden="true"/>
    {note && <span className="recent-result-note">{note}</span>}
  </Link></li>;
});
