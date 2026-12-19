import { useEffect, useMemo, useState } from 'react';
import { useStore } from './store';
import { DEFAULT_WEEKLY_SETTINGS, weeklyFeature } from './weeklyFeature';

export function useWeeklyFeature(resetAt = Infinity) {
  const store = useStore();
  const [tick, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => setNow(Date.now());
    let timer:number;
    const schedule=()=>{
      update();
      timer=window.setTimeout(schedule,60_000-Date.now()%60_000);
    };
    schedule();
    window.addEventListener('focus', update);
    return () => { window.clearTimeout(timer); window.removeEventListener('focus', update); };
  }, []);
  const settings = store.weekly_settings ?? DEFAULT_WEEKLY_SETTINGS;
  const now = useMemo(() => Date.now(), [store.games, tick]);
  const feature = useMemo(() => weeklyFeature(store.games, store.rivalries, settings, now, now>=resetAt ? resetAt : undefined), [store.games, store.rivalries, settings, now, resetAt]);
  return { ...feature, settings, now, loading: store.loading };
}
