import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

let presenceId = 0;

// Presence is ephemeral: only watch pages publish, scoring pages just listen.
// Each open watch connection counts once; no names or player data are shared.
export function useSpectatorCount(gameId: string | undefined, role: 'scorer' | 'spectator') {
  const [presence, setPresence] = useState({gameId, count: 0});
  useEffect(() => {
    setPresence({gameId, count: 0});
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
    const track = () => {
      if (!disposed && subscribed && role === 'spectator')
        void channel.track({role: 'spectator'}).catch(() => {});
    };
    const leave = () => {
      if (subscribed && role === 'spectator') void channel.untrack().catch(() => {});
    };
    channel.on('presence', {event: 'sync'}, () => {
      if (disposed || !subscribed) return;
      const count = Object.values(channel.presenceState<{role?: string}>())
        .filter(entries => entries.some(entry => entry.role === 'spectator')).length;
      setPresence({gameId, count});
    }).subscribe(status => {
      if (disposed) return;
      subscribed = status === 'SUBSCRIBED';
      if (subscribed) track();
      else setPresence({gameId, count: 0});
    });
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', track);
    return () => {
      disposed = true;
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', track);
      void client.removeChannel(channel).catch(() => {}).finally(() => client.realtime.disconnect());
    };
  }, [gameId, role]);
  return presence.gameId === gameId ? presence.count : 0;
}
