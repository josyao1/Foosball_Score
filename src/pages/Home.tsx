import { orderRivalries } from '../lib/participants';
import { NewGameDialog } from '../components/NewGameDialog';
import { LeagueTotals } from '../components/LeagueTotals';
import { GameAchievementMarker } from "../components/GameAchievements";
import { useProfile } from "../lib/profile";
import { useRivalrySeason } from '../components/SeasonSwitch';
import { inSeason, seasonRivalries } from '../lib/seasons';
import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Swords,
  ChevronDown,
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
  const { season, seasonMenu, seasonQuery } = useRivalrySeason();
  const store = useStore();
  const { rivalries, games } = useMemo(() => seasonRivalries(store.rivalries, store.games, season), [store.rivalries, store.games, season]);
  const training = season === 'all' ? store.training : store.training?.filter(s => inSeason(s.ended_at, season));
  const [creating, setCreating] = useState(false);
  return (
    <>
      <div className="home-heading">
        <div className="rivalries-title">
          <h1>Rivalries</h1>
          {seasonMenu && <div className="rivalries-season">
            {seasonMenu}
            <ChevronDown size={17} strokeWidth={2.5} aria-hidden="true" />
          </div>}
        </div>
        {!seasonMenu && <div className="table-art" aria-hidden="true">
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
        </div>}
        <button className="button primary" onClick={() => setCreating(true)}>
          <Swords size={18} />
          Find or create
        </button>
      </div>
      <LeagueTotals label={season === 'all' ? undefined : 'Season ' + season + ' league totals'} training={training} games={games} rivalries={rivalries}/>
      <section>
        {rivalries.length ? (
          <RivalryCollection seasonQuery={seasonQuery} rivalries={orderRivalries(rivalries,games,profile)} games={games} profile={profile} layout={design.homeLayout}/>
        ) : (
          <div className="empty-state">
            <Swords size={40} />
            <h3>{season === 'all' ? 'No rivalries yet' : 'No completed matchups in Season ' + season + ' yet'}</h3>
            {season === 'all' ? <p>Choose <strong>Find or create</strong> to set up a matchup.</p>
              : <Link className="text-button" to="/rivalries/all">Browse all seasons</Link>}
          </div>
        )}
      </section>
      {creating && <NewGameDialog rivalryOnly onClose={() => setCreating(false)} />}
    </>
  );
}
