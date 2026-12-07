import { rivalryPickerPlayers, orderRivalries, rosterKey, sidePlayers } from '../lib/participants';
import { RivalryBench, RIVALRY_CAPACITIES, type RivalryFormat, type RivalryRosters } from '../components/RivalryBench';
import { LeagueTotals } from '../components/LeagueTotals';
import { GameAchievementMarker } from "../components/GameAchievements";
import { useProfile } from "../lib/profile";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Plus,
  ArrowLeft,
  ArrowRight,
  Shirt,
  Swords,
  ChevronRight,
} from "lucide-react";
import { gameTime } from "../lib/time";
import { useStore } from "../lib/store";
import { dateLabel, score, winner, playingTime, clock } from "../lib/stats";
import { playerName } from "../lib/types";
import type { Game, Rivalry } from "../lib/types";
import { RivalryCollection } from "../components/RivalryCollection";
import { useDesign } from "../components/SiteDesign";
import { Dialog } from "../components/Dialog";
export function NewRivalry({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const navigate = useNavigate();
  const players = rivalryPickerPlayers(store.rivalries, store.games, store.players);
  const [format,setFormat]=useState<RivalryFormat|null>(null);
  const [rosters, setRosters] = useState<RivalryRosters>({Black:[],White:[]});
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');

  const [archivedExisting,setArchivedExisting]=useState<Rivalry|null>(null);
  const matchup = rosterKey(
    players.filter(player => rosters.Black.includes(player.id)),
    players.filter(player => rosters.White.includes(player.id)),
  );
  const existing = store.rivalries.find(rivalry =>
    rosterKey(sidePlayers(rivalry, 'a'), sidePlayers(rivalry, 'b')) === matchup
  );

  const complete=Boolean(format && rosters.Black.length===RIVALRY_CAPACITIES[format].Black && rosters.White.length===RIVALRY_CAPACITIES[format].White);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if(store.busy || (!adding && !complete))return;
    setError('');
    try {
      if (adding) {
        await store.createPlayer(newName);
        setAdding(false);
        setNewName('');
        return;
      }
      if (existing) {
        navigate(`/rivalry/${existing.id}`);
        onClose();
        return;
      }
      const rivalry = await store.createTeamRivalry(rosters.Black, rosters.White);
      navigate(`/rivalry/${rivalry.id}`);
      onClose();
    } catch (cause) {
      if(!adding) {
        try {
          const backlog=await store.loadBacklog();
          const archived=backlog.rivalries.find(r=>r.deleted_at&&rosterKey(sidePlayers(r,'a'),sidePlayers(r,'b'))===matchup);
          if(archived){setArchivedExisting(archived);return;}
        }catch {/* Retain the original creation error. */}
      }
      setError(cause instanceof Error ? cause.message : 'Could not create rivalry.');
    }
  }

  if(archivedExisting) return <Dialog title="Rivalry is in the backlog" onClose={onClose}>
    <p>{archivedExisting.player_a} vs {archivedExisting.player_b}</p><p className="muted">Restore it to keep its original games and history.</p>
    <div className="dialog-actions"><button className="button secondary" onClick={()=>setArchivedExisting(null)}>Change players</button>
    <span className="muted">Manage it at /backlog</span></div>
  </Dialog>;
  return <Dialog className={`roster-dialog${adding ? ' player-create-dialog' : ''}`} title={adding ? 'Add player' : format ? 'Find or create rivalry' : 'New game'} onClose={onClose} dismissible={!store.busy}>
    <form onSubmit={submit}>
      {!adding && !format && <div className="rivalry-formats" role="group" aria-label="Game format">
        {(['1v1','1v2','2v2'] as const).map(option=><button type="button" key={option} className="rivalry-format" aria-label={option}
          onClick={()=>{setFormat(option);setRosters({Black:[],White:[]});setError('');}}>
          <span className="format-shirts" aria-hidden="true">{Array.from({length:RIVALRY_CAPACITIES[option].Black},(_,i)=><Shirt key={i} className="format-black" size={24}/>)}<i>vs</i>{Array.from({length:RIVALRY_CAPACITIES[option].White},(_,i)=><Shirt key={i} className="format-white" size={24}/>)}</span>
          <strong>{option}</strong><ArrowRight size={18} aria-hidden="true"/>
        </button>)}
      </div>}
      {!adding && format && <div className="bench-step"><button type="button" className="bench-back" disabled={store.busy} aria-label="Back to game formats"
        onClick={()=>{setFormat(null);setError('');}}><ArrowLeft size={15} aria-hidden="true"/>Back</button><span>{format}</span></div>}
      {!adding && format && (players.length > 0 ? <RivalryBench format={format} players={players} rosters={rosters} busy={store.busy}
        onChange={next=>{setRosters(next);setError('');setArchivedExisting(null);}}/>
        : <p className="roster-empty">Add players to choose sides.</p>)}
      {adding && <label className="roster-new-player">Player name
        <input autoFocus required maxLength={40} autoComplete="off" value={newName} disabled={store.busy}
          onChange={event => setNewName(event.target.value)} />
      </label>}
      {error && <p role="alert" className="form-error">{error}</p>}
      {(adding || format) && <div className="roster-footer">
        {adding ? <button type="button" className="text-button" disabled={store.busy}
          onClick={() => {setAdding(false); setError('');}}>Cancel</button> :
          <button type="button" className="text-button" disabled={store.busy}
            onClick={() => {setError(''); setNewName(''); setAdding(true);}}><Plus size={15}/>Add player</button>}
        <button className="button primary" disabled={store.busy || (!adding && !complete)}>
          {store.busy ? 'Saving…' : adding ? 'Save player' : 'Open rivalry'}
        </button>
      </div>}
    </form>
  </Dialog>;
}

