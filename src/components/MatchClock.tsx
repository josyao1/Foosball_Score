import { useEffect, useState } from 'react';
import { clock, duration } from '../lib/stats';
import type { Game } from '../lib/types';

/** Only this text ticks. The scorer, charts, and comments stay mounted untouched. */
export function MatchClock({game}: {game: Game}) {
  const [, setNow] = useState(Date.now);
  const running = !game.ended_at && !game.paused_at && !game.deleted_at;
  useEffect(() => {
    if (!running) return;
    let timer: number | undefined;
    const update = () => setNow(Date.now());
    const sync = () => {
      window.clearInterval(timer);
      if (!document.hidden) {
        update();
        timer = window.setInterval(update, 1000);
      }
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [running]);
  return clock(duration(game, Date.now()));
}
