import { BackLink } from '../components/PageHistory';
import { ChooseFormat, DoublesSetup, Jerseys } from "../components/DoublesSetup";
import { members, sideId } from "../lib/doubles";
import { useState, useLayoutEffect, useRef } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import {
  Trophy,
  Pencil,
  Trash2,
  Check,
  Plus,
  ArrowUp,
  ArrowDown,
  Shuffle,
  ChevronRight,
  CalendarClock,
} from "lucide-react";
import { Dialog, ConfirmDialog } from "../components/Dialog";

import { useStore } from "../lib/store";
import { startingElo, type HybridEloFit } from "../lib/hybridElo";
import { useElo } from "../lib/useElo";
import { defaultLineup, sidePlayers } from "../lib/participants";
import { gameScore } from "../lib/stats";
import {
  bracket,
  roundLabel,
  standings,
  ticket,
  type Match,
  type Tournament,
  type Entry,
} from "../lib/tournaments";
import type { Game } from "../lib/types";
import { useProfile } from "../lib/profile";
import { matchesProfile } from "../lib/participants";
import {
  initializeTournamentSlack,
  saveTournamentSlackDefault,
  tournamentSlackDefault,
} from "../lib/useGameSlackChoice";
import { seedEntries, eloSeedDescription, type Seeding } from "../lib/tournamentSeeding";
import { TournamentRecords } from "../components/TournamentRecords";
import { TournamentGameScore } from "../components/TournamentGameScore";
import { isTournamentScheduled, localDateTime, tournamentStartLabel } from '../lib/tournamentSchedule';
import { useTournamentClock } from '../lib/useTournamentClock';
import { activeAvailability, useAvailabilityDate } from '../lib/playerAvailability';
import { gameDate } from '../lib/time';
import { entryForPlayer, liveGame, nextSeries, seriesLabel, startLabel } from '../lib/tournamentView';
import "./tournaments.css";

function SlackDefault({
  checked,
  change,
}: {
  checked: boolean;
  change: (v: boolean) => void;
}) {
  return (
    <label className="cup-notify">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => change(e.target.checked)}
      />
      <span>{import.meta.env.VITE_TOURNAMENT_SANDBOX === "yes"
        ? "Preview Slack updates (nothing sent)"
        : "Send scores to Slack"}</span>
      <small>
        Default for games started on this device. You can change it in each
        game.
      </small>
    </label>
  );
}
function YouMarker() {
  return <small className="cup-you">You</small>;
}
function Person({entry, playerEntry}:{entry:Entry; playerEntry?:string}) {
  return <span className="cup-person"><Jerseys entry={entry}/><span>{entry.name}{entry.id === playerEntry && <YouMarker/>}</span></span>;
}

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
function drawByes(n: number) {
  return n < 2 ? 0 : 2 ** Math.ceil(Math.log2(n)) - n;
}
function ScheduledStart({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label>
      Scheduled start (optional)
      <input type="datetime-local" value={value} onInput={(e) => onChange(e.currentTarget.value)} />
      <small>Your local time · {Intl.DateTimeFormat().resolvedOptions().timeZone}. Leave blank to start now.</small>
    </label>
  );
}

