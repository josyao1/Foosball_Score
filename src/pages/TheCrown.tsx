import { useState, useMemo, type CSSProperties } from 'react';
import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Crown, Trophy } from 'lucide-react';
import { CrownArt, crownLabels as labels } from '../components/CrownArt';
import { PlayerJersey } from '../components/PlayerJersey';
import { Link, useSearchParams } from 'react-router-dom';
import { crownHistories, crownIds, crownSeason, crownStats, type CrownId, type Reign, type Result } from '../lib/crowns';
import { useSeasonMenu } from '../components/SeasonSwitch';
import { SEASON_ONE_START, type SeasonFilter } from '../lib/seasons';
import { useStore } from '../lib/store';
import { useTabPosition } from '../lib/useTabPosition';
import { usePlayerAppearance } from '../lib/PlayerAppearanceContext';
import { dateFormatter, gameDate, shortTime } from '../lib/time';
import './the-crown.css';


const titleCase=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const plural=(n:number,word:string)=>n+' '+word+(n===1?'':'s');

const defenseDate = dateFormatter({month:'short', day:'numeric'});
const pageSize = 5;

function TicketDetails({reign, carried}: {reign: Reign; carried: boolean}) {
  const {start, defenses} = reign;
  const [requestedPage, setPage] = useState(0);
  const lastPage = Math.max(0, Math.ceil(defenses.length / pageSize) - 1);
  const page = Math.min(requestedPage, lastPage);
  const first = page * pageSize;
  const end = Math.min(first + pageSize, defenses.length);
  return <div className="ticket-stub">
    <Link className="title-game" to={'/game/'+start.id}>
      <Crown size={16} aria-hidden="true"/> {carried ? 'Season 0 title game' : 'View title game'}
      <span>{carried ? gameDate(start.ended) : shortTime(start.ended)}</span><ArrowUpRight size={16} aria-hidden="true"/>
    </Link>
    {defenses.length > 0 && <div className="defense-list">
      {defenses.slice(first, end).map((game, i) =>
        <DefenseLink key={game.id} game={game} number={first+i+1}/>
      )}
      {defenses.length > pageSize && <div className="defense-pages">
        <button aria-label="Previous defenses" disabled={page === 0} onClick={() => setPage(page - 1)}>
          <ChevronLeft size={17}/>
        </button>
        <span aria-live="polite">Defenses {first+1}–{end} of {defenses.length}</span>
        <button aria-label="Next defenses" disabled={page === lastPage} onClick={() => setPage(page + 1)}>
          <ChevronRight size={17}/>
        </button>
      </div>}
    </div>}
  </div>;
}

function DefenseLink({game, number}: {game: Result; number: number}) {
  return <Link className="result-line" to={'/game/'+game.id}
    aria-label={`Defense ${number}, ${game.winner.name} beat ${game.loser.name} ${game.won}–${game.lost}, ${gameDate(game.ended)}`}>
    <span className="defense-number">#{number}</span>
    <span className="challenger"><small>vs</small><PlayerJersey name={game.loser.name} decorative/>{game.loser.name}</span>
    <span title={gameDate(game.ended)}>{defenseDate(game.ended)}</span>
    <b>{game.won}–{game.lost}</b><ArrowUpRight size={15} aria-hidden="true"/>
  </Link>;
}

function ReignRow({reign, number, best, carried, takeover}: {reign: Reign; number: number; best: number; carried: boolean; takeover: boolean}) {
  const [open, setOpen] = useState(false);
  const {start, defenses, firstHold} = reign;
  const kit = usePlayerAppearance(start.winner.name);
  const record = defenses.length === best && best > 0;
  return <li>
    <span className="peg">{number}</span>
    <details style={{'--holder':kit.color} as CSSProperties} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="ticket-stamp">
          <span className="when">{carried ? 'Season 1 opener' : gameDate(start.ended)}{firstHold && <small className="first-hold">First hold</small>}</span>
          <span className="count">{record && <Trophy size={14} aria-label="Best run"/>}{plural(defenses.length,'defense')}</span>
        </span>
        {carried ? <span className="opening-holder">
          <Crown size={16} fill="#eabb54" aria-hidden="true"/>
          <PlayerJersey name={start.winner.name} decorative/>
          <b>{start.winner.name}</b> <small>{reign.returned ? 'Most recent eligible holder' : 'Held over from Season 0'}</small>
        </span> : <span className="ticket-duel">
          <b><span className="holder-kit"><Crown aria-label="New holder" size={15} fill="#eabb54"/><PlayerJersey name={start.winner.name} decorative/></span>{start.winner.name}</b>
          <strong>{start.won}–{start.lost}</strong>
          <span>
            {takeover ? <span className="former-holder-kit" title={start.loser.name+' lost the crown'}>
              <PlayerJersey name={start.loser.name} decorative/>
              <Crown size={14} aria-label="Lost the crown" strokeWidth={1.8}/>
            </span> : <PlayerJersey name={start.loser.name} decorative/>}
            {start.loser.name}
          </span>
        </span>}
        <ChevronDown size={17} aria-hidden="true"/>
      </summary>
      {open && <TicketDetails reign={reign} carried={carried}/>}
    </details>
  </li>;
}

