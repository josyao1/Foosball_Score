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
    const name=t.name+(t.doubles?' · Doubles':'');
    const label=[name,series.round,series.summary].join(' · ');
    const shortName=t.name.replace(/^Inaugural\s+/i,'').replace(/\s+(tournament|tourney)$/i,'').trim()||t.name;
    const round=series.round.replace(/Round (\d+)$/, 'R$1').replace(' · R',' R');
    const status=series.opponent?'vs '+series.opponent.name:round;
    return [
      <article className="home-cup" key={t.id}>
        <Link className="home-cup-bracket" to={"/tournaments/" + t.id}
          title={label} aria-label={label}>
          <Trophy size={20} aria-hidden="true" />
          <span className="cup-line">
            <strong className="cup-title">{name}</strong>
            <strong className="cup-short">{shortName}</strong>
            <small>{series.opponent&&<span className="cup-round">{round} · </span>}{status}</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
        {live && (
          <Link className="home-cup-resume" aria-label="Resume game" to={"/game/" + live.id}>
            Resume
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
