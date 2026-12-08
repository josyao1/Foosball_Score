import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { useStore } from "../lib/store";
import { bracket, standings } from "../lib/tournaments";
import "./player-tournaments.css";

export function PlayerTournaments({ id }: { id: string }) {
  const s = useStore();
  const [sample, set] = useState(() =>
    new URLSearchParams(location.search).has("example"),
  );
  const results = sample
    ? [
        { name: "Week of Dec 7", place: "Champion", series: "3–0", to: "" },
        { name: "Week of Nov 30", place: "Runner-up", series: "2–1", to: "" },
        { name: "Week of Nov 23", place: "Champion", series: "2–0", to: "" },
      ]
    : (s.tournaments ?? [])
        .filter((t) => !t.cancelled && t.entries.some((p) => p.id === id))
        .sort((a, b) => b.created.localeCompare(a.created))
        .map((t) => {
          const { matches, champion } = bracket(t, s.allGames ?? s.games);
          const rank = champion
            ? standings(t, matches, champion).find((r) => r.player.id === id)
                ?.rank
            : null;
          const wins = matches.filter((m) => !m.bye && m.winner === id).length,
            losses = matches.filter((m) => m.loser === id).length;
          return {
            name: t.name,
            place:
              rank === 1
                ? "Champion"
                : rank === 2
                  ? "Runner-up"
                  : rank
                    ? "Rank " + rank
                    : losses >= (t.double ? 2 : 1)
                      ? "Eliminated"
                      : "In progress",
            series: wins + "–" + losses,
            to: "/tournaments/" + t.id,
          };
        });
  const titles = results.filter((r) => r.place === "Champion");
  return (
    <div className="player-cups">
      <label>
        <input
          type="checkbox"
          checked={sample}
          onChange={(e) => set(e.target.checked)}
        />{" "}
        Show illustrative results
      </label>
      {sample && (
        <small>
          Design example only. These trophies and results are fictional.
        </small>
      )}
      <h3>Tournament titles · {titles.length}</h3>
      {titles.length ? (
        <div className="player-cups-shelf">
          {titles.map((t) => {
            const cup = (
              <>
                <img src="/tournament-cup.svg" alt="" />
                <strong>{t.name}</strong>
              </>
            );
            return t.to ? (
              <Link key={t.to} to={t.to}>
                {cup}
              </Link>
            ) : (
              <div key={t.name}>{cup}</div>
            );
          })}
        </div>
      ) : (
        <p>Championship trophies will appear here.</p>
      )}
      <h3>Tournament history</h3>
      {!results.length && <Link to="/tournaments">Browse tournaments →</Link>}
      {results.map((r) => {
        const row = (
          <>
            <span>
              <strong>{r.name}</strong>
              <small>{r.series} in series</small>
            </span>
            <b>{r.place}</b>
          </>
        );
        return r.to ? (
          <Link className="player-cups-row" key={r.to} to={r.to}>
            {row}
            <ChevronRight size={16} />
          </Link>
        ) : (
          <div className="player-cups-row" key={r.name}>
            {row}
          </div>
        );
      })}
    </div>
  );
}
