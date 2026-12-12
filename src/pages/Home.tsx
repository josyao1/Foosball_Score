import { orderRivalries } from '../lib/participants';
import { NewGameDialog } from '../components/NewGameDialog';
import { LeagueTotals } from '../components/LeagueTotals';
import { GameAchievementMarker } from "../components/GameAchievements";
import { useProfile } from "../lib/profile";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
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
      {creating && <NewGameDialog rivalryOnly onClose={() => setCreating(false)} />}
    </>
  );
}
