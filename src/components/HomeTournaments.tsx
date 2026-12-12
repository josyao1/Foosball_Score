import { entryForPlayer, nextSeries } from '../lib/tournamentView';
import { ChevronRight, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import { useStore } from "../lib/store";
import { bracket } from "../lib/tournaments";
import { matchesProfile } from "../lib/participants";
import { useProfile } from "../lib/profile";
import { isTournamentScheduled } from '../lib/tournamentSchedule';
import { useTournamentClock } from '../lib/useTournamentClock';

export function HomeTournaments() {
  const { tournaments = [], games, allGames, players = [] } = useStore();
  const profile = useProfile();
  const now = useTournamentClock(tournaments);
  const player = players.find((p) => matchesProfile(p, profile));
  if (!player) return null;
  const cards = tournaments.flatMap((t) => {
    if (t.cancelled || t.deleted_at || isTournamentScheduled(t, now) || !entryForPlayer(t, player.id)) return [];
    const { matches, champion } = bracket(t, allGames ?? games);
    const series = !champion && nextSeries(t, matches, player.id);
    if (!series) return [];
    const live = series.game;
    return [
      <article className="home-cup" key={t.id}>
        <Link className="home-cup-bracket" to={"/tournaments/" + t.id}>
          <Trophy size={20} aria-hidden="true" />
          <span>
            <strong>{t.name}{t.doubles && " · Doubles"}</strong>
            <small>
              {series.round} · {series.summary}
            </small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
        {live && (
          <Link className="home-cup-resume" to={"/game/" + live.id}>
            Resume game
          </Link>
        )}
      </article>,
    ];
  });
  return cards.length ? (
    <section className="home-cups" aria-label="Your active tournaments">
      {cards}
    </section>
  ) : null;
}
