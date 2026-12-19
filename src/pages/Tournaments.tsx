import { BackLink } from '../components/PageHistory';
import { TournamentSetup, ScheduledStart } from "../components/TournamentSetup";
import { Jerseys } from "../components/DoublesSetup";
import { members } from "../lib/doubles";
import { usePlayerAppearance } from "../lib/PlayerAppearanceContext";
import { DoublesLineup } from "../components/DoublesLineup";
import { useId, useState, useLayoutEffect, useRef } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import {
  Trophy,
  Pencil,
  Trash2,
  Plus,
  Play,
  Swords,
  ChevronRight,
} from "lucide-react";
import { Dialog, ConfirmDialog } from "../components/Dialog";

import { useStore } from "../lib/store";
import { defaultLineup, rosterKey, sidePlayers } from "../lib/participants";
import { gameScore } from "../lib/stats";
import {
  bracket,
  gameTeams,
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
import { initializeTournamentSlack } from "../lib/useGameSlackChoice";
import { TournamentRecords } from "../components/TournamentRecords";
import { TournamentGameScore } from "../components/TournamentGameScore";
import { TournamentStart } from "../components/TournamentStart";
import { isTournamentScheduled, localDateTime } from '../lib/tournamentSchedule';
import { useTournamentClock } from '../lib/useTournamentClock';
import { gameDate, dateFormatter } from '../lib/time';
import { entryForPlayer, liveGame, nextSeries, seriesLabel, startLabel, waitingOpponents } from '../lib/tournamentView';
import "./tournaments.css";

function YouMarker() {
  return <small className="cup-you">You</small>;
}
function Person({entry, playerEntry}:{entry:Entry; playerEntry?:string}) {
  return <span className="cup-person"><Jerseys entry={entry}/><span>{entry.name}{entry.id === playerEntry && <YouMarker/>}</span></span>;
}

function OutNote({ t, game }: { t: Tournament; game: Game }) {
  const out = game.tournament?.out;
  if (!out) return null;
  const player = t.entries.flatMap(members).find(p => p.id === out);
  return <small className="cup-out">Game {game.tournament!.number} · {player?.name} out</small>;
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
                              {m.games.map(game => <OutNote key={game.id} game={game} t={t}/>)}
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
      <b className={live ? undefined : "cup-versus"}>{live ? points(live, m.a) + "–" + points(live, m.b) : "vs"}</b>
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

function Fixtures({ t, items, playerEntry, play, busy, compact, matches }: {
  t: Tournament;
  items: Match[];
  playerEntry?: string;
  play: (match: Match, draw: Tournament) => void;
  busy: boolean;
  compact?: boolean;
  matches?: Match[];
}) {
  const opponents = matches && waitingOpponents(t, matches);
  const name = (id: Match["a"]) => t.entries.find(e => e.id === id)?.name;
  return <div className="cup-queue">
    {items.map(m => {
      const game = liveGame(m);
      const next = opponents?.get(m.id);
      const mine = !!playerEntry && (m.a === playerEntry || m.b === playerEntry);
      return <div key={m.id} className={'cup-fixture' + (mine ? ' cup-mine' : '')}>
        <div>
          <small>{game && 'Live · '}{roundLabel(m.round)}{m.best > 1 && ' · ' + seriesLabel(m)}</small>
          <Pair t={t} m={m} playerEntry={playerEntry}/>
          {game && <OutNote game={game} t={t}/>}
          {next && <div className="cup-next-opponents">
            {next.winner && <span>Winner plays <strong>{next.winner}</strong></span>}
            {next.loser && <span>Loser plays <strong>{next.loser}</strong></span>}
          </div>}
        </div>
        {game ? <LiveActions game={game} mine={mine}/> :
          <button className={compact || mine ? "button primary" : "button secondary"} disabled={busy}
            aria-label={compact ? `${startLabel(m)} · ${name(m.a)} vs ${name(m.b)} · ${t.name}` : undefined}
            onClick={() => play(m,t)}>
            {compact ? <><Play size={12} fill="currentColor" aria-hidden="true"/>{m.best === 1 ? "Start" : `Game ${m.games.length + 1}`}</> : startLabel(m)}
          </button>}
      </div>;
    })}
  </div>;
}

type DrawSummary = { t: Tournament; entry: ReturnType<typeof entryForPlayer>; eliminated: boolean; fixtures: ReturnType<typeof matchups> } & ReturnType<typeof bracket>;

function matchups(matches: Match[]) {
  const ready = matches.filter(m => m.ready && !liveGame(m));
  const live = matches.filter(liveGame);
  return { items: [...ready, ...live], ready: ready.length, live: live.length };
}

const cupMonth=dateFormatter({month:'short'});
const cupDay=dateFormatter({day:'numeric'});
const cupYear=dateFormatter({year:'numeric'});

function ChampionCup({ winner }: { winner: Entry }) {
  const [first, second = first] = members(winner);
  const left = usePlayerAppearance(first.name).color;
  const right = usePlayerAppearance(second.name).color;
  const id = useId();
  const metal = (color: string, shade: string) => `color-mix(in srgb, ${color}, ${shade})`;
  return (
    <svg className="champion-cup" aria-hidden="true" viewBox="0 0 100 118">
      <defs>
        <linearGradient id={id}>
          <stop offset="0" stopColor={metal(left, 'black 36%')} />
          <stop offset=".22" stopColor={metal(left, 'white 42%')} />
          <stop offset=".5" stopColor={left} />
          <stop offset=".5" stopColor={right} />
          <stop offset=".78" stopColor={metal(right, 'white 42%')} />
          <stop offset="1" stopColor={metal(right, 'black 36%')} />
        </linearGradient>
      </defs>
      <ellipse cx="50" cy="109" rx="39" ry="4" fill="#8a592a22" />
      <g stroke="#935c12" strokeWidth="1.7" fill="#ffe593">
        <path fill="none" strokeWidth="6" d="M25 24H8Q6 53 36 57M75 24H92Q94 53 64 57" />
        <path fill={`url(#${id})`} stroke="#442514" d="M20 14H80Q77 57 55 65V76L70 86H30L45 76V65Q23 57 20 14Z" />
        <rect x="17" y="10" width="66" height="7" rx="3" />
        <path fill="#543929" d="M30 85H70L76 106H24Z" />
        <rect x="32" y="89" width="36" height="13" rx="2" />
        <path d="M50 25l4 9 10 1-8 7 2 10-8-5-8 5 2-10-8-7 10-1Z" />
        <path d="M43 95h14" stroke="#704912" strokeWidth="2" />
      </g>
    </svg>
  );
}

function FinalResult({final,t}:{final:Match;t:Tournament}) {
  const runner=t.entries.find(e=>e.id===final.loser);
  if(!runner)return null;
  if(final.forfeit)return <small>Final by forfeit · vs {runner.name}</small>;
  if(final.best>1){
    const [won,lost]=final.a===final.winner?final.wins:[...final.wins].reverse();
    return <small>Final series <b>{won}–{lost}</b> vs {runner.name}</small>;
  }
  const game=final.games.at(-1);
  if(!game)return null;
  const {a,b}=gameScore(game);
  return <small>Final <b>{Math.max(a,b)}–{Math.min(a,b)}</b> vs {runner.name}</small>;
}

function Cards({ items, now, playerId }: { items: DrawSummary[]; now: number; playerId?: string }) {
  return items.map(({ t, matches, champion, fixtures, entry, eliminated }) => {
    const played = matches.filter(m => !m.bye);
    const done = played.filter(m => m.winner).length;
    const scheduled = isTournamentScheduled(t, now);
    const mine = entry && fixtures.items.find(m =>
      (m.a === entry.id || m.b === entry.id) && liveGame(m)?.tournament?.out !== playerId);
    const winner = t.entries.find(e => e.id === champion);
    const format=<>{t.entries.length} {t.doubles ? "teams" : "players"} · {t.double ? "Double" : "Single"} elimination</>;
    const start=t.starts_at;
    if(winner || (scheduled && start)){
      const final=matches.at(-1);
      return <Link className={'cup-card cup-ticket '+(winner?'cup-finished':'cup-upcoming')} key={t.id} to={'/tournaments/'+t.id}>
        <span className="cup-stub" aria-hidden="true">
          {winner?<ChampionCup winner={winner}/>:start&&<>
            <b>{cupMonth(start)}</b><strong>{cupDay(start)}</strong><span>{cupYear(start)}</span>
          </>}
        </span>
        <div className="cup-ticket-body">
          <div className="cup-ticket-name">
            <h3>{t.name}</h3>
            <small>{format}{winner&&<> · {gameDate(start??t.created)}</>}</small>
          </div>
          {winner ? <div className="cup-result">
            <span><small>{t.doubles?'Champions':'Champion'}</small> <Person entry={winner}/></span>
            {final&&<FinalResult final={final} t={t}/>}
          </div>:start&&<TournamentStart value={start} ticket/>}
        </div>
        <ChevronRight size={18} aria-hidden="true"/>
      </Link>;
    }
    return <Link className={`cup-card${t.double ? " is-double" : ""}`} key={t.id} to={"/tournaments/" + t.id}>
      <div>
        <div className="cup-card-title"><h3>{t.name}</h3><ChevronRight aria-hidden="true"/></div>
        <small>{format} · {gameDate(start ?? t.created)}</small>
        {mine && <div className="cup-preview">
          <small>{liveGame(mine) && "Live · "}{roundLabel(mine.round)}{mine.best > 1 && ' · ' + seriesLabel(mine)}</small>
          <Pair t={t} m={mine}/>
        </div>}
        <span className="cup-progress">
          {eliminated && <span className="cup-eliminated">Eliminated</span>}
          <span className="cup-series-track" role="progressbar" aria-label="Completed series"
            aria-valuenow={done} aria-valuemax={played.length}>
            {played.map((m, i) => <span key={m.id} className={i < done ? 'complete' : undefined}/>)}
          </span>
          <small>{done}/{played.length} series</small>
        </span>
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
  const [setup, show] = useState(false),
    [error, fail] = useState(""),
    [confirm, ask] = useState<{
      title: string;
      copy: string;
      save: () => Promise<unknown>;
      label?: string;
    } | null>(null);
  const [editingDetails, setEditingDetails] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [forfeiting, setForfeiting] = useState<Match | null>(null);
  const profile = useProfile(),
    me = s.players?.find((p) => matchesProfile(p, profile))?.id;
  const games = s.allGames ?? s.games;
  const now = useTournamentClock(s.tournaments ?? []);
  const list = (s.tournaments ?? []).filter(t => !t.deleted_at && (id ? t.id === id : !t.cancelled))
    .sort((a, b) => b.created.localeCompare(a.created))
    .map(t => {
      const draw = bracket(t, games);
      const entry = entryForPlayer(t, me);
      const eliminated = !!entry && draw.matches.some(m => m.eliminated === entry.id);
      return { t, ...draw, entry, eliminated, fixtures: matchups(draw.matches) };
    });
  const current = list.find((x) => x.t.id === id),
    t = current?.t;
  const scheduled = !!t && isTournamentScheduled(t, now);
  const name = (id: Match["a"]) => t?.entries.find((p) => p.id === id)?.name;
  const [lineup, setLineup] = useState<{m: Match; t: Tournament} | null>(null);
  function play(m: Match, t: Tournament) {
    if (t.doubles) {
      fail("");
      setLineup({m,t});
    } else void startGame(m,t);
  }
  async function startGame(m: Match, t: Tournament, out?: string) {
    if (starting || s.busy || isTournamentScheduled(t)) return;
    setStarting(true);
    fail("");
    try {
      const latest = list.find(draw => draw.t.id === t.id);
      const series = latest?.matches.find(x => x.id === m.id);
      if (!latest || !series?.ready || liveGame(series) || series.a !== m.a || series.b !== m.b ||
          series.games.length !== m.games.length || isTournamentScheduled(latest.t))
        throw Error("The series changed. Reopen the bracket.");
      const [a,b] = gameTeams(t, m, out).map(team => team.playing);
      const key = rosterKey(a,b);
      const r = s.rivalries.find(r => !r.deleted_at &&
        rosterKey(sidePlayers(r,"a"), sidePlayers(r,"b")) === key)
        ?? (await s.createTeamRivalry(a.map(p=>p.id), b.map(p=>p.id)));
      const g = await s.saveGame({
        id: crypto.randomUUID(),
        rivalry_id: r.id,
        lineup: defaultLineup(r),
        started_at: new Date().toISOString(),
        ended_at: null,
        revision: 0,
        goals: [],
        tournament: ticket(t, m, r, out),
      });
      initializeTournamentSlack(g.id, t.id);
      setLineup(null);
      setQueueOpen(false);
      nav("/game/" + g.id, { state: { kickoff: true } });
    } catch (e) {
      fail(String(e));
      if (!queueOpen && !lineup) window.scrollTo(0, 0);
    } finally {
      setStarting(false);
    }
  }
  // Everyone sees the same draw and bracket order, regardless of profile.
  const queue = id ? [] : list.filter(({ t, champion, fixtures }) =>
    !champion && !isTournamentScheduled(t, now) && fixtures.items.length > 0);
  const readyCount = queue.reduce((sum, group) => sum + group.fixtures.ready, 0);
  const liveCount = queue.reduce((sum, group) => sum + group.fixtures.live, 0);
  const ready = current?.matches.filter((m) => m.ready) ?? [];
  const playerEntry = current?.entry?.id;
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
      {error && !lineup && !queueOpen && <p role="alert">{error}</p>}
      {!id ? (
        <>
          <header className="cup-row">
            <div><h1>Tournaments</h1>{import.meta.env.VITE_TOURNAMENT_SANDBOX==="yes" && <small>Sample players and ratings</small>}</div>
            <button className="button primary" onClick={() => show(true)}>
              <Plus size={17} />
              New
            </button>
          </header>
          {queue.length > 0 && <button type="button" className="cup-up-next-trigger" aria-haspopup="dialog"
            onClick={() => { fail(""); setQueueOpen(true); }}>
            <Swords size={22} aria-hidden="true"/>
            <strong>{readyCount ? "Up next" : "In progress"}</strong>{" "}
            <span>
              {readyCount > 0 && `${readyCount} ${readyCount === 1 ? "game" : "games"} ready`}
              {readyCount > 0 && liveCount > 0 && " · "}
              {liveCount > 0 && `${liveCount} live`}
            </span>{" "}
            <b>View all <ChevronRight size={16} aria-hidden="true"/></b>
          </button>}
          {queueOpen && !lineup && <Dialog title="Tournament matchups" className="cup-up-next" closeOnBackdrop
            dismissible={!starting} onClose={() => { setQueueOpen(false); fail(""); }}>
            {error && <p role="alert">{error}</p>}
            {!queue.length && <p className="muted">No tournament games are ready or in progress.</p>}
            {queue.map(group => <section key={group.t.id}>
              <h3><Trophy size={16} aria-hidden="true"/>{group.t.name}</h3>
              <Fixtures t={group.t} matches={group.matches} items={group.fixtures.items} compact play={play} busy={s.busy || starting}/>
            </section>)}
          </Dialog>}
          {['Active', 'Scheduled', 'Past'].map((section) => {
            const items = list.filter(
              (x) => (x.champion ? 'Past' : isTournamentScheduled(x.t, now) ? 'Scheduled' : 'Active') === section,
            );
            if (section === 'Active') items.sort((a, b) => Number(a.eliminated) - Number(b.eliminated));
            if (section === 'Scheduled') items.sort((a, b) => Date.parse(a.t.starts_at!) - Date.parse(b.t.starts_at!));
            return (
              <section key={section}>
                <h2 className="cup-section-title">{section} tournaments <small>{items.length}</small></h2>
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
          {t.doubles && !t.cancelled && !Object.keys(t.forfeits).length && !games.some(g=>g.tournament?.id===t.id) && <button className="button secondary" onClick={()=>show(true)}>Edit teams and draw</button>}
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
            <TournamentStart value={t.starts_at!} detail/>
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
                    <Fixtures t={t} items={items} playerEntry={playerEntry} play={play} busy={s.busy || starting}/>
                  </section>
                ) : null,
              )}
            </>
          )}
          <div className="cup-bracket-area">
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
                {[...new Set(rounds.map(m=>m.group))].map(group => (
                  <optgroup key={group} label={group==="Lower"?"Losers bracket":group==="Grand"?"Championship":"Main bracket"}>
                    {rounds.filter(m=>m.group===group).map(m =>
                      <option key={m.id} value={m.id}>{roundLabel(m.round)}</option>)}
                  </optgroup>
                ))}
              </select>}
            </div>
          </div>
          <Draw
            t={t}
            playerEntry={playerEntry}
            matches={current.matches}
            play={scheduled ? undefined : m => play(m, t)}
            forfeit={setForfeiting}
          />
          </div>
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
      {lineup && <DoublesLineup t={lineup.t} match={lineup.m} busy={starting || s.busy} error={error}
        close={() => { setLineup(null); fail(""); }}
        start={out => startGame(lineup.m, lineup.t, out)}/>}
      {setup && <TournamentSetup initial={t} close={()=>show(false)} Draw={Draw}/>}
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
        <ChampionCup winner={top.player} />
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
