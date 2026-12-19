import { dateFormatter, gameTime } from '../lib/time';
import { CalendarClock, Timer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { tournamentStartLabel } from '../lib/tournamentSchedule';

const weekday = dateFormatter({weekday:'long'});
const DAY = 24 * 60 * 60 * 1000;

function remainingLabel(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
}

// Only the timestamp re-renders each second. The bracket keeps its start-only clock.
export function TournamentStart({ value, detail = false, ticket = false }: { value: string; detail?: boolean; ticket?: boolean }) {
  const start = Date.parse(value);
  const [now, setNow] = useState(Date.now);
  const remaining = start - now;

  useEffect(() => {
    let timer: number | undefined;
    function sync() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const current = Date.now();
      setNow(current);
      const left = start - current;
      if (left > 0) {
        // Wake at the 24-hour boundary, then on each displayed second.
        const delay = left > DAY ? left - DAY : (left % 1000 || 1000);
        timer = window.setTimeout(sync, Math.min(delay, 2_147_483_647));
      }
    }
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [start]);

  const countdown = remaining > 0 && remaining <= DAY;
  return <span className={detail ? 'cup-scheduled cup-empty' : 'cup-scheduled'}>
    <span className="cup-start-date">
      {!ticket && <CalendarClock size={16} aria-hidden="true"/>}
      <time dateTime={value} aria-label={ticket?tournamentStartLabel(value):undefined}>{!ticket
        ? <>{!countdown && 'Starts '}{tournamentStartLabel(value)}</>
        : <>{weekday(value)} · {gameTime(value)}</>}</time>
    </span>
    {countdown && <span className="cup-countdown" role="timer" aria-label="Time until tournament starts">
      <Timer size={14} aria-hidden="true"/>Starts in <b>{remainingLabel(remaining)}</b>
    </span>}
    {detail && !countdown && <small>The draw is ready. Games open at the scheduled start.</small>}
  </span>;
}
