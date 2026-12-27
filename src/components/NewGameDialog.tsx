import { TrainingDialog, TrainingOption } from './Training';
import './roster.css';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ChevronRight, Plus, Shirt, Shuffle } from 'lucide-react';
import { gameScore, clock, playingTime } from '../lib/stats';
import { matchesProfile, rivalryPickerPlayers, rosterKey, sidePlayers } from '../lib/participants';
import { freshGame, kitOrder, liveMatch, recentMatchups, repeatSetup, scrambleSetup, type GameFormat, type Rosters, type Setup } from '../lib/gameStart';
import { useProfile } from '../lib/profile';
import { activeAvailability } from '../lib/playerAvailability';
import { useStore } from '../lib/store';
import { playerName, type Rivalry, type Side } from '../lib/types';
import { Dialog } from './Dialog';
import { playerAppearance } from '../lib/playerAppearance';
import { PlayerJersey } from './PlayerJersey';
import { RivalryBench, RIVALRY_CAPACITIES } from './RivalryBench';

function TableFormat({format}:{format:GameFormat}) {
  return <svg className="format-table" viewBox="0 0 180 80" aria-hidden="true">
    <rect width="180" height="80" rx="8" fill="#1c554b"/>
    <path d="M8 7H172V73H8ZM90 7V73M8 21H30V59H8M172 21H150V59H172M73 40a17 17 0 1 0 34 0a17 17 0 1 0-34 0" stroke="#fff5d483" fill="none" strokeWidth="1.6"/>
    <path d="M6 28V52M174 28V52" stroke="#ffd576" strokeWidth="5"/>
    {(['Black','White'] as const).map((side,k)=>{
      const count=RIVALRY_CAPACITIES[format][side];
      return Array.from({length:count},(_,j)=><g key={side+j} transform={`translate(${(k?135:45)+(count===1?0:j?17:-17)},40)`}>
        <path d="M0 -40V40" stroke="#d6c5a6" strokeWidth="4"/>
        <g fill={k?'#fff7e6':'#26211f'} stroke={k?'#3a2a23':'#f4d9a8'} strokeWidth="1.5">
          <circle cy="-17" r="7"/><path d="M-10 -7H10V11H6V24H-6V11H-10Z"/>
        </g>
        <path d="M-8 1H8" stroke="#ca9948" strokeWidth="4"/>
      </g>);
    })}
    <circle cx="90" cy="40" r="6" fill="#ffd576" stroke="#64462c"/>
  </svg>
}

function RecentSide({rivalry, side}: {rivalry:Rivalry; side:Side}) {
  const members = sidePlayers(rivalry,side);
  return <span className="recent-team">
    <span className="recent-kits">{members.map(p => <PlayerJersey key={p.id} name={p.name} appearance={playerAppearance(p)} decorative/>)}</span>
    <strong>{members.map(p=>p.name).join(' & ')}</strong>
  </span>;
}