function Setup({
  doubles,
  initial,
  close,
}: {
  doubles:boolean;
  initial?: Tournament;
  close: () => void;
}) {
  const s = useStore(),
    nav = useNavigate(),
    elo = useElo(doubles ? "team" : "all");
  const today = useAvailabilityDate();
  const outPlayers = new Set((s.players ?? []).filter(p => activeAvailability(p.availability, today)).map(p => p.id));
  const ratings = new Map(elo.rows.map((x) => [x.player.id, x.rating]));
  // Team-only players can have a rating before qualifying for the rankings table.
  const fit: typeof elo.fit & Partial<Pick<HybridEloFit, "ratings">> = elo.fit;
  if (doubles && fit?.ratings) {
    for (const [id, rating] of Object.entries(fit.ratings)) ratings.set(id, rating);
  }
  const roster = (s.players ?? [])
    .map((p) => ({
      id: p.id,
      name: p.name,
      rating: ratings.get(p.id) ?? startingElo(p.id),
      penalty: 0,
    }))
    .sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));
  const defaults=roster.filter(p=>!outPlayers.has(p.id)&&!["emos","alex"].includes(p.name.trim().toLowerCase()));
  // Refresh the displayed ratings when editing, keeping the saved pairs and seed order.
  function refreshTeam(entry: Entry): Entry {
    if (!entry.members) return entry;
    const current = (p: Entry) => ({ ...p, rating: ratings.get(p.id) ?? startingElo(p.id) });
    const a = current(entry.members[0]), b = current(entry.members[1]);
    return { ...entry, members: [a,b], rating: a.rating + b.rating };
  }
  const [t, set] = useState<Tournament>(
    () =>
      initial ? { ...initial, entries: initial.entries.map(refreshTeam) } : {
        id: crypto.randomUUID(),
        revision: 0,
        name: week(),
        created: new Date().toISOString(),
        ...(doubles?{doubles:true,pairing:"Manual" as const}:{}),
        entries: doubles?[]:seedEntries(defaults,"Elo"),
        seeding: doubles?"Random":"Elo",
        double: false,
        best: 1,
        rounds: {},
        forfeits: {},
      },
  );
  const [pool,setPool]=useState<Entry[]>(()=>initial?t.entries.flatMap(members):defaults);
  const [mode, seed] = useState<Seeding>(t.seeding ?? "Manual"),
    [error, fail] = useState("");
  const [review, showReview] = useState(false),
    [notify, setNotify] = useState(() => tournamentSlackDefault(t.id));
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const dialog = panel.current?.closest("dialog");
    if (dialog) {
      dialog.scrollTop = 0;
      dialog.focus({ preventScroll: true });
    }
  }, [review]);
  const count = t.entries.length,
    series = Math.max(0, count - 1) * (t.double ? 2 : 1);
  const incomplete=doubles&&pool.length!==count*2;
  const byes = drawByes(count);
  const drag = useRef(-1);
  function entries(list: Entry[], method: Seeding = mode) {
    seed(method);
    set({ ...t, entries: seedEntries(list, method), seeding: method });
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
      title={
        review ? "Review draw" : initial ? "Edit tournament" : doubles ? "New doubles tournament" : "New solo tournament"
      }
      className="cup-dialog"
      onClose={close}
      dismissible={!s.busy}
    >
      <div ref={panel} className="cup setup">
        <div hidden={review} className="cup-fields">
          <label>
            Tournament name
            <input
              maxLength={80}
              value={t.name}
              onChange={(e) => set({ ...t, name: e.target.value })}
            />
          </label>
          <ScheduledStart
            value={localDateTime(t.starts_at)}
            onChange={(value) => {
              const date = value ? new Date(value) : null;
              if (!date || Number.isFinite(date.getTime()))
                set({ ...t, starts_at: date?.toISOString() });
            }}
          />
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
              Two series losses eliminate a {doubles?"team":"player"}. If the undefeated finalist
              loses, both play a deciding series.
            </small>
          )}
          <details>
            <summary>Customize by round</summary>
            {rounds.map((r) => (
              <label key={r} className="cup-row">
                {roundLabel(r)}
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
          {doubles?<DoublesSetup roster={roster} pool={pool} teams={t.entries} method={t.pairing??"Manual"}
            change={(next,teams,pairing)=>{
              setPool(next);
              const preserveOrder=pairing==="Manual" && mode==="Random" && teams.length<=t.entries.length;
              set({...t,pairing,entries:preserveOrder?teams:seedEntries(teams,mode)});
            }}/>:<>
          <div className="cup-row">
            <h3>Players · {t.entries.length}</h3>
            <button
              className="text-button"
              onClick={() =>
                entries(
                  t.entries.length === roster.length
                    ? []
                    : [
                        ...t.entries,
                        ...roster.filter(
                          (p) => !t.entries.some((x) => x.id === p.id),
                        ),
                      ],
                )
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
                  aria-label={p.name}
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
                <Jerseys entry={p}/>
                <span>{p.name}</span>
                <span aria-hidden="true" className="cup-pick-mark">
                  {t.entries.some((x) => x.id === p.id) ? (
                    <Check size={17} />
                  ) : (
                    <Plus size={17} />
                  )}
                </span>
              </label>
            ))}
          </div>
          {!!outPlayers.size && <small>Players marked out start unselected. You can still select them to include them.</small>}
          {roster.length < 2 && <Link to="/players">Add players first</Link>}
          </>}
          <div className="cup-row">
            <label>
              {doubles?"Bracket seeding":"Seeding"}
              <select
                value={mode}
                onChange={(e) => entries([...t.entries], e.target.value as Seeding)}
              >
                {["Elo", "Random", "Manual"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            {mode !== "Manual" && !(doubles && mode==="Elo") && (
              <button
                className="button secondary"
                onClick={() => entries([...t.entries])}
              >
                <Shuffle size={15} />
                {doubles?"Shuffle seeds":"Shuffle again"}
              </button>
            )}
          </div>
          {mode === "Elo" && <small className="cup-seeding-note">{doubles?"Higher combined Team Elo gets the higher seed.":eloSeedDescription()}</small>}
          <details className="cup-handicaps">
            <summary>
              Handicaps ·{" "}
              {t.entries.filter((p) => p.penalty > 0).length || "None"}
            </summary>
            <small>
              A −2 handicap gives an even opponent two starting goals. Games
              with unequal handicaps are excluded from league stats and Elo.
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
          <details open={mode === "Manual" || undefined}>
            <summary>Seed order · {mode}</summary>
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
                  <Jerseys entry={p}/>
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
          </details>
          <SlackDefault checked={notify} change={setNotify} />
        </div>
        {review && (
          <>
            <h3>{t.name}</h3>
            {t.starts_at && <p className="cup-scheduled"><CalendarClock size={18} />Starts {tournamentStartLabel(t.starts_at)}</p>}
            <small>
              {t.double ? "Double" : "Single"} elimination · Best of {t.best} ·{" "}
              {mode} seeds
            </small>
            <Draw t={t} matches={draw.matches} />
            <small>
              Slack updates {notify ? "on" : "off"} on this device
              {import.meta.env.VITE_TOURNAMENT_SANDBOX === "yes"
                ? " (preview only)"
                : ""}
            </small>
          </>
        )}
        <footer className="cup-footer">
          {error && <p role="alert">{error}</p>}
          <div>
            <strong>
              {count} {doubles?"teams":"players"} · {series}
              {t.double && series > 0 ? "–" + (series + 1) : ""} series
            </strong>
            <small>
              {t.entries.filter((p) => p.penalty).length} handicaps · {byes}{" "}
              first-round {byes === 1 ? "bye" : "byes"}
            </small>
          </div>
          {review ? (
            <>
              <button
                className="button secondary"
                disabled={s.busy}
                onClick={() => {
                  fail("");
                  showReview(false);
                }}
              >
                Edit settings
              </button>
              <button
                className="button primary"
                disabled={s.busy || !t.name.trim() || t.entries.length < 2}
                onClick={async () => {
                  try {
                    await s.saveTournament({ ...t, name: t.name.trim() });
                    saveTournamentSlackDefault(t.id, notify);
                    close();
                    nav("/tournaments/" + t.id);
                  } catch (e) {
                    fail(String(e));
                  }
                }}
              >
                {initial ? "Save changes" : isTournamentScheduled(t) ? "Schedule tournament" : "Start tournament"}
              </button>
            </>
          ) : (
            <button
              className="button primary"
              disabled={!t.name.trim() || incomplete || count < 2}
              onClick={() => showReview(true)}
            >
              Review draw <ChevronRight size={17} />
            </button>
          )}
        </footer>
      </div>
    </Dialog>
  );
}

function jumpToMatch(id: string) {
  const match = document.getElementById('series-' + id);
  match?.focus({ preventScroll: true });
  match?.scrollIntoView({ block: "center", inline: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
}

function Draw({
  playerEntry,
  t,
  matches,
  play,
  forfeit,
}: {
  t: Tournament;
  matches: Match[];
  playerEntry?: string;
  play?: (m: Match) => void;
  forfeit?: (m: Match) => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    [lines, setLines] = useState("");
  const key = matches
    .map(m => [m.id, m.a, m.b, m.games.length, m.winner].join("/"))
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
    <div className={matches.length === 1 ? "cup-scroll cup-single" : "cup-scroll"} tabIndex={0} aria-label="Tournament bracket">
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
                      : "Main bracket"}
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
                          (t.doubles ? 220 : 146) +
                          36 * Math.max(...col.map((m) => m.games.length)),
                      }}
                    >
                      <h4>
                        {group === "Lower" ? col[0].round.replace(/^Losers · /, "").replace("Losers final", "Final") : roundLabel(col[0].round)}
                        {col[0].best > 1 && <small> · Best of {col[0].best}</small>}
                      </h4>
                      <div>
                        {col.map((m) => {
                          const live = liveGame(m);
                          return (
                            <article
                              key={m.id}
                              tabIndex={-1}
                              data-match={m.id}
                              data-group={group}
                              id={"series-" + m.id}
                              className={
                                "cup-match " +
                                (live ? "live" : m.ready ? "ready" : "")
                              }
                            >
                              {!m.bye && (live || (m.best > 1 && m.games.length > 0)) && (
                                <div className="cup-row cup-state">
                                  {live && <small>Live{m.best > 1 ? ' · Game ' + m.games.length : ''}</small>}
                                  {m.best > 1 && <strong>Series {m.wins.join("–")}</strong>}
                                </div>
                              )}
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
                                          <Jerseys entry={p}/>
                                        </>
                                      )}
                                      <span>
                                        {p && p.id === m.eliminated
                                          ? <s title="Eliminated">{p.name}<span className="cup-sr">, eliminated</span></s>
                                          : p?.name ?? (id === null ? "Bye" : "TBD")}
                                        {!!p?.penalty && (
                                          <small> −{p.penalty}</small>
                                        )}
                                        {p && p.id === playerEntry && <YouMarker/>}
                                      </span>
                                    </div>
                                  );
                                })}
                                {m.games.map((g, i) => <TournamentGameScore
                                  key={g.id} game={g} index={i} players={[entry(m.a), entry(m.b)]}
                                />)}
                              </div>
                              {live && <LiveActions game={live} mine={!!playerEntry && [m.a,m.b].includes(playerEntry)} />}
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
                                    {startLabel(m)}
                                  </button>
                                  <button type="button" className="cup-forfeit-trigger" onClick={() => forfeit?.(m)}>Forfeit series</button>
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
function Pair({ t, m, playerEntry }: { t: Tournament; m: Match; playerEntry?: string }) {
  const live = liveGame(m);
  const entry = (id: Match["a"]) => t.entries.find((p) => p.id === id)!;
  return (
    <span className="cup-pair">
      <Person entry={entry(m.a)} playerEntry={playerEntry} />
      <b>{live ? points(live, m.a) + "–" + points(live, m.b) : "vs"}</b>
      <Person entry={entry(m.b)} playerEntry={playerEntry} />
    </span>
  );
}
function LiveActions({ game, mine }: { game: Game; mine: boolean }) {
  const path = "/game/" + game.id;
  return <span className="cup-live-actions">
    <Link className={mine ? "button primary" : "button secondary"} to={path}>Resume</Link>
    <Link className={mine ? "button secondary" : "button primary"} to={path + "/watch"}>Watch</Link>
  </span>;
}

