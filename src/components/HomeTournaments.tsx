import { members } from '../lib/doubles';
import { ChevronRight, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import { useStore } from "../lib/store";
import { bracket, roundLabel } from "../lib/tournaments";
import { gameScore } from "../lib/stats";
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
    const entry=t.entries.find(e=>members(e).some(p=>p.id===player.id));
    if (t.cancelled || t.deleted_at || isTournamentScheduled(t, now) || !entry) return [];
    const { matches, champion } = bracket(t, allGames ?? games);
    if (champion) return [];
    const mine = matches.filter((m) => m.a === entry.id || m.b === entry.id);
    if (mine.filter((m) => m.loser === entry.id).length >= (t.double ? 2 : 1))
      return [];
    const next = mine.find((m) => !m.winner && !m.bye);
    const opponent = t.entries.find(
      (e) => e.id === (next?.a === entry.id ? next.b : next?.a),
    );
    const live = next?.games.find((g) => !g.ended_at);
    let status = opponent
      ? "vs " +
        opponent.name +
        " · Game " +
        (live?.tournament?.number ?? (next?.games.length ?? 0) + 1) +
        " of BO" +
        next!.best
      : "Waiting for opponent";
    if (live) {
      const score = gameScore(live),
        me = live.tournament!.a === entry.id ? "a" : "b";
      status += " · Live " + score[me] + "–" + score[me === "a" ? "b" : "a"];
    }
    return [
      <article className="home-cup" key={t.id}>
        <Link className="home-cup-bracket" to={"/tournaments/" + t.id}>
          <Trophy size={20} aria-hidden="true" />
          <span>
            <strong>{t.name}{t.doubles && " · Doubles"}</strong>
            <small>
              {roundLabel(next?.round ?? "Tournament")} · {status}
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
