import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

let presenceId = 0;

// Use the existing ephemeral room for both roles. Never broadcast player names.
// Each open watch connection counts once; no names or player data are shared.
export function useSpectatorCount(gameId: string | undefined, role: 'scorer' | 'spectator') {
  return useGamePresence(gameId,role).count;
}

export function useGamePresence(gameId: string | undefined, role: 'scorer' | 'spectator') {
  const [presence, setPresence] = useState({gameId, count: 0,otherScorer:false});
  useEffect(() => {
    setPresence({gameId, count: 0,otherScorer:false});
    const url = import.meta.env.VITE_SUPABASE_URL?.trim();
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
    if (!gameId || !url || !key || (import.meta.env.DEV && import.meta.env.VITE_USE_CLOUD !== 'true')) return;
    // An effect owns its client so cleanup cannot remove a new room during a
    // quick route change or React's development remount.
    const client = createClient(url, key, {
      auth: {storageKey: `table-presence-${++presenceId}`, persistSession: false, autoRefreshToken: false, detectSessionInUrl: false},
    });
    let disposed = false;
    let subscribed = false;
    const channel = client.channel(`game-spectators:${gameId}`);
    const screenId=crypto.randomUUID();
    const track = () => {
      if (!disposed && subscribed && (role === 'spectator' || !document.hidden))
        void channel.track(role==='spectator' ? {role} : {role,screenId}).catch(() => {});
    };
    const leave = () => {
      if (subscribed) void channel.untrack().catch(() => {});
    };
    const visibility = () => document.hidden ? leave() : track();
    if(role==='scorer') document.addEventListener('visibilitychange',visibility);
    channel.on('presence', {event: 'sync'}, () => {
      if (disposed || !subscribed) return;
      const members = Object.values(channel.presenceState<{role?: string;screenId?:string}>());
      const count = members
        .filter(entries => entries.some(entry => entry.role === 'spectator')).length;
      const otherScorer=members.some(entries=>entries.some(e=>e.role==='scorer' && e.screenId!==screenId));
      setPresence({gameId,count,otherScorer});
    }).subscribe(status => {
      if (disposed) return;
      subscribed = status === 'SUBSCRIBED';
      if (subscribed) track();
      else setPresence({gameId, count: 0,otherScorer:false});
    });
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', track);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange',visibility);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', track);
      void client.removeChannel(channel).catch(() => {}).finally(() => client.realtime.disconnect());
    };
  }, [gameId, role]);
  return presence.gameId === gameId ? presence : {count:0,otherScorer:false};
}