function CrownHistory({crown, chain, newest, flip, season}: {
  crown: CrownId; chain: Reign[]; newest: boolean; flip: () => void; season: SeasonFilter;
}) {
  const records = useMemo(() => crownStats(chain), [chain]);
  const latest = chain.at(-1);
  if (!latest) return <p>No qualifying games yet.</p>;
  const holder = latest.start.winner;
  const opening = season === '1' && chain[0].start.ended < SEASON_ONE_START ? chain[0] : null;
  const waiting = latest === opening && !latest.defenses.length;
  const best = Math.max(...records.map(r => r.best));
  const total = records[0].defenses;
  const leaders = records.filter(r => r.defenses === total).map(r => titleCase(r.player.name));
  return <div className="appear">
    <div className="case">
      {latest.vacated ? <p>Vacant until the next qualifying game.</p> : <div className="velvet">
        <CrownArt crown={crown} holder={holder.name}/>
        <div className="champ">
          <PlayerJersey name={holder.name} decorative/>
          <div><small>{season === '0' ? 'Final holder' : 'Current holder'}</small><h2>{holder.name}</h2></div>
          <span>{latest.returned ? 'Reinstated for Season 1' : latest === opening ? 'From Season 0' : 'Since '+gameDate(latest.start.ended)}<br/>{plural(latest.defenses.length,'defense')}</span>
        </div>
      </div>}
      {waiting ? <div className="crown-kickoff">
        <small>Season 1</small>
        <h3>Awaiting the first challenge</h3>
        <Link to={'/game/'+latest.start.id}>Season 0 title game · {gameDate(latest.start.ended)} <ArrowUpRight size={16}/></Link>
      </div> : <div className="record">
        <h3><Trophy size={19}/> {season === 'all' ? 'Most defenses overall' : 'Most defenses in Season '+season}</h3>
        <strong>{total} {total > 0 && <i>by {leaders.join(' & ')}</i>}</strong>
        <div className="holders">
          <div><span>Holder</span><span>Reigns</span><span>Best run</span><b>Defenses</b></div>
          {records.map(({player, reigns, defenses, best}) => <div key={player.id}>
            <b><PlayerJersey name={player.name} decorative/>{player.name}{!latest.vacated && player.id === holder.id && <Crown size={14}/>}</b>
            <span>{reigns}</span><span>{best}</span><b>{defenses}</b>
          </div>)}
        </div>
      </div>}
    </div>
    {!waiting && <><div className="chain-title"><h2>Passing the crown</h2>
      <button onClick={flip} aria-label={newest?'Show oldest first':'Show newest first'}>{newest?'Newest first ↓':'Oldest first ↑'}</button>
    </div>
    <p className="rule">{plural(records.length,'holder')} · {plural(chain.length-1,'handoff')} · {plural(records.reduce((n,r)=>n+r.defenses,0),'defense')}</p>
    <ol className="chain" reversed={newest}>
      {(newest ? [...chain].reverse() : chain).map((reign,i) => {
        const number = newest ? chain.length-i : i+1;
        return <ReignRow key={reign.returned ? 'reset' : reign.start.id} reign={reign} number={number}
          best={best} carried={reign.returned || reign === opening} takeover={number>1 && !chain[number-2].vacated}/>;
      })}
    </ol></>}
  </div>;
}

export default function TheCrown() {
  const {games, rivalries} = useStore();
  const {page,holdPosition} = useTabPosition();
  const {today, season, seasonMenu} = useSeasonMenu(holdPosition);
  const histories = useMemo(() => crownHistories(games, rivalries), [games, rivalries, today]);
  const [params, setParams] = useSearchParams();
  const crown = crownIds.find(id => id === params.get('crown')) ?? 'league';
  const [newest, setNewest] = useState(true);
  const chain = useMemo(() => crownSeason(histories[crown], season), [histories, crown, season]);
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
      {seasonMenu && <div className="rivalries-season">{seasonMenu}<ChevronDown size={16} aria-hidden="true"/></div>}
      <div className="options" role="group" aria-label="Crown">
        {crownIds.map(id => <button key={id} onClick={() => select(id)} aria-pressed={crown === id}>{labels[id]}</button>)}
      </div>
    </div>
    <p className="rule">Beat the holder in a 1v1 to take the crown.
      {crown === 'non-andrew' && ' Games with Andrew don’t count.'}
      {(crown === 'd1' || crown === 'd2') && ` Both players must have been in ${labels[crown]} when the match ended. At reset, the most recent holder still in the division gets the crown.`}</p>
    <CrownHistory key={crown+season} crown={crown} season={season} chain={chain} newest={newest} flip={() => setNewest(v => !v)}/>
  </section>;
}
