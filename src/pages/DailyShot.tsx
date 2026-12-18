import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, CircleHelp, RefreshCw, RotateCcw } from 'lucide-react';
import { useStore } from '../lib/store';
import { openProfilePicker, selectedPlayer, useProfile } from '../lib/profile';
import { allPlayers } from '../lib/participants';
import type { Player } from '../lib/types';
import { ShotHelp } from '../components/daily-shot/ShotHelp';
import { PlayerJersey } from '../components/PlayerJersey';
import { ShotTable, clock, type Flight } from '../components/daily-shot/ShotTable';
import { restoreRound, storeRound } from '../components/daily-shot/session';
import { useAvailabilityDate } from '../lib/playerAvailability';
import { possessionLimit } from '../lib/dailyShotRules';
import { daily } from '../lib/dailyShotTables';
import {
  align,
  contact,
  cycle,
  dt,
  formations,
  kickInput,
  play,
  type PassTarget,
  type Run,
  type Table,
} from '../lib/dailyShotPhysics';
import {
  dailyShotBoardKey,
  loadDailyShotBoard,
  saveDailyShotResult,
  type DailyShotBoard,
  type DailyShotResult,
} from '../lib/dailyShotResults';
import { dateFormatter } from '../lib/time';
import './daily-shot.css';

const displayDay = dateFormatter({ weekday: 'short', month: 'short', day: 'numeric' });
const count = (n: number, label: string) => n + ' ' + label + (n === 1 ? '' : 's');

