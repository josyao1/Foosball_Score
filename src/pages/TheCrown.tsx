import { useId, useState, useMemo } from 'react';
import { ArrowUpRight, ChevronDown, Crown, Trophy } from 'lucide-react';
import { PlayerJersey } from '../components/PlayerJersey';
import { Link, useSearchParams } from 'react-router-dom';
import { crownHistories, crownIds, crownStats, type CrownId, type Reign, type Result } from '../lib/crowns';
import { useStore } from '../lib/store';
import { gameDate } from '../lib/time';
import './the-crown.css';

const labels={league:'League',d1:'D1',d2:'D2','non-andrew':'Non-Andrew'};
const titleCase=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const plural=(n:number,word:string)=>n+' '+word+(n===1?'':'s');

function CrownArt({crown}:{crown:CrownId}){
  const key=useId();
  const gold='url(#'+key+'g)',ink='#392416';
  const jewel={league:'#923924',d1:'#443573',d2:'#1d675e','non-andrew':'#174c78'}[crown];
  return <svg className="crown-art" viewBox="0 0 440 200" aria-hidden="true">
    <defs>
      <linearGradient id={key+'g'} x2="90%" y2="45%">
        {['#af6716','#ffdc80','#ffefaf','#d89a35','#fbe18b','#b67117'].map((c,i)=><stop key={i} offset={i/5} stopColor={c}/>)}
      </linearGradient>
    </defs>
    <g stroke={gold} strokeWidth="2">
      {Array.from({length:25},(_,i)=><path key={i} d={'M220 65V'+(i%2?49:38)} transform={'rotate('+(i-12)*9+' 220 172)'} opacity=".48"/>)}
    </g>
    <rect x="10" y="105" width="420" height="8" rx="4" fill={gold}/>
    {[1,-1].map(side=><g key={side} transform={side===1?'':'translate(440) scale(-1 1)'}>
      {[37,79].map(x=><g key={x} transform={'translate('+x+' 109)'}>
        <circle cy="-25" r="8" fill={gold}/>
        <path d="M-11 -15H11V9L6 12V31H-6V12L-11 9Z" fill={gold} stroke={ink} strokeWidth="1.3"/>
        <path d="M-5 -6H5M-5 1H5" stroke={ink} strokeWidth="2"/>
      </g>)}
    </g>)}
    <path d="M123 60L179 98L220 27L261 98L317 60L293 157H147Z" fill={gold} stroke={ink} strokeWidth="4" strokeLinejoin="round"/>
    <path d="M137 80L180 112L220 46L260 112L303 80L291 131Q220 119 149 131Z" fill={jewel} stroke={ink} strokeWidth="2"/>
    {[[123,58],[220,25],[317,58]].map(([x,y])=><circle key={x} cx={x} cy={y} r="9" fill={gold} stroke={ink} strokeWidth="2"/>)}
    <path d="M141 141Q220 124 299 141L295 174Q220 190 145 174Z" fill={gold} stroke={ink} strokeWidth="3"/>
    <circle cx="220" cy="104" r="30" fill={gold} stroke={ink} strokeWidth="3"/>
    <path d="M220 91L233 100L228 115H212L207 100Z" fill={ink}/>
    {[0,72,144,216,288].map(deg=><path key={deg} transform={'rotate('+deg+' 220 104)'} d="M220 93V80 M211 76L220 83L229 76" stroke={ink} strokeWidth="2" fill={ink}/>)}
    <text x="220" y="166" fill={ink} fontFamily="Georgia,serif" fontWeight="bold" fontSize={crown==='non-andrew'?17:24} textAnchor="middle">{labels[crown]}</text>
    <g fill={jewel}>{crown!=='non-andrew' && [162,278].map(x=><circle key={x} cx={x} cy="157" r="5"/>)}</g>
  </svg>
}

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
        <CrownArt crown={crown}/>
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
  const histories = useMemo(() => crownHistories(games, rivalries), [games, rivalries]);
  const [params, setParams] = useSearchParams();
  const crown = crownIds.find(id => id === params.get('crown')) ?? 'league';
  const [newest, setNewest] = useState(true);
  function select(id: CrownId) {
    const next = new URLSearchParams(params);
    if (id === 'league') next.delete('crown');
    else next.set('crown', id);
    setParams(next, {replace: true, preventScrollReset: true});
  }
  return <section className="crown-page">
    <div className="crown-heading">
      <h1>The Crown</h1>
      <div className="options" role="group" aria-label="Crown">
        {crownIds.map(id => <button key={id} onClick={() => select(id)} aria-pressed={crown === id}>{labels[id]}</button>)}
      </div>
    </div>
    <p className="rule">The first singles winner took the unofficial crown. Beat the holder to take it next.{' '}
      {crown === 'league' ? 'Every 1v1 counts.' : crown === 'non-andrew' ? 'Games involving Andrew are excluded.' :
        'Only 1v1s between players who qualify for '+labels[crown]+' today count, including their early games.'}</p>
    <CrownHistory key={crown} crown={crown} chain={histories[crown]} newest={newest} flip={() => setNewest(v => !v)}/>
  </section>;
}