export function GameCard({
  game,
  rivalry,
  index,
}: {
  game: Game;
  rivalry: Rivalry;
  index?: number;
}) {
  const s = score(game.goals),
    w = winner(game);
  return (
    <Link className="game-card" to={`/game/${game.id}`}>
      <div className="game-card-date">
        {game.tournament&&<small>Tournament</small>}
        <span>
          {index !== undefined
            ? `Game ${String(index).padStart(2, "0")}`
            : dateLabel(game.started_at)}
        </span>
        <small>{index !== undefined ? `${dateLabel(game.started_at)} · ${gameTime(game.started_at)}` : gameTime(game.started_at)}{game.ended_at && <span className="game-card-duration">Game time {clock(playingTime([game]))}</span>}</small>
      </div>
      <div className="mini-match">
        <span className={`mini-name ${w === "a" ? "text-a" : ""}`}>
          {rivalry.player_a}
        </span>
        <strong>
          <span className="text-a">{s.a}</span>
          <i>–</i>
          <span className="text-b">{s.b}</span>
        </strong>
        <span className={`mini-name ${w === "b" ? "text-b" : ""}`}>
          {rivalry.player_b}
        </span>
      </div>
      <span className={`game-result ${!game.ended_at ? "live" : ""}`}>
        {!game.ended_at
          ? "Live"
          : w
            ? `${playerName(rivalry, w)} wins`
            : "Draw"}
      </span>
      <GameAchievementMarker game={game} rivalry={rivalry} fallback={<ChevronRight size={18}/>}/>
    </Link>
  );
}
export function Home() {
  const design=useDesign();
  const profile=useProfile();
  const { rivalries, games } = useStore(),
    [creating, setCreating] = useState(false);
  return (
    <>
      <div className="home-heading">
        <h1>Rivalries</h1>
        <div className="table-art" aria-hidden="true">
          <div className="table-outline">
            <div className="table-circle" />
            <div className="table-center" />
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={`table-rod rod-${i}`}>
                {Array.from(
                  { length: i === 1 ? 5 : i === 2 ? 2 : 3 },
                  (_, j) => (
                    <i key={j} />
                  ),
                )}
              </div>
            ))}
          </div>
        </div>
        <button className="button primary" onClick={() => setCreating(true)}>
          <Swords size={18} />
          Find or create
        </button>
      </div>
      <LeagueTotals games={games} rivalries={rivalries}/>
      <section>
        {rivalries.length ? (
          <RivalryCollection rivalries={orderRivalries(rivalries,games,profile)} games={games} profile={profile} layout={design.homeLayout}/>
        ) : (
          <div className="empty-state">
            <Swords size={40} />
            <h3>No rivalries yet</h3>
            <p>Add two players to start keeping score.</p>
            <button
              className="button primary"
              onClick={() => setCreating(true)}
            >
              Create your first rivalry
            </button>
          </div>
        )}
      </section>
      {creating && <NewRivalry onClose={() => setCreating(false)} />}
    </>
  );
}