type RoundProps = {
  day: string;
  roundKey: string;
  saved?: DailyShotResult;
  base: Table;
  paused: boolean;
  onFinish?: (result: Run) => void;
};
function Round({ day, roundKey, saved, base, paused, onFinish }: RoundProps) {
  const [{ run, moves, power }, setState] = useState(() => restoreRound(roundKey, day, base));
  const [flight, setFlight] = useState<Flight>();
  const [previous, setPrevious] = useState<Flight>();
  const [feedback, setFeedback] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const { table } = run;
  const replaying = !!flight && flight.shot === previous?.shot;
  const done = flight && !replaying ? undefined : (saved ?? (run.done ? run : undefined));
  const locked = !!flight || !!done || paused;
  const { angle } = contact(flight?.from ?? table);
  const own = previous?.shot.own && !done?.goal;
  const who = formations[table.formation][table.active] + ' rung';
  const used = done?.used ?? (flight && !replaying && flight.shot.caught === undefined ? flight.before : run.used);
  const outcome = done ? (done.goal ? 'Goal!' : own ? 'Wrong net!' : 'Full time') : '';
  const replayable = previous && !flight;
  const finishing = useRef(false);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  // Resume a result if the tab was closed during the last shot animation.
  useEffect(() => {
    if (onFinish && !saved && !flight && run.done && !finishing.current) {
      finishing.current = true;
      onFinish(run);
    }
  }, [run, flight, saved, onFinish]);

  function move(next: Table) {
    if (locked) return;
    if (contact(next).angle !== null) next.rest = undefined;
    setFeedback(table.rest && !next.rest ? 'Recovered. Still yours.' : '');
    setState((state) => ({ ...state, run: { ...state.run, table: next } }));
  }
  function aim(delta: number) {
    const next = structuredClone(table);
    align(next, angle === null ? 0 : angle + delta);
    move(next);
  }
  function animate(next: Flight, replay = false) {
    setFlight(next);
    timer.current = window.setTimeout(
      () => {
        timer.current = undefined;
        setFlight(undefined);
        if (replay) return;
        setPrevious(next);
        const { shot } = next;
        setFeedback(
          shot.own
            ? 'Wrong net! They send their thanks.'
            : shot.caught === undefined
              ? 'Out of reach. New possession.'
              : formations[next.from.formation][shot.caught] + ' · ' + shot.reason,
        );
      },
      100 + next.shot.frames.length * dt * 1000 + (next.shot.caught === undefined ? 390 : 140),
    );
  }
  function kick(pass?: PassTarget) {
    if (locked || angle === null || timer.current !== undefined) return;
    const at = (clock() + 0.1) % cycle;
    const input = kickInput(table, power, at, pass);
    const next = { ...run };
    const shot = play(next, base, input);
    const log = [...moves, input];
    storeRound(roundKey, day, log);
    setState({ run: next, moves: log, power });
    animate({ shot, before: run.used, from: table, launch: performance.now() + 100, at });
  }
  return (
    <>
      <div className="shot-surface">
        <ShotTable
          table={table}
          power={power}
          flight={flight}
          finished={!!done}
          paused={paused}
          trail={previous?.shot.caught === undefined ? (previous?.shot.frames ?? []) : []}
          onAim={aim}
          onMove={move}
          onKick={kick}
        />
        {done && !flight && (
          <div className={'shot-stamp' + (done.goal ? ' scored' : '')} role="status">
            <strong>{outcome}</strong>
            <span>
              {own
                ? 'A perfect finish. For them.'
                : count(done.used, 'possession') + ' · ' + count(done.kicks, 'kick')}
            </span>
          </div>
        )}
      </div>
      <div className="shot-controls">
        <div className="shot-counts">
          <div>
            <b>{done ? count(used, 'possession') : count(possessionLimit - used, 'possession') + ' left'}</b>
            <span className="shot-beads" aria-hidden="true">
              {Array.from({ length: possessionLimit }, (_, i) => (
                <i key={i} data-spent={i < used} />
              ))}
            </span>
          </div>
          <span>{count(done?.kicks ?? run.kicks, 'kick')}</span>
        </div>
        <div
          className="shot-feedback"
          data-miss={!flight && !!feedback && previous?.shot.caught === undefined && !done?.goal}
        >
          <span role="status">
            {replaying
              ? 'Replay'
              : flight
                ? 'In play…'
                : done
                  ? 'Daily complete'
                  : angle === null
                    ? 'Slide the ' + who.toLowerCase() + ' to the ball'
                    : feedback || who}
          </span>
          {!previous && !flight && !done && angle !== null && <small>Tap a teammate to pass</small>}
          {replayable && (
            <button onClick={() => animate({ ...previous, launch: performance.now() + 100 }, true)}>
              <RotateCcw size={14} />
              Replay
            </button>
          )}
        </div>
        {!done && (
          <>
            <label className="shot-power">
              Power
              <input
                type="range"
                min={10}
                max={100}
                value={power}
                disabled={locked}
                onChange={(e) => setState({ run, moves, power: e.currentTarget.valueAsNumber })}
              />
              <b>{power}%</b>
            </label>
            <div className="shot-actions">
              <button className="shot-nudge" aria-label="Aim up" disabled={locked} onClick={() => aim(-1)}>
                <ChevronUp size={20} />
              </button>
              <output aria-label="Aim angle">
                {angle === null ? '—' : (angle < 0 ? '↑ ' : angle > 0 ? '↓ ' : '') + Math.abs(angle) + '°'}
              </output>
              <button className="shot-nudge" aria-label="Aim down" disabled={locked} onClick={() => aim(1)}>
                <ChevronDown size={20} />
              </button>
              <button className="button primary" disabled={locked || angle === null} onClick={() => kick()}>
                Kick
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}

function Finishers({
  board,
  people,
  viewer,
  refresh,
  busy,
  error,
}: {
  board?: DailyShotBoard;
  people: Player[];
  viewer?: Player;
  refresh: () => void;
  busy: boolean;
  error: string;
}) {
  return (
    <section className="shot-board" aria-label="Today’s finishers">
      <header>
        <h2>Today’s finishers</h2>
        {board?.local && <small>Local preview</small>}
        <button aria-label="Refresh finishers" disabled={busy} onClick={refresh}>
          <RefreshCw size={16} />
        </button>
      </header>
      {error && (
        <p role="alert">
          {error} <button onClick={refresh}>Retry</button>
        </p>
      )}
      {!board && !error && <p role="status">Loading results…</p>}
      {board &&
        (!board.rows.length ? (
          <p>No finishes yet today.</p>
        ) : (
          <ol>
            {board.rows.map((row) => {
              const player = people.find((p) => p.id === row.playerId);
              return (
                <li key={row.playerId}>
                  <b>{row.rank ? '#' + row.rank : '–'}</b>
                  {player && <PlayerJersey name={player.name} decorative />}
                  <span>
                    {player?.name ?? 'Former player'}
                    {viewer?.id === row.playerId && <small> You</small>}
                    {!!row.own && <small title={count(row.own, 'own goal')}> · OG ×{row.own}</small>}
                  </span>
                  <div className="shot-result">
                    <strong>{row.goal ? count(row.used, 'possession') : 'Out'}</strong>
                    <small>
                      {row.goal && (
                        <span>
                          {row.passes} {row.passes === 1 ? 'pass' : 'passes'}
                        </span>
                      )}
                      {row.goal && ' · '}
                      {count(row.kicks, 'kick')}
                    </small>
                  </div>
                </li>
              );
            })}
          </ol>
        ))}
    </section>
  );
}

export default function DailyShot() {
  const day = useAvailabilityDate();
  const { players, rivalries, cloud } = useStore();
  const people = useMemo(() => allPlayers(rivalries, players), [players, rivalries]);
  const viewer = selectedPlayer(people, useProfile());
  return (
    <div className="shot-page">
      <Challenge key={day} day={day} viewer={viewer} people={people} cloud={cloud} />
    </div>
  );
}

function Challenge({
  day,
  viewer,
  people,
  cloud,
}: {
  day: string;
  viewer?: Player;
  people: Player[];
  cloud: boolean;
}) {
  const [help, setHelp] = useState(false);
  const [board, setBoard] = useState<DailyShotBoard>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const skips = board?.skips ?? 0;
  const base = useMemo(() => daily(day, skips), [day, skips]);
  const result = board?.rows.find((row) => row.playerId === viewer?.id);
  const roundKey = dailyShotBoardKey('round', cloud, day, skips) + '.' + viewer?.id;
  const pending = useRef<{ player: Player; result: Run; skips: number } | null>(null);
  const [changed, setChanged] = useState(false);
  const lastSkips = useRef<number | undefined>(undefined);
  const request = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++request.current;
    setBusy(true);
    const save = pending.current;
    try {
      const data = await (save
        ? saveDailyShotResult(day, cloud, save.player, save.result, save.skips)
        : loadDailyShotBoard(day, cloud));
      if (request.current !== id) return;
      pending.current = null;
      if (lastSkips.current !== undefined && lastSkips.current !== data.skips) setChanged(true);
      lastSkips.current = data.skips;
      setBoard(data);
      setError('');
    } catch {
      if (request.current === id) setError(save ? 'Couldn’t save this finish.' : 'Couldn’t load the board.');
    } finally {
      if (request.current === id) setBusy(false);
    }
  }, [day, cloud]);
  useEffect(() => {
    void refresh();
    function storage(event: StorageEvent) {
      if ((!cloud || import.meta.env.DEV) && (event.key === dailyShotBoardKey('rotation', cloud)
        || event.key === dailyShotBoardKey(day, cloud, day, lastSkips.current))) void refresh();
    }
    const onFocus = () => { if (!document.hidden && navigator.onLine !== false) void refresh(); };
    window.addEventListener('focus', onFocus);
    window.addEventListener('storage', storage);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('storage', storage);
    };
  }, [refresh, day, cloud]);
  const finish = useCallback(
    (run: Run) => {
      if (!viewer) return;
      pending.current = { player: viewer, result: run, skips };
      void refresh();
    },
    [viewer, refresh, skips],
  );

  return (
    <section className="daily-shot" aria-label="Daily Shot">
      <header className="shot-heading">
        <div>
          <h1>Daily Shot</h1>
          <time dateTime={day}>{displayDay(day + 'T12:00:00Z')}</time>
        </div>
        <button className="shot-help" type="button" aria-haspopup="dialog" onClick={() => setHelp(true)}>
          <CircleHelp size={16} aria-hidden="true" /> How to play
        </button>
      </header>
      {changed && <p role="status">The table changed. Everyone gets a fresh start.</p>}
      <div className="shot-layout">
        {!board ? <div className="shot-choose" aria-busy={!error}>{error ? 'Table unavailable' : 'Loading table…'}</div> : !viewer ? (
          <div className="shot-choose">
            <div inert>
              <ShotTable
                table={base}
                power={70}
                finished={false}
                trail={[]}
                paused={help}
                onMove={() => {}}
                onKick={() => {}}
                onAim={() => {}}
              />
            </div>
            <button className="button primary" onClick={openProfilePicker}>
              Choose player
            </button>
          </div>
        ) : (
          <Round
            key={roundKey}
            roundKey={roundKey}
            day={day}
            saved={result}
            base={base}
            paused={help}
            onFinish={finish}
          />
        )}
        <Finishers board={board} viewer={viewer} people={people} busy={busy} refresh={refresh} error={error} />
      </div>
      {help && <ShotHelp close={() => setHelp(false)} />}
    </section>
  );
}
