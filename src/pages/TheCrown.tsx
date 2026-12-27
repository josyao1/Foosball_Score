import { useState, useMemo } from 'react';
import { ArrowUpRight, ChevronDown, Crown, Trophy } from 'lucide-react';
import { CrownArt, crownLabels as labels } from '../components/CrownArt';
import { PlayerJersey } from '../components/PlayerJersey';
import { Link, useSearchParams } from 'react-router-dom';
import { crownHistories, crownIds, crownStats, type CrownId, type Reign, type Result } from '../lib/crowns';
import { useAvailabilityDate } from '../lib/playerAvailability';
import { useStore } from '../lib/store';
import { useTabPosition } from '../lib/useTabPosition';
import { gameDate } from '../lib/time';
import './the-crown.css';


const titleCase=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const plural=(n:number,word:string)=>n+' '+word+(n===1?'':'s');

function GameLink({game}: {game: Result}) {
  return <Link className="result-line" to={'/game/'+game.id}>
    <span>{gameDate(game.ended)}</span><span>{game.winner.name} vs {game.loser.name}</span>
    <b>{game.won}–{game.lost}</b><ArrowUpRight size={15}/>
  </Link>;
}

function ReignRow({reign, number, current, best}: {
  reign: Reign; number: number; current: boolean; best: number;
}) {
  const [open, setOpen] = useState(false);
  const {start, defenses, firstHold} = reign;
  const record = defenses.length === best && best > 0;
  return <li>
    <span className="peg">{number}</span>
    <details onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="when">{gameDate(start.ended)}{firstHold && <small className="first-hold">First hold</small>}</span>
        <span className="transfer">
          {number === 1 ? <span>First win</span> : <span><PlayerJersey name={start.loser.name} decorative/>{start.loser.name}</span>}
          → <b><PlayerJersey name={start.winner.name} decorative/>{start.winner.name}</b>
        </span>
        <b className="crown-score">{number === 1 ? start.won+'–'+start.lost : start.lost+'–'+start.won}</b>
        <span className={'count '+(record?'best':'')}>{record && <Trophy size={14}/>}{plural(defenses.length,'defense')}</span>
        <ChevronDown size={17}/>
      </summary>
      {open && <div className="defenses">
        <small>{number === 1 ? 'First title game' : 'Title change'}</small>
        <GameLink game={start}/>
        {defenses.length > 0 ? <>
          <small>Successful defenses</small>
          {defenses.map(d => <GameLink key={d.id} game={d}/>)}
        </> : <p>{current ? 'Waiting for the first challenge.' : 'The crown changed hands at the very next challenge.'}</p>}
      </div>}
    </details>
  </li>;
}

function CrownHistory({crown, chain, newest, flip}: {
  crown: CrownId; chain: Reign[]; newest: boolean; flip: () => void;
}) {
  const records = useMemo(() => crownStats(chain), [chain]);
  const latest = chain.at(-1);
  if (!latest) return <p>No qualifying games yet.</p>;
  const holder = latest.start.winner;
  const best = records[0].best;
  const leaders = records.filter(r => r.best === best).map(r => titleCase(r.player.name));
  return <div className="appear">
    <div className="case">
      <div className="velvet">
        <CrownArt crown={crown} holder={holder.name}/>
        <div className="champ">
          <PlayerJersey name={holder.name} decorative/>
          <div><small>Current holder</small><h2>{holder.name}</h2></div>
          <span>Since {gameDate(latest.start.ended)}<br/>{plural(latest.defenses.length,'defense')}</span>
        </div>
      </div>
      <div className="record">
        <h3><Trophy size={19}/> Most defenses in one reign</h3>
        <strong>{best} {best > 0 && <i>by {leaders.join(' & ')}</i>}</strong>
        <div className="holders">
          <div><span>Holder</span><span>Reigns</span><span>Defenses</span><span>Best run</span></div>
          {records.map(({player, reigns, defenses, best}) => <div key={player.id}>
            <b><PlayerJersey name={player.name} decorative/>{player.name}{player.id === holder.id && <Crown size={14}/>}</b>
            <span>{reigns}</span><span>{defenses}</span><b>{best}</b>
          </div>)}
        </div>
      </div>
    </div>
    <div className="chain-title"><h2>Passing the crown</h2>
      <button onClick={flip} aria-label={newest?'Show oldest first':'Show newest first'}>{newest?'Newest first ↓':'Oldest first ↑'}</button>
    </div>
    <p className="rule">{plural(records.length,'holder')} · {plural(chain.length-1,'handoff')} · {plural(records.reduce((n,r)=>n+r.defenses,0),'defense')}</p>
    <ol className="chain" reversed={newest}>
      {(newest ? [...chain].reverse() : chain).map((reign,i) =>
        <ReignRow key={reign.start.id} reign={reign} number={newest ? chain.length-i : i+1} current={reign === latest} best={best}/>
      )}
    </ol>
  </div>;
}

export default function TheCrown() {
  const {games, rivalries} = useStore();
  const today = useAvailabilityDate();
  const histories = useMemo(() => crownHistories(games, rivalries), [games, rivalries, today]);
  const [params, setParams] = useSearchParams();
  const crown = crownIds.find(id => id === params.get('crown')) ?? 'league';
  const [newest, setNewest] = useState(true);
  const {page,holdPosition} = useTabPosition();
  function select(id: CrownId) {
    if (id === crown) return;
    holdPosition();
    const next = new URLSearchParams(params);
    if (id === 'league') next.delete('crown');
    else next.set('crown', id);
    setParams(next, {replace: true, preventScrollReset: true});
  }
  return <section ref={page} className="crown-page">
    <div className="crown-heading">
      <h1>The Crown</h1>
      <div className="options" role="group" aria-label="Crown">
        {crownIds.map(id => <button key={id} onClick={() => select(id)} aria-pressed={crown === id}>{labels[id]}</button>)}
      </div>
    </div>
    <p className="rule">Beat the holder in a 1v1 to take the crown.
      {crown === 'non-andrew' && ' Games with Andrew don’t count.'}
      {(crown === 'd1' || crown === 'd2') && ` Both players must have been in ${labels[crown]} when the match ended.`}</p>
    <CrownHistory key={crown} crown={crown} chain={histories[crown]} newest={newest} flip={() => setNewest(v => !v)}/>
  </section>;
}