function Cards({ items, now, playerId }: {
  items: ({ t: Tournament } & ReturnType<typeof bracket>)[];
  now: number;
  playerId?: string;
}) {
  return items.map(({ t, matches, champion }) => {
    const played = matches.filter(m => !m.bye);
    const done = played.filter(m => m.winner).length;
    const live = matches.filter(liveGame);
    const ready = matches.filter(m => m.ready && !liveGame(m)).length;
    const scheduled = isTournamentScheduled(t, now);
    const next = !champion && !scheduled ? nextSeries(t, matches, playerId) : undefined;
    const winner = t.entries.find(e => e.id === champion);
    return <Link className={`cup-card${t.double ? " is-double" : ""}`} key={t.id} to={"/tournaments/" + t.id}>
      <div>
        <div className="cup-card-title"><h3>{t.name}</h3><ChevronRight aria-hidden="true"/></div>
        {scheduled && <span className="cup-scheduled"><CalendarClock size={17}/>Starts {tournamentStartLabel(t.starts_at!)}</span>}
        <small>
          {t.entries.length} {t.doubles ? "teams" : "players"} · {t.double ? "Double" : "Single"} elimination
          {!scheduled && <> · {gameDate(t.starts_at ?? t.created)}</>}
        </small>
        {winner ? <span className="cup-person"><Trophy size={18}/> {t.doubles ? "Champions" : "Champion"} <Person entry={winner}/></span>
          : !scheduled && <>
            {live.filter(m => m !== next?.next).map(m => <div key={m.id} className="cup-row">
              <small>Live · {roundLabel(m.round)}{m.best > 1 && ' · ' + seriesLabel(m)}</small>
              <Pair t={t} m={m}/>
            </div>)}
            <span className="cup-progress">
              {next && <span className="cup-next">
                {next.opponent && <Jerseys entry={next.opponent}/>}
                <span><strong>{next.round}</strong> · {next.summary}</span>
              </span>}
              <small><strong>{done}/{played.length}</strong> series{ready > 0 && ' · ' + ready + ' ready'}{live.length > 0 && ' · ' + live.length + ' live'}</small>
            </span>
            <span className="cup-series-track" role="progressbar" aria-label="Completed series"
              aria-valuenow={done} aria-valuemax={played.length}>
              {played.map((m, i) => <span key={m.id} className={i < done ? 'complete' : undefined}/>)}
            </span>
          </>}
      </div>
    </Link>;
  });
}
function EditDetails({ t: initial, close }: { t: Tournament; close: () => void }) {
  const s = useStore(),
    // Save against the revision that was open when editing began.
    [t] = useState(initial),
    [scheduled] = useState(() => isTournamentScheduled(initial)),
    [start, setStart] = useState(() => localDateTime(initial.starts_at)),
    [name, set] = useState(t.name),
    [error, fail] = useState("");
  return (
    <Dialog title={scheduled ? "Edit tournament" : "Rename tournament"} onClose={close} dismissible={!s.busy}>
      <form
        className="cup"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim() || s.busy) return;
          try {
            const updated = { ...t, name: name.trim() };
            if (scheduled && start !== localDateTime(t.starts_at)) {
              if (!isTournamentScheduled(t))
                throw Error("This tournament has already started. Close and reopen to rename it.");
              if (start) {
                const date = new Date(start);
                if (!(date.getTime() > Date.now()) || localDateTime(date.toISOString()) !== start)
                  throw Error("Choose a valid future start time or clear the field to start now.");
                updated.starts_at = date.toISOString();
              } else {
                delete updated.starts_at;
              }
            }
            await s.saveTournament(updated);
            close();
          } catch (err) {
            fail(String(err));
          }
        }}
      >
        <label>
          Tournament name
          <input
            autoFocus
            maxLength={80}
            value={name}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        {scheduled && <ScheduledStart value={start} onChange={setStart} />}
        {error && <p role="alert">{error}</p>}
        <button className="button primary" disabled={s.busy || !name.trim()}>
          {scheduled ? (start ? "Save changes" : "Save and start now") : "Save name"}
        </button>
      </form>
    </Dialog>
  );
}
export function Tournaments() {
  const { id } = useParams(),
    s = useStore(),
    nav = useNavigate();
  const [format,choose]=useState<boolean|null>(null);
  const [setup, show] = useState(false),
    [error, fail] = useState(""),
    [confirm, ask] = useState<{
      title: string;
      copy: string;
      save: () => Promise<unknown>;
      label?: string;
    } | null>(null);
  const [editingDetails, setEditingDetails] = useState(false);
  const [forfeiting, setForfeiting] = useState<Match | null>(null);
  const profile = useProfile(),
    me = s.players?.find((p) => matchesProfile(p, profile))?.id;
  const games = s.allGames ?? s.games;
  const now = useTournamentClock(s.tournaments ?? []);
  const list = (s.tournaments ?? []).filter(t => !t.deleted_at && (id ? t.id === id : !t.cancelled))
    .sort((a, b) => b.created.localeCompare(a.created))
    .map((t) => ({ t, ...bracket(t, games) }));
  const current = list.find((x) => x.t.id === id),
    t = current?.t;
  const scheduled = !!t && isTournamentScheduled(t, now);
  const name = (id: Match["a"]) => t?.entries.find((p) => p.id === id)?.name;
  async function play(m: Match) {
    if (!t) return;
    if (isTournamentScheduled(t)) return;
    fail("");
    try {
      const ids=(id:string)=>members(t.entries.find(e=>e.id===id)!).map(p=>p.id);
      const r =
        s.rivalries.find((r) => {
          const a = sidePlayers(r, "a"),
            b = sidePlayers(r, "b");
          return (
            [m.a,m.b].includes(sideId(a)) && [m.a,m.b].includes(sideId(b)) && sideId(a)!==sideId(b)
          );
        }) ?? (await s.createTeamRivalry(ids(m.a!), ids(m.b!)));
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
      initializeTournamentSlack(g.id, t.id);
      nav("/game/" + g.id, { state: { kickoff: true } });
    } catch (e) {
      fail(String(e));
      window.scrollTo(0, 0);
    }
  }
  const ready = current?.matches.filter((m) => m.ready) ?? [];
  const playerEntry = t && entryForPlayer(t, me)?.id;
  const mine = (m: Match) => !!playerEntry && (m.a === playerEntry || m.b === playerEntry);
  const next = current && nextSeries(current.t, current.matches, me);
  const rounds = current?.matches.filter(m => !m.index) ?? [];
  const groups = [
    { title: "Your series", items: ready.filter(mine) },
    { title: "Live now", items: ready.filter((m) => !mine(m) && liveGame(m)) },
    {
      title: "Ready to play",
      items: ready.filter((m) => !mine(m) && !liveGame(m)),
    },
  ];
  return (
    <div className="cup">
      {error && <p role="alert">{error}</p>}
      {!id ? (
        <>
          <header className="cup-row">
            <div><h1>Tournaments</h1>{import.meta.env.VITE_TOURNAMENT_SANDBOX==="yes" && <small>Sample players and ratings</small>}</div>
            <button className="button primary" onClick={() => show(true)}>
              <Plus size={17} />
              New
            </button>
          </header>
          {['Active', 'Scheduled', 'Past'].map((section) => {
            const items = list.filter(
              (x) => (x.champion ? 'Past' : isTournamentScheduled(x.t, now) ? 'Scheduled' : 'Active') === section,
            );
            if (section === 'Scheduled') items.sort((a, b) => Date.parse(a.t.starts_at!) - Date.parse(b.t.starts_at!));
            return (
              <section key={section}>
                <h2>
                  {section} tournaments{" "}
                  <small>{items.length}</small>
                </h2>
                {!items.length && <p className="cup-none">No {section.toLowerCase()} tournaments.</p>}
                <Cards items={items} now={now} playerId={me}/>
              </section>
            );
          })}
          <TournamentRecords tournaments={s.tournaments ?? []} games={games} />
        </>
      ) : !current || !t ? (
        <Link to="/tournaments">
          Tournament unavailable. Return to tournaments
        </Link>
      ) : (
        <>
          <BackLink className="rivalry-directory-back" to="/tournaments">All tournaments</BackLink>
          <header>
            <div className="cup-title"><h1>{t.name}</h1><button className="icon-button" aria-label={scheduled ? "Edit tournament name and start time" : "Rename tournament"} onClick={() => setEditingDetails(true)}><Pencil size={18} /></button></div>
            <small>
              {t.entries.length} {t.doubles?"teams · Doubles":"players · Solos"} ·{" "}
              {t.double ? "Double" : "Single"} elimination
            </small>
          </header>
          {t.doubles && !t.cancelled && !Object.keys(t.forfeits).length && !games.some(g=>g.tournament?.id===t.id) && <button className="button secondary" onClick={()=>{choose(true);show(true)}}>Edit teams and draw</button>}
          {editingDetails && <EditDetails key={t.id} t={t} close={() => setEditingDetails(false)} />}
          {current.champion ? (
            <>
              <FinalStandings
                t={t}
                matches={current.matches}
                champion={current.champion}
              />
            </>
          ) : t.cancelled ? (
            <h2>Cancelled</h2>
          ) : scheduled ? (
            <p className="cup-scheduled cup-empty"><CalendarClock size={20} /><span><strong>Starts {tournamentStartLabel(t.starts_at!)}</strong><small>The draw is ready. Games open at the scheduled start.</small></span></p>
          ) : (
            <>
              {next && !next.opponent && <section className="cup-wait">
                <h2>Your series</h2>
                <div className="cup-fixture cup-mine">
                  <div><small>{next.round}</small><strong>{next.summary}</strong></div>
                  {next.source && (liveGame(next.source)
                    ? <Link className="button secondary" to={'/game/' + liveGame(next.source)!.id + '/watch'}>Watch</Link>
                    : <button className="button secondary" onClick={() => jumpToMatch(next.source!.id)}>See match</button>)}
                </div>
              </section>}
              {groups.map(({ title, items }) =>
                items.length ? (
                  <section key={title}>
                    <h2>{title}</h2>
                    <div className="cup-queue">
                      {items.map((m) => {
                        const game = liveGame(m);
                        return <div key={m.id} className={'cup-fixture' + (mine(m) ? ' cup-mine' : '')}>
                          <div>
                            <small>{game && 'Live · '}{roundLabel(m.round)}{m.best > 1 && ' · ' + seriesLabel(m)}</small>
                            <Pair t={t} m={m} playerEntry={playerEntry}/>
                          </div>
                          {game ? <LiveActions game={game} mine={mine(m)}/> :
                            <button className={mine(m) ? "button primary" : "button secondary"} disabled={s.busy}
                              onClick={() => play(m)}>{startLabel(m)}</button>}
                        </div>;
                      })}
                    </div>
                  </section>
                ) : null,
              )}
            </>
          )}
          <div className="cup-row cup-bracket-heading">
            <h2>Bracket</h2>
            <div className="cup-jump">
              {next && rounds.length > 1 && <button className="text-button" onClick={() => jumpToMatch(next.next.id)}>My match</button>}
              {rounds.length > 1 && <select
                aria-label="Jump to round"
                value=""
                onChange={e => jumpToMatch(e.target.value)}
              >
                <option value="">Jump to round</option>
                {rounds.map(m => <option key={m.id} value={m.id}>{roundLabel(m.round)}</option>)}
              </select>}
            </div>
          </div>
          <Draw
            t={t}
            playerEntry={playerEntry}
            matches={current.matches}
            play={scheduled ? undefined : play}
            forfeit={setForfeiting}
          />
          {t.double && (
            <details><summary>Double elimination rules</summary><small>
              A second series loss eliminates a {t.doubles?"team":"player"}. The grand final resets
              if the undefeated finalist loses.
            </small></details>
          )}
          <button className="cup-delete" onClick={() => ask({
            title: 'Delete tournament?',
            copy: `Delete ${t.name} and all ${games.filter(g => g.tournament?.id === t.id).length} linked games? They will be removed from game history, league stats and Elo.`,
            label: 'Delete tournament',
            save: async () => { await s.deleteTournament(t); nav('/tournaments', {replace:true}); },
          })}><Trash2 size={15} />Delete tournament</button>

        </>
      )}
      {setup && (format===null?<ChooseFormat choose={choose} close={()=>show(false)}/>:<Setup doubles={format} initial={t} close={()=>{show(false);choose(null)}}/>)}
      {forfeiting && t && <Dialog title="Forfeit series" onClose={() => setForfeiting(null)}>
        <p className="muted dialog-copy">Choose the {t.doubles?"team":"player"} forfeiting this series.</p>
        <div className="cup-forfeit-choices">{[forfeiting.a!, forfeiting.b!].map(id => <button key={id} className="button secondary" onClick={() => {
          const match = forfeiting;
          setForfeiting(null);
          ask({ title: name(id) + ' forfeits?', copy: 'This awards the series to the opponent. Played games stay on record. No extra game or Elo change is created.', label: 'Confirm forfeit', save: () => s.saveTournament({...t,forfeits:{...t.forfeits,[match.id]:id}}) });
        }}><Jerseys entry={t.entries.find(e=>e.id===id)!}/>{name(id)} forfeits</button>)}</div>
      </Dialog>}
      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          description={confirm.copy}
          confirm={confirm.label}
          danger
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
  const top = rows[0],
    path = matches.filter((m) => !m.bye && [m.a, m.b].includes(champion)),
    final = path[path.length - 1],
    last = final?.games.at(-1);
  return (
    <>
      <div className="cup-champ">
        <img src="/tournament-cup.svg" alt="" />
        <div>
          <small>Tournament {t.doubles?"champions":"champion"}</small>
          <h2>
            <Person entry={top.player} />
          </h2>
          <small>
            {top.wins}–{top.losses} in series · {top.gameWins}–{top.gameLosses}{" "}
            in games · {top.goals} goals
          </small>
        </div>
        {last && !final.forfeit && (
          <Link className="button secondary" to={"/game/" + last.id}>
            Revisit the final
          </Link>
        )}
      </div>
      <section className="cup-standings">
        <h2>Final standings</h2>
        <table aria-label="Final standings">
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">{t.doubles?"Team":"Player"}</th>
              <th scope="col">Series</th>
              <th scope="col">Games</th>
              <th scope="col">Goals</th>
              <th scope="col">Margin</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.player.id} data-rank={r.rank}>
                <td>
                  {rows[i - 1]?.rank === r.rank || rows[i + 1]?.rank === r.rank
                    ? "T"
                    : ""}
                  {r.rank}
                </td>
                <th scope="row">
                  <div>
                    <Jerseys entry={r.player}/>
                    {r.player.name}
                  </div>
                </th>
                <td>
                  {r.wins}–{r.losses}
                </td>
                <td>
                  {r.gameWins}–{r.gameLosses}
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
        <details>
          <summary>How placements work</summary>
          <small>
            {t.doubles?"Teams":"Players"} eliminated in the same round are ranked by head-to-head
            series record, then goals scored, then goal difference. Remaining
            ties share a rank. Handicap points are excluded.
          </small>
        </details>
        <details>
          <summary>{top.player.name}’s path to the title</summary>
          {path.map((m) => (
            <div className="cup-path" key={m.id}>
              <small>{roundLabel(m.round)}</small>
              <Pair t={t} m={m} />
              <strong>
                {m.winner === champion ? "Won" : "Lost"}{" "}
                {m.forfeit
                  ? "by forfeit"
                  : (m.a === champion ? m.wins : [...m.wins].reverse()).join(
                      "–",
                    )}
              </strong>
              <span>
                {m.games.map((g, i) => (
                  <Link key={g.id} to={"/game/" + g.id}>
                    Game {i + 1}
                  </Link>
                ))}
              </span>
            </div>
          ))}
        </details>
      </section>
    </>
  );
}
