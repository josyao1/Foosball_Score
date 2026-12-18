import { SEASON_ONE_START } from './seasons';
import { scheduleStrength } from './schedule';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from './store';
import { eloRatings, type EloMode } from './elo';
import { hybridEloRatings } from './hybridElo';
import { leaderPeriodStart } from './leaderboard';
import type { Game, Player, Rivalry } from './types';

type Ratings = ReturnType<typeof hybridEloRatings> | ReturnType<typeof eloRatings>;
type Snapshot = {
  rivalries: Rivalry[];
  players?: Player[];
  cloud: boolean;
  week: number;
  seasonOne: boolean;
  completed: number;
  modes: Map<EloMode, Ratings>;
};

// Store arrays are replaced on edits. Share each fit across screens (and the
// two solo consumers on Elo) without retaining superseded game snapshots.
const ratings = new WeakMap<Game[], Snapshot>();

export function useElo(mode:EloMode = 'all') {
  const {games,rivalries,players,cloud} = useStore();
  const [tick,setTick] = useState(Date.now);
  useEffect(() => {
    let timer:number;
    const refresh=()=>{
      clearTimeout(timer);
      const now=Date.now();
      setTick(now);
      timer=window.setTimeout(refresh,60_000-now%60_000);
    };
    refresh();
    window.addEventListener('focus',refresh);
    return () => {clearTimeout(timer);window.removeEventListener('focus',refresh);};
  },[]);

  return useMemo(() => {
    const now = Date.now();
    const seasonOne=now>=SEASON_ONE_START;
    const week = leaderPeriodStart('week',now);
    const completed = games.filter(g => g.ended_at && Date.parse(g.ended_at) <= now).length;
    let snapshot = ratings.get(games);
    if (!snapshot || snapshot.rivalries !== rivalries || snapshot.players !== players ||
        snapshot.cloud !== cloud || snapshot.seasonOne !== seasonOne || snapshot.week !== week || snapshot.completed !== completed) {
      snapshot = {rivalries,players,cloud,week,seasonOne,completed,modes:new Map()};
      ratings.set(games,snapshot);
    }
    const cached = snapshot.modes.get(mode);
    if (cached) return cached;
    const result = cloud ? hybridEloRatings(games,rivalries,players ?? [],mode,now)
      : eloRatings(games,rivalries,players ?? [],mode,now);
    snapshot.modes.set(mode,result);
    return result;
  },[games,rivalries,players,cloud,mode,tick]);
}

export function useSinglesSchedule() {
  const {impacts} = useElo('solo');
  return useMemo(()=>scheduleStrength(impacts.values()),[impacts]);
}
