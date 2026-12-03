import { useEffect, useMemo, useState } from 'react';
import { useStore } from './store';
import { eloRatings, type EloMode } from './elo';
import { leaderPeriodStart } from './leaderboard';
export function useElo(mode:EloMode = 'all') {
  const {games,rivalries,players} = useStore();
  const [,tick] = useState(0);
  useEffect(() => { const timer = window.setInterval(() => tick(value=>value+1),60_000); return () => clearInterval(timer); },[]);
  const now=Date.now(),week=leaderPeriodStart('week',now);
  // A clock tick only needs a new fit at the week boundary or when a future
  // timestamp becomes eligible. New store snapshots always use the fresh clock.
  const completedCount=games.filter(g=>g.ended_at&&Date.parse(g.ended_at)<=now).length;
  return useMemo(() => eloRatings(games,rivalries,players ?? [],mode,Date.now()),[games,rivalries,players,mode,week,completedCount]);
}
