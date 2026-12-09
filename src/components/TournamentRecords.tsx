import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { tournamentRecords } from "../lib/tournamentRecords";
import { roundLabel, type Tournament, type Entry } from "../lib/tournaments";
import type { Game } from "../lib/types";
import { StatPodium } from "./StatPodium";
import { Jerseys } from "./DoublesSetup";
import { TournamentGameScore } from "./TournamentGameScore";

function Holder({ player }: { player: Entry }) {
  return (
    <span className="cup-record-holder">
      <Jerseys entry={player} />
      {player.name}
    </span>
  );
}

type RecordRow = ReturnType<typeof tournamentRecords>["leaderboard"][number];
type Metric = "titles" | "gameStreak" | "titleStreak";

function RecordPodium({
  title,
  metric,
  unit,
  rows,
}: {
  title: string;
  metric: Metric;
  unit: string;
  rows: RecordRow[];
}) {
  const ranked = rows
    .filter((row) => row[metric] > 0)
    .sort(
      (a, b) =>
        b[metric] - a[metric] || a.player.name.localeCompare(b.player.name),
    );
  return (
    <section className="cup-mini-podium" aria-label={title}>
      <h3>{title}</h3>
      <StatPodium
        entries={ranked.map((row) => ({
          id: row.player.id,
          name: row.player.name,
          rank:
            1 + ranked.filter((other) => other[metric] > row[metric]).length,
          value: String(row[metric]),
          portrait: <Jerseys entry={row.player} />,
        }))}
        unit={(value) =>
          value === "1"
            ? unit.replace("titles", "title").replace("wins", "win")
            : unit
        }
      />
    </section>
  );
}

export function TournamentRecords({
  tournaments,
  games,
}: {
  tournaments: Tournament[];
  games: Game[];
}) {
  return (
    <>
      <Records
        title="Solos"
        tournaments={tournaments.filter((t) => !t.doubles)}
        games={games}
      />
      <Records
        title="Duos"
        tournaments={tournaments.filter((t) => t.doubles)}
        games={games}
        doubles
      />
    </>
  );
}
function Rankings({ rows, heading }: { rows: RecordRow[]; heading?: string }) {
  return (
    <>
      {heading && <h3 className="duo-heading">{heading}</h3>}
      <div className="cup-record-podiums">
        <RecordPodium
          title="Tournament titles"
          metric="titles"
          unit="titles"
          rows={rows}
        />
        <RecordPodium
          title="Game win streak"
          metric="gameStreak"
          unit="wins in a row"
          rows={rows}
        />
        <RecordPodium
          title="Consecutive titles"
          metric="titleStreak"
          unit="titles in a row"
          rows={rows}
        />
      </div>
      {heading && (
        <details className="duo-table">
          <summary>Full rankings</summary>
          <table>
            <thead>
              <tr>
                <th>{heading}</th>
                <th>Titles</th>
                <th>Win streak</th>
                <th>Title streak</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.player.id}>
                  <td>
                    <Holder player={row.player} />
                  </td>
                  <td>{row.titles}</td>
                  <td>{row.gameStreak}</td>
                  <td>{row.titleStreak}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </>
  );
}
function Records({
  title,
  tournaments,
  games,
  doubles,
}: {
  title: string;
  tournaments: Tournament[];
  games: Game[];
  doubles?: boolean;
}) {
  const records = tournamentRecords(tournaments, games);
  return (
    <section className="cup-records" aria-label={title + " tournament stats"}>
      <header>
        <h2>{title}</h2>
        <small>All-time tournament stats</small>
      </header>
      {doubles && !records.leaderboard.length ? (
        <p className="cup-empty">
          Player and team records will appear here after your first doubles
          tournament.
        </p>
      ) : (
        <>
          {doubles && (
            <Rankings
              heading="Players"
              rows={tournamentRecords(tournaments, games, true).leaderboard}
            />
          )}
          <Rankings
            heading={doubles ? "Teams" : undefined}
            rows={records.leaderboard}
          />
          <section className="cup-dominant">
            <h3>Most dominant title run</h3>
            {records.dominant.length ? (
              records.dominant.map((run) => (
                <Link
                  key={run.tournament.id}
                  to={"/tournaments/" + run.tournament.id}
                >
                  <div>
                    <Holder player={run.player} />
                    <small>
                      {run.tournament.name} · {run.wins}W–
                      {run.played - run.wins}L
                    </small>
                  </div>
                  <strong className="cup-record-number">
                    {run.margin > 0 ? "+" : ""}
                    {(run.margin / run.played).toFixed(1)}
                    <small>goal difference / game</small>
                  </strong>
                  <ArrowUpRight size={17} />
                </Link>
              ))
            ) : (
              <p className="dim">
                The first completed title run will appear here.
              </p>
            )}
          </section>
          {!doubles && (
            <section className="cup-dominant cup-upset">
              <h3>Biggest upset</h3>
              {records.upsets.length ? (
                records.upsets.map((upset) => (
                  <div
                    className="cup-upset-result"
                    key={`${upset.tournament.id}-${upset.match.id}`}
                  >
                    <div className="cup-lines cup-upset-scores">
                      {[upset.winner, upset.loser].map((player, i) => (
                        <span
                          className="cup-upset-player"
                          key={player.id}
                          style={{ gridRow: i + 1, gridColumn: 1 }}
                        >
                          <small>
                            #{i === 0 ? upset.winnerSeed : upset.loserSeed}
                          </small>
                          <Holder player={player} />
                        </span>
                      ))}
                      {upset.match.games.map((game, i) => (
                        <TournamentGameScore
                          key={game.id}
                          game={game}
                          index={i}
                          players={[upset.winner, upset.loser]}
                        />
                      ))}
                    </div>
                    <Link
                      className="cup-upset-details"
                      to={"/tournaments/" + upset.tournament.id}
                    >
                      <span>
                        {upset.tournament.name} ·{" "}
                        {roundLabel(upset.match.round)} ·{" "}
                        {
                          upset.match.wins[
                            upset.match.a === upset.winner.id ? 0 : 1
                          ]
                        }
                        –
                        {
                          upset.match.wins[
                            upset.match.a === upset.winner.id ? 1 : 0
                          ]
                        }{" "}
                        series
                      </span>
                      <ArrowUpRight size={17} />
                    </Link>
                  </div>
                ))
              ) : (
                <p className="dim">
                  The biggest series win over a higher seed in an Elo draw will
                  appear here.
                </p>
              )}
            </section>
          )}
        </>
      )}
    </section>
  );
}
