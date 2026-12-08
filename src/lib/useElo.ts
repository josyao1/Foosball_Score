import { scheduleStrength } from './schedule';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from './store';
import { eloRatings, type EloMode } from './elo';
import { hybridEloRatings } from './hybridElo';
import { leaderPeriodStart } from './leaderboard';
export function useElo(mode:EloMode = 'all') {
  const {games,rivalries,players,cloud} = useStore();
  const [,tick] = useState(0);
  useEffect(() => { const timer = window.setInterval(() => tick(value=>value+1),60_000); return () => clearInterval(timer); },[]);
  const now=Date.now(),week=leaderPeriodStart('week',now);
  // A clock tick only needs a new fit at the week boundary or when a future
  // timestamp becomes eligible. New store snapshots always use the fresh clock.
  const completedCount=games.filter(g=>g.ended_at&&Date.parse(g.ended_at)<=now).length;
  // The shared cloud league uses the frozen cutover; offline/demo fixtures retain legacy behavior.
  return useMemo(() => (cloud || import.meta.env.VITE_TOURNAMENT_SANDBOX==='yes') ? hybridEloRatings(games,rivalries,players ?? [],mode,Date.now())
    : eloRatings(games,rivalries,players ?? [],mode,Date.now()),
    [games,rivalries,players,cloud,mode,week,completedCount]);
}

export function useSinglesSchedule() {
  const {impacts} = useElo('solo');
  return useMemo(()=>scheduleStrength(impacts.values()),[impacts]);
}
