import { useState, useLayoutEffect, useRef } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import {
  Trophy,
  Plus,
  ArrowUp,
  ArrowDown,
  Shuffle,
  ChevronRight,
} from "lucide-react";
import { Dialog, ConfirmDialog } from "../components/Dialog";
import { PlayerJersey } from "../components/PlayerJersey";
import { useStore } from "../lib/store";
import { useElo } from "../lib/useElo";
import { defaultLineup, sidePlayers } from "../lib/participants";
import { gameScore } from "../lib/stats";
import {
  bracket,
  standings,
  ticket,
  type Match,
  type Tournament,
  type Entry,
} from "../lib/tournaments";
import type { Game } from "../lib/types";
import "./tournaments.css";

function week() {
  const date = new Date(
    new Date().toLocaleString("en-US", { timeZone: "America/Los_Angeles" }),
  );
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return (
    "Week of " +
    date.toLocaleDateString("en-US", { month: "short", day: "numeric" })
  );
}
function lengths(n: number, set: (n: number) => void, inherit?: number) {
  return (
    <select value={n} onChange={(e) => set(+e.target.value)}>
      {inherit && <option value={0}>Default (BO{inherit})</option>}
      {[1, 3, 5, 7].map((v) => (
        <option key={v} value={v}>
          Best of {v}
        </option>
      ))}
    </select>
  );
}
function Setup({
  initial,
  close,
}: {
  initial?: Tournament;
  close: () => void;
}) {
  const s = useStore(),
    nav = useNavigate(),
    elo = useElo();
  const ratings = new Map(elo.rows.map((x) => [x.player.id, x.rating]));
  const roster = (s.players ?? [])
    .map((p) => ({
      id: p.id,
      name: p.name,
      rating: ratings.get(p.id) ?? 1500,
      penalty: 0,
    }))
    .sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));
  const [t, set] = useState<Tournament>(
    () =>
      initial ?? {
        id: crypto.randomUUID(),
        revision: 0,
        name: week(),
        created: new Date().toISOString(),
        entries: roster.filter(
          (p) => !["emos", "alex"].includes(p.name.trim().toLowerCase()),
        ),
        double: false,
        best: 1,
        rounds: {},
        forfeits: {},
      },
  );
  const [mode, seed] = useState(initial ? "Manual" : "Elo"),
    [error, fail] = useState("");
  const drag = useRef(-1);
  function entries(list: Entry[], method = mode) {
    if (method === "Elo")
      list.sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));
    if (method === "Random")
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
    seed(method);
    set({ ...t, entries: list });
  }
  function move(i: number, j: number) {
    if (i < 0 || j < 0 || j >= t.entries.length) return;
    const list = t.entries.slice();
    list.splice(j, 0, ...list.splice(i, 1));
    entries(list, "Manual");
  }
  const draw = bracket(t, []),
    rounds = [
      ...new Set(draw.matches.map((m) => m.round)),
      ...(t.double ? ["Final reset"] : []),
    ];
  return (
    <Dialog
      title={initial ? "Edit tournament" : "New tournament"}
      className="cup-dialog"
      onClose={close}
      dismissible={!s.busy}
    >
      <div className="cup setup">
        <label>
          Tournament name
          <input
            maxLength={80}
            value={t.name}
            onChange={(e) => set({ ...t, name: e.target.value })}
          />
        </label>
        <div className="cup-row">
          <label>
            Format
            <select
              value={Number(t.double)}
              onChange={(e) => set({ ...t, double: !!+e.target.value })}
            >
              <option value={0}>Single elimination</option>
              <option value={1}>Double elimination</option>
            </select>
          </label>
          <label>
            Series length{lengths(t.best, (best) => set({ ...t, best }))}
          </label>
        </div>
        {t.double && (
          <small>
            Two series losses eliminate a player. If the undefeated finalist
            loses, both play a deciding series.
          </small>
        )}
        <details>
          <summary>Customize by round</summary>
          {rounds.map((r) => (
            <label key={r} className="cup-row">
              {r}
              {lengths(
                t.rounds[r] ?? 0,
                (n) => {
                  const settings = { ...t.rounds };
                  if (n) settings[r] = n;
                  else delete settings[r];
                  set({ ...t, rounds: settings });
                },
                t.best,
              )}
            </label>
          ))}
        </details>
        <div className="cup-row">
          <h3>Players · {t.entries.length}</h3>
          <button
            className="text-button"
            onClick={() =>
              entries(t.entries.length === roster.length ? [] : roster)
            }
          >
            {t.entries.length === roster.length
              ? "Clear selection"
              : "Select all"}
          </button>
        </div>
        <div className="cup-picks">
          {roster.map((p) => (
            <label key={p.id}>
              <input
                type="checkbox"
                checked={t.entries.some((x) => x.id === p.id)}
                onChange={(e) =>
                  entries(
                    e.target.checked
                      ? [...t.entries, p]
                      : t.entries.filter((x) => x.id !== p.id),
                  )
                }
              />
              <PlayerJersey name={p.name} decorative />
              <span>{p.name}</span>
            </label>
          ))}
        </div>
        {roster.length < 2 && <Link to="/players">Add players first</Link>}
        <div className="cup-row">
          <label>
            Seeding
            <select
              value={mode}
              onChange={(e) => entries([...t.entries], e.target.value)}
            >
              {["Elo", "Random", "Manual"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {mode === "Random" && (
            <button
              className="button secondary"
              onClick={() => entries([...t.entries])}
            >
              <Shuffle size={15} />
              Shuffle again
            </button>
          )}
        </div>
        <details className="cup-handicaps">
          <summary>
            Handicaps ·{" "}
            {t.entries.filter((p) => p.penalty > 0).length || "None"}
          </summary>
          <small>
            A −2 handicap gives an even opponent two starting goals. Games with
            unequal handicaps are excluded from league stats and Elo.
          </small>
          {t.entries.map((p) => (
            <label key={p.id} className="cup-row">
              {p.name}
              <select
                aria-label={p.name + " handicap"}
                value={p.penalty}
                onChange={(e) =>
                  set({
                    ...t,
                    entries: t.entries.map((x) =>
                      x === p ? { ...p, penalty: +e.target.value } : x,
                    ),
                  })
                }
              >
                {Array.from({ length: 10 }, (_, v) => (
                  <option key={v} value={v}>
                    {v ? "−" + v : "Even"}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </details>
        <small>Drag or use arrows to reorder seeds.</small>
        <div>
          {t.entries.map((p, i) => (
            <div
              className="cup-seed"
              key={p.id}
              draggable
              onDragStart={() => (drag.current = i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => move(drag.current, i)}
            >
              <span>{i + 1}</span>
              <b>
                {p.name} <small>{Math.round(p.rating)}</small>
              </b>
              {p.penalty > 0 && <small>−{p.penalty}</small>}
              <button
                disabled={!i}
                aria-label={"Move " + p.name + " up"}
                onClick={() => move(i, i - 1)}
              >
                <ArrowUp size={15} />
              </button>
              <button
                disabled={i === t.entries.length - 1}
                aria-label={"Move " + p.name + " down"}
                onClick={() => move(i, i + 1)}
              >
                <ArrowDown size={15} />
              </button>
            </div>
          ))}
        </div>
        {t.entries.length >= 2 && (
          <>
            <h3>Bracket preview</h3>
            <Draw t={t} matches={draw.matches} />
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button
          className="button primary"
          disabled={s.busy || !t.name.trim() || t.entries.length < 2}
          onClick={async () => {
            try {
              await s.saveTournament({ ...t, name: t.name.trim() });
              close();
              nav("/tournaments/" + t.id);
            } catch (e) {
              fail(String(e));
            }
          }}
        >
          {initial ? "Save changes" : "Start tournament"}
        </button>
      </div>
    </Dialog>
  );
}

function Draw({
  t,
  matches,
  play,
  forfeit,
}: {
  t: Tournament;
  matches: Match[];
  play?: (m: Match) => void;
  forfeit?: (m: Match, id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    [lines, setLines] = useState("");
  const key = matches
    .map((m) => m.id + m.games.length + String(m.winner))
    .join(",");
  useLayoutEffect(() => {
    const root = ref.current!;
    function update() {
      const base = root.getBoundingClientRect(),
        paths: string[] = [];
      for (const m of matches) {
        const end = root.querySelector<HTMLElement>(
          '[data-match="' + m.id + '"]',
        )!;
        for (const id of m.sources) {
          const start = root.querySelector<HTMLElement>(
            '[data-match="' + id + '"]',
          )!;
          if (start.dataset.group !== m.group) continue;
          const a = start.getBoundingClientRect(),
            b = end.getBoundingClientRect(),
            x = a.right - base.left,
            y = a.top + a.height / 2 - base.top,
            z = b.left - base.left,
            w = b.top + b.height / 2 - base.top;
          paths.push(
            "M" + x + " " + y + " H" + (x + z) / 2 + " V" + w + " H" + z,
          );
        }
      }
      setLines(paths.join(" "));
    }
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    root.querySelectorAll("[data-match]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [key]);
  const entry = (id: Match["a"]) => t.entries.find((p) => p.id === id);
  return (
    <div className="cup-scroll" tabIndex={0} aria-label="Tournament bracket">
      <div className="cup-tree" ref={ref}>
        <svg aria-hidden="true">
          <path d={lines} />
        </svg>
        {[...new Set(matches.map((m) => m.group))].map((group) => {
          const rows = matches.filter((m) => m.group === group);
          return (
            <section key={group}>
              {t.double && (
                <h3>
                  {group === "Lower"
                    ? "Losers bracket"
                    : group === "Grand"
                      ? "Championship"
                      : "Winners bracket"}
                </h3>
              )}
              <div className="cup-cols">
                {[...new Set(rows.map((m) => m.column))].map((c) => {
                  const col = rows.filter((m) => m.column === c);
                  return (
                    <div
                      className="cup-col"
                      key={c}
                      style={{
                        minWidth:
                          146 +
                          36 * Math.max(...col.map((m) => m.games.length)),
                      }}
                    >
                      <h4>
                        {col[0].round} · BO{col[0].best}
                      </h4>
                      <div>
                        {col.map((m) => {
                          const live = m.games.find((g) => !g.ended_at);
                          return (
                            <article
                              key={m.id}
                              data-match={m.id}
                              data-group={group}
                              id={play ? "series-" + m.id : undefined}
                              className={
                                "cup-match " +
                                (live ? "live" : m.ready ? "ready" : "")
                              }
                            >
                              <div className="cup-lines">
                                {[m.a, m.b].map((id, i) => {
                                  const p = entry(id);
                                  return (
                                    <div
                                      key={i}
                                      style={{ gridRow: i + 1, gridColumn: 1 }}
                                      className={
                                        "cup-side " +
                                        (id && m.winner === id
                                          ? "won"
                                          : m.winner || !p
                                            ? "dim"
                                            : "")
                                      }
                                    >
                                      {p && (
                                        <>
                                          <small>
                                            {t.entries.indexOf(p) + 1}
                                          </small>
                                          <PlayerJersey
                                            name={p.name}
                                            decorative
                                          />
                                        </>
                                      )}
                                      <span>
                                        {p?.name ??
                                          (id === null ? "Bye" : "TBD")}
                                        {!!p?.penalty && (
                                          <small> −{p.penalty}</small>
                                        )}
                                      </span>
                                    </div>
                                  );
                                })}
                                {m.games.map((g, i) => {
                                  const a = points(g, m.a),
                                    b = points(g, m.b);
                                  const label =
                                    (g.ended_at
                                      ? "Game "
                                      : "Resume live game ") +
                                    (i + 1) +
                                    ", " +
                                    entry(m.a)?.name +
                                    " " +
                                    a +
                                    ", " +
                                    entry(m.b)?.name +
                                    " " +
                                    b;
                                  return (
                                    <Link
                                      className={
                                        "cup-score" +
                                        (g.ended_at ? "" : " playing")
                                      }
                                      key={g.id}
                                      to={"/game/" + g.id}
                                      title={label}
                                      aria-label={label}
                                      style={{ gridColumn: i + 2 }}
                                    >
                                      <span className={a > b ? "leading" : ""}>
                                        {a}
                                      </span>
                                      <span className={b > a ? "leading" : ""}>
                                        {b}
                                      </span>
                                    </Link>
                                  );
                                })}
                              </div>
                              {live && (
                                <Link
                                  className="button primary"
                                  to={"/game/" + live.id}
                                >
                                  Resume live game
                                </Link>
                              )}
                              {m.bye && <small>Automatic bye</small>}
                              {m.forfeit && (
                                <small>
                                  {entry(m.forfeit)?.name} forfeited
                                </small>
                              )}
                              {play && m.ready && !live && (
                                <>
                                  <button
                                    className="button primary"
                                    onClick={() => play(m)}
                                  >
                                    Start game {m.games.length + 1}
                                  </button>
                                  <details className="cup-forfeit">
                                    <summary>Forfeit series</summary>
                                    {[m.a!, m.b!].map((id) => (
                                      <button
                                        key={id}
                                        className="text-button"
                                        onClick={() => forfeit?.(m, id)}
                                      >
                                        {entry(id)?.name} forfeits
                                      </button>
                                    ))}
                                  </details>
                                </>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
function points(g: Game, id: Match["a"]) {
  return gameScore(g)[g.tournament!.a === id ? "a" : "b"];
}
export function Tournaments() {
  const { id } = useParams(),
    s = useStore(),
    nav = useNavigate();
  const [setup, show] = useState(false),
    [error, fail] = useState(""),
    [confirm, ask] = useState<{
      title: string;
      copy: string;
      save: () => Promise<unknown>;
    } | null>(null);
  const games = s.allGames ?? s.games;
  const list = [...(s.tournaments ?? [])]
    .sort((a, b) => b.created.localeCompare(a.created))
    .map((t) => ({ t, ...bracket(t, games) }));
  const current = list.find((x) => x.t.id === id),
    t = current?.t;
  const name = (id: Match["a"]) => t?.entries.find((p) => p.id === id)?.name;
  async function play(m: Match) {
    if (!t) return;
    fail("");
    try {
      const r =
        s.rivalries.find((r) => {
          const a = sidePlayers(r, "a"),
            b = sidePlayers(r, "b");
          return (
            a.length === 1 &&
            b.length === 1 &&
            [m.a, m.b].includes(a[0].id) &&
            [m.a, m.b].includes(b[0].id)
          );
        }) ?? (await s.createTeamRivalry([m.a!], [m.b!]));
      const g = await s.saveGame({
        id: crypto.randomUUID(),
        rivalry_id: r.id,
        lineup: defaultLineup(r),
        started_at: new Date().toISOString(),
        ended_at: null,
        revision: 0,
        goals: [],
        tournament: ticket(t, m, r),
      });
      nav("/game/" + g.id, { state: { kickoff: true } });
    } catch (e) {
      fail(String(e));
      window.scrollTo(0, 0);
    }
  }
  const ready = current?.matches.filter((m) => m.ready) ?? [],
    locked = current?.matches.some((m) => m.games.length || m.forfeit);
  return (
    <div className="cup">
      {error && <p role="alert">{error}</p>}
      {!id ? (
        <>
          <header className="cup-row">
            <h1>Tournaments</h1>
            <button className="button primary" onClick={() => show(true)}>
              <Plus size={17} />
              New tournament
            </button>
          </header>
          {[false, true].map((past) => {
            const items = list.filter(
              (x) => !!(x.champion || x.t.cancelled) === past,
            );
            return (
              <section key={String(past)}>
                <h2>
                  {past ? "Past" : "Active"} tournaments{" "}
                  <small>{items.length}</small>
                </h2>
                {!items.length && (
                  <p className="cup-empty">
                    {past
                      ? "Completed brackets and champions will appear here."
                      : "No active tournaments. Create a draw to get started."}
                  </p>
                )}
                {items.map(({ t, matches, champion }) => {
                  const total = matches.filter((m) => !m.bye).length,
                    done = matches.filter((m) => m.winner && !m.bye).length;
                  return (
                    <Link
                      className="cup-card"
                      key={t.id}
                      to={"/tournaments/" + t.id}
                    >
                      <Trophy />
                      <div>
                        <strong>{t.name}</strong>
                        <small>
                          {t.entries.length} players ·{" "}
                          {t.double ? "Double" : "Single"} elimination ·{" "}
                          {new Date(t.created).toLocaleDateString()}
                        </small>
                        {past ? (
                          <b>
                            {champion
                              ? "Champion · " +
                                t.entries.find((p) => p.id === champion)?.name
                              : "Cancelled"}
                          </b>
                        ) : (
                          <>
                            <progress value={done} max={total} />
                            <small>
                              {done}/{total} series ·{" "}
                              {
                                matches.filter(
                                  (m) =>
                                    m.ready &&
                                    !m.games.some((g) => !g.ended_at),
                                ).length
                              }{" "}
                              ready ·{" "}
                              {
                                matches.filter((m) =>
                                  m.games.some((g) => !g.ended_at),
                                ).length
                              }{" "}
                              live
                            </small>
                          </>
                        )}
                      </div>
                      <ChevronRight />
                    </Link>
                  );
                })}
              </section>
            );
          })}
        </>
      ) : !current || !t ? (
        <Link to="/tournaments">
          Tournament unavailable. Return to tournaments
        </Link>
      ) : (
        <>
          <Link to="/tournaments">← All tournaments</Link>
          <header>
            <h1>{t.name}</h1>
            <small>
              {t.entries.length} players · Singles ·{" "}
              {t.double ? "Double" : "Single"} elimination
            </small>
          </header>
          {current.champion ? (
            <>
              <div className="cup-champ">
                <Trophy />
                <div>
                  <small>Tournament champion</small>
                  <h2>{name(current.champion)}</h2>
                </div>
              </div>
              <FinalStandings
                t={t}
                matches={current.matches}
                champion={current.champion}
              />
            </>
          ) : t.cancelled ? (
            <h2>Cancelled</h2>
          ) : (
            <>
              <h2>Ready to play</h2>
              <div className="cup-queue">
                {ready.map((m) => {
                  const live = m.games.find((g) => !g.ended_at);
                  return (
                    <button
                      key={m.id}
                      disabled={s.busy}
                      onClick={() => (live ? nav("/game/" + live.id) : play(m))}
                    >
                      <small>
                        {m.round} · BO{m.best}
                      </small>
                      <strong>
                        {name(m.a)} vs {name(m.b)}
                      </strong>
                      <span>
                        {live
                          ? "Resume live game"
                          : "Start game " + (m.games.length + 1)}{" "}
                        →
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
          <div className="cup-row">
            <h2>Bracket</h2>
            <select
              aria-label="Jump to round"
              value=""
              onChange={(e) =>
                document
                  .getElementById("series-" + e.target.value)
                  ?.scrollIntoView({
                    block: "center",
                    inline: "start",
                    behavior: "smooth",
                  })
              }
            >
              <option value="">Jump to round</option>
              {current.matches
                .filter((m) => !m.index)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.round}
                  </option>
                ))}
            </select>
          </div>
          <Draw
            t={t}
            matches={current.matches}
            play={play}
            forfeit={(m, id) =>
              ask({
                title: name(id) + " forfeits?",
                copy: "This awards the series to the opponent. Played games stay on record. No extra game or Elo change is created.",
                save: () =>
                  s.saveTournament({
                    ...t,
                    forfeits: { ...t.forfeits, [m.id]: id },
                  }),
              })
            }
          />
          {t.double && (
            <small>
              A second series loss eliminates a player. The grand final resets
              if the undefeated finalist loses.
            </small>
          )}
          <details>
            <summary>Tournament settings</summary>
            <div className="cup-settings-actions">
              <button
                className="button secondary"
                onClick={() => {
                  const n = window.prompt("Tournament name", t.name)?.trim();
                  if (n)
                    void s
                      .saveTournament({ ...t, name: n })
                      .catch((e) => fail(String(e)));
                }}
              >
                Rename
              </button>
              {!current.champion && !t.cancelled && (
                <>
                  {!locked && (
                    <button
                      className="button secondary"
                      onClick={() => show(true)}
                    >
                      Edit draw
                    </button>
                  )}
                  <button
                    className="button cup-cancel"
                    onClick={() =>
                      ask({
                        title: "Cancel tournament?",
                        copy: "This closes the bracket permanently. Completed games stay on record.",
                        save: () => s.saveTournament({ ...t, cancelled: true }),
                      })
                    }
                  >
                    Cancel tournament
                  </button>
                </>
              )}
            </div>
          </details>
        </>
      )}
      {setup && <Setup initial={t} close={() => show(false)} />}
      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          description={confirm.copy}
          confirm="Confirm"
          onClose={() => ask(null)}
          onConfirm={async () => {
            await confirm.save();
          }}
        />
      )}
    </div>
  );
}

function FinalStandings({
  t,
  matches,
  champion,
}: {
  t: Tournament;
  matches: Match[];
  champion: string;
}) {
  const rows = standings(t, matches, champion);
  return (
    <section className="cup-standings">
      <h2>Final standings</h2>
      <table aria-label="Final standings">
        <thead>
          <tr>
            <th scope="col">Rank</th>
            <th scope="col">Player</th>
            <th scope="col">Series</th>
            <th scope="col">Goals</th>
            <th scope="col">Margin</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.player.id}>
              <td>
                {rows[i - 1]?.rank === r.rank || rows[i + 1]?.rank === r.rank
                  ? "T"
                  : ""}
                {r.rank}
              </td>
              <th scope="row">
                <div>
                  <PlayerJersey name={r.player.name} decorative />
                  {r.player.name}
                </div>
              </th>
              <td>
                {r.wins}–{r.losses}
              </td>
              <td>{r.goals}</td>
              <td>
                {r.margin > 0 ? "+" : ""}
                {r.margin}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <small>
        Players eliminated in the same round are ranked by head-to-head series
        record, then goals scored, then goal difference. Remaining ties share a
        rank. Handicap points are excluded.
      </small>
    </section>
  );
}