type Props = {onClose:()=>void; rivalryOnly?:boolean; initial?:Setup; scrambleFrom?:Rivalry; fromTournament?:boolean};
export function NewGameDialog({ onClose, rivalryOnly=false, initial, scrambleFrom, fromTournament }: Props) {
  const store = useStore();
  const latest = useRef(store);
  useLayoutEffect(() => { latest.current = store; });
  const navigate = useNavigate();
  const profile = useProfile();
  const games = store.allGames ?? store.games;
  const players = useMemo(()=>rivalryPickerPlayers(store.rivalries, store.games, store.players),[store.rivalries,store.games,store.players]);
  const recent = useMemo(()=>recentMatchups(games,store.rivalries,profile),[games,store.rivalries,profile]);
  const last = recent.find(entry=>entry.game.ended_at);
  const others = recent.filter(entry=>entry!==last);
  const [format,setFormat]=useState<GameFormat|null>(initial?.format ?? null);
  const [rosters, setRosters]=useState<Rosters>(initial?.rosters ?? {Black:[],White:[]});
  const [shuffle,setShuffle]=useState(scrambleFrom);
  const previousDraw = useRef<Rosters | undefined>(undefined);
  const locked = useRef(false);
  const [pending,setPending]=useState(false);
  const busy = pending || store.busy;

  function chooseSetup({format,rosters}: Setup) {
    setFormat(format);
    setRosters(rosters);
    setError('');
  }
  function chooseFormat(format: GameFormat) {
    const me = players.find(p=>matchesProfile(p,profile));
    const preselect = !rivalryOnly && me && !activeAvailability(me.availability);
    chooseSetup({format,rosters:{Black:preselect ? [me.id] : [],White:[]}});
  }
  const [error, setError] = useState('');
  const [training,setTraining]=useState<string|null>(null);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');

  const [archivedExisting,setArchivedExisting]=useState<Rivalry|null>(null);
  const matchup = rosterKey(
    players.filter(player => rosters.Black.includes(player.id)),
    players.filter(player => rosters.White.includes(player.id)),
  );
  const existing = store.rivalries.find(rivalry =>
    !rivalry.deleted_at && rosterKey(sidePlayers(rivalry, 'a'), sidePlayers(rivalry, 'b')) === matchup
  );

  const complete=Boolean(format && rosters.Black.length===RIVALRY_CAPACITIES[format].Black && rosters.White.length===RIVALRY_CAPACITIES[format].White);

  const live = existing && liveMatch(games,existing.id);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if(locked.current || busy || (!adding && !complete))return;
    locked.current = true;
    setPending(true);
    setError('');
    try {
      if (adding) {
        await store.createPlayer(newName);
        setAdding(false);
        setNewName('');
        return;
      }
      const rivalry = existing ?? await store.createTeamRivalry(rosters.Black, rosters.White);
      if (rivalryOnly) {
        navigate('/rivalry/'+rivalry.id, {state:{rosters}});
      } else {
        const current = liveMatch(latest.current.allGames ?? latest.current.games,rivalry.id);
        if (current) navigate('/game/'+current.id);
        else {
          const draft = freshGame(rivalry,rosters);
          const next = await latest.current.saveGame(draft);
          navigate('/game/'+next.id, {state:{kickoff:next.id===draft.id}});
        }
      }
      onClose();
    } catch (cause) {
      if(!adding && !existing) {
        try {
          const backlog=await store.loadBacklog();
          const archived=backlog.rivalries.find(r=>r.deleted_at&&rosterKey(sidePlayers(r,'a'),sidePlayers(r,'b'))===matchup);
          if(archived){setArchivedExisting(archived);return;}
        }catch {/* Retain the original creation error. */}
      }
      setError(cause instanceof Error ? cause.message : 'Could not save. Please try again.');
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  if(training!==null) return <TrainingDialog id={training} players={players} back={()=>setTraining(null)} onClose={onClose}/>;
  if(archivedExisting) return <Dialog title="Rivalry is in the backlog" onClose={onClose}>
    <p>{archivedExisting.player_a} vs {archivedExisting.player_b}</p><p className="muted">Restore it to keep its original games and history.</p>
    <div className="dialog-actions"><button className="button secondary" onClick={()=>setArchivedExisting(null)}>Change players</button>
    <span className="muted">Manage it at /backlog</span></div>
  </Dialog>;
  return <Dialog className={`roster-dialog${adding ? ' player-create-dialog' : ''}`} title={adding ? 'Add player' : rivalryOnly ? 'Find or create rivalry' : shuffle ? 'Scramble teams' : 'New game'} onClose={onClose} dismissible={!busy}>
    {fromTournament && !adding && !live && <p className="muted dialog-copy">This is a regular game. Start tournament games from the bracket.</p>}
    <form onSubmit={submit}>
      {!adding && !format && !rivalryOnly && last && (()=>{
        const {game,rivalry}=last;
        const [black,white]=kitOrder(game);
        const scores=gameScore(game);
        return <button className="rematch-ticket" type="button" aria-label={`Rematch ${playerName(rivalry,black)} vs ${playerName(rivalry,white)}`} onClick={()=>chooseSetup(repeatSetup(rivalry,game))}>
          <span className="ticket-head"><span>{last.mine?'Your last game':'Last game'}</span><span>{clock(playingTime([game]))}</span></span>
          <span className="ticket-teams"><RecentSide rivalry={rivalry} side={black}/><b>{scores[black]}–{scores[white]}</b><RecentSide rivalry={rivalry} side={white}/></span>
          <span className="ticket-action">Rematch <ArrowRight size={16}/></span>
        </button>;
      })()}
      {!adding && !format && <div className={rivalryOnly?'rivalry-formats':'rivalry-formats tabletop-formats'} role="group" aria-label="Game format">
        {(['1v1','1v2','2v2'] as const).map(option=><button type="button" key={option} className="rivalry-format" aria-label={option}
          onClick={()=>chooseFormat(option)}>
          {rivalryOnly?<span className="format-shirts" aria-hidden="true">{Array.from({length:RIVALRY_CAPACITIES[option].Black},(_,i)=><Shirt key={i} className="format-black" size={24}/>)}<i>vs</i>{Array.from({length:RIVALRY_CAPACITIES[option].White},(_,i)=><Shirt key={i} className="format-white" size={24}/>)}</span>:<TableFormat format={option}/>}
          <strong>{option}</strong>{rivalryOnly&&<ArrowRight size={18} aria-hidden="true"/>}
        </button>)}
      </div>}
      {!adding && !format && !rivalryOnly && <TrainingOption open={setTraining}/>}
      {!adding && !format && !rivalryOnly && others.length>0 && <section className="recent-matchups">
        <h3>Recent matchups</h3>
        {others.map(({rivalry,game})=>{
          const [black,white] = kitOrder(game);
          return <button key={rivalry.id} type="button" className="recent-matchup"
          aria-label={`${playerName(rivalry,black)} vs ${playerName(rivalry,white)}`} onClick={()=>chooseSetup(repeatSetup(rivalry,game))}>
          <RecentSide rivalry={rivalry} side={black}/><i>vs</i><RecentSide rivalry={rivalry} side={white}/>
          <ChevronRight size={16} aria-hidden="true"/>
        </button>;
        })}
      </section>}
      {!adding && format && <div className="bench-step"><button type="button" className="bench-back" disabled={busy} aria-label="Back to game formats"
        onClick={()=>{setFormat(null);setShuffle(undefined);setError('');}}><ArrowLeft size={15} aria-hidden="true"/>Back</button>{shuffle ? <button type="button" className="bench-back" disabled={busy}
          onClick={()=>{
            const next = scrambleSetup(shuffle,rosters,previousDraw.current);
            previousDraw.current = rosters;
            chooseSetup(next);
          }}><Shuffle size={16}/>Shuffle again</button> : <span>{format}</span>}</div>}
      {!adding && format && (players.length > 0 ? <RivalryBench format={format} players={players} rosters={rosters} busy={busy}
        onSwap={live && !rivalryOnly ? undefined : () => {
          chooseSetup({
            format: format==='1v2' ? '2v1' : format==='2v1' ? '1v2' : format,
            rosters: { Black:rosters.White, White:rosters.Black },
          });
          previousDraw.current=undefined;
        }}
        onChange={next=>{setShuffle(undefined);setRosters(next);setError('');setArchivedExisting(null);}}/>
        : <p className="roster-empty">Add players to choose sides.</p>)}
      {adding && <label className="roster-new-player">Player name
        <input autoFocus required maxLength={40} autoComplete="off" value={newName} disabled={busy}
          onChange={event => setNewName(event.target.value)} />
      </label>}
      {error && <div role="alert" className="form-error">
        {adding || !store.cloud ? error : <>
          {rivalryOnly ? 'Couldn’t open this rivalry.' : 'Couldn’t confirm the game started.'} Check your connection and try again.
          <details><summary>Technical details</summary>{error}</details>
        </>}
      </div>}
      {(adding || format) && <div className="roster-footer">
        {adding ? <button type="button" className="text-button" disabled={busy}
          onClick={() => {setAdding(false); setError('');}}>Cancel</button> :
          <button type="button" className="text-button" disabled={busy}
            onClick={() => {setError(''); setNewName(''); setAdding(true);}}><Plus size={15}/>Add player</button>}
        <button className="button primary" disabled={busy || (!adding && !complete)}>
          {busy ? 'Saving…' : adding ? 'Save player' : rivalryOnly ? 'Open rivalry' : live ? 'Resume game' : 'Start game'}
        </button>
      </div>}
    </form>
  </Dialog>;
}
