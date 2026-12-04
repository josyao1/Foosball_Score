const HOME = 'https://foosball-score.vercel.app/';
const ENDPOINT = `${HOME}api/live-status`;
const ALARM = 'live-status';

async function readStatus(fetcher, fresh) {
  const response = await fetcher(fresh ? `${ENDPOINT}?fresh=${Date.now()}` : ENDPOINT, {
    credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Live status unavailable');
  const data = await response.json();
  const age = Date.now() - Date.parse(data.checkedAt);
  if (data.version !== 1 || !Number.isFinite(age) || age > 90000 || age < -60000 ||
      !Array.isArray(data.games) || data.games.length > 2) throw new Error('Invalid live status');
  for (const game of data.games) {
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(game?.id) ||
        typeof game.players !== 'string' || typeof game.paused !== 'boolean') {
      throw new Error('Invalid game');
    }
  }
  return data.games;
}

export function installMonitor(api, fetcher = fetch) {
  // Only an in-flight task queue lives in memory. No game state is cached:
  // every event re-reads the feed, including after service-worker suspension.
  let queue = Promise.resolve();
  async function ensureAlarm() {
    const alarm = await api.alarms.get(ALARM);
    if (!alarm || alarm.periodInMinutes !== 0.5) {
      await api.alarms.create(ALARM, {periodInMinutes: 0.5});
    }
  }
  async function update(open) {
    await ensureAlarm();
    let games = null;
    try { games = await readStatus(fetcher, open); } catch { /* Clear stale LIVE below. */ }
    const live = games?.length > 0;
    const title = games === null ? 'Tabletalk — live status unavailable. Click to open Home.' :
      games.length > 1 ? 'Tabletalk — Multiple games live. Click to see them.' :
      live ? `Tabletalk — ${games[0].paused ? 'Paused' : 'Live'}: ${games[0].players}. Click to watch.` :
      'Tabletalk — no live game. Click to open Home.';
    await api.action.setBadgeBackgroundColor({color: '#287A45'});
    await api.action.setBadgeTextColor({color: '#FFFFFF'});
    await api.action.setBadgeText({text: live ? 'LIVE' : ''});
    await api.action.setTitle({title});
    if (open) await api.tabs.create({url: games?.length === 1 ? `${HOME}game/${games[0].id}/watch` : HOME});
  }
  async function run(open = false) {
    const previous = queue;
    const task = (async () => {
      await previous;
      try { await update(open); }
      catch { console.warn('Tabletalk: unable to refresh the toolbar.'); }
    })();
    queue = task;
    await task;
  }
  // Register synchronously so Chrome can deliver events when the worker wakes.
  api.runtime.onInstalled.addListener(() => run());
  api.runtime.onStartup.addListener(() => run());
  api.alarms.onAlarm.addListener(alarm => alarm.name === ALARM ? run() : undefined);
  api.action.onClicked.addListener(() => run(true));
  return ensureAlarm().catch(() => { console.warn('Tabletalk: unable to schedule the live check.'); });
}
