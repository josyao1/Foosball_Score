import { freshGame, liveMatch } from '../lib/gameStart';
import { BackLink } from '../components/PageHistory';
import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  Play,
  Trash2,
} from "lucide-react";
import { useStore } from "../lib/store";
import { MatchupSummary } from "../components/MatchupSummary";
import { ConfirmDialog } from "../components/Dialog";
import { RivalryBreakdown } from "../components/RivalryBreakdown";
import { RecordBook } from "../components/Records";
import { GameHistory } from "../components/GameHistory";
export function RivalryPage() {
  const { id } = useParams(),
    store = useStore(),
    rosters = useLocation().state?.rosters,
    navigate = useNavigate(),
[deleteSnapshot,setDeleteSnapshot]=useState<Record<string,number>|null>(null);
  const r = store.rivalries.find((r) => r.id === id);
  if (!r)
    return (
      <div className="empty-state">
        <h1>Rivalry not found</h1>
        <Link to="/rivalries" className="button primary">
          All rivalries
        </Link>
      </div>
    );
  const games = store.games
      .filter((g) => g.rivalry_id === id)
      .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at) || b.id.localeCompare(a.id)),
    live = liveMatch(store.allGames ?? games, r.id);
  async function start() {
    if (live) {
      navigate(`/game/${live.id}`);
      return;
    }
    try {
      const next = freshGame(r!, rosters);
      const g = await store.saveGame(next);
      navigate(`/game/${g.id}`, {state: {kickoff: g.id === next.id}});
    } catch {
      /* Store displays the error. */
    }
  }
  return (
    <>
      <BackLink to="/rivalries">Rivalries</BackLink>
      <div className="section-heading page-heading">
        <div>
          <h1>
            {r.player_a} <span className="muted-heading">vs</span> {r.player_b}
          </h1>
        </div>
        <button
          className="button primary"
          disabled={store.busy}
          onClick={() => void start()}
        >
          <Play size={17} />
          {live ? "Resume game" : "Start a game"}
        </button>
      </div>
      <MatchupSummary rivalry={r} games={games}/>
      <div className="rivalry-sections">
        <RivalryBreakdown games={games} rivalry={r}/>
        <GameHistory key={r.id} games={games} rivalry={r} onStart={() => void start()} busy={store.busy}/>
      </div>
      <RecordBook games={games} rivalry={r}/>
      <div className="danger-actions"><button className="text-button muted" disabled={store.busy} onClick={()=>setDeleteSnapshot(Object.fromEntries(games.map(g=>[g.id,g.revision])))}><Trash2 size={15}/>Delete rivalry</button></div>
      {deleteSnapshot&&<ConfirmDialog title="Delete rivalry?" description={`Delete ${r.player_a} vs ${r.player_b} and its ${Object.keys(deleteSnapshot).length} active games? They’ll move to the backlog, where you can restore them.`} confirm="Delete rivalry" danger onClose={()=>setDeleteSnapshot(null)} onConfirm={async()=>{await store.deleteRivalry(r.id,deleteSnapshot);navigate('/rivalries', {replace:true})}}/>}
    </>
  );
}
