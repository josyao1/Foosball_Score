import { useEffect, useState } from 'react';
import type { Tournament } from './tournaments';

// Wake at the next scheduled start, without polling the database.
export function useTournamentClock(tournaments: Tournament[]) {
  const [now, setNow] = useState(Date.now);
  const next = Math.min(...tournaments.map(t => Date.parse(t.starts_at ?? '')).filter(time => time > now));
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = Number.isFinite(next)
      ? window.setTimeout(update, Math.min(Math.max(0, next - Date.now()), 2_147_483_647))
      : undefined;
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [next, now]);
  return now;
}
