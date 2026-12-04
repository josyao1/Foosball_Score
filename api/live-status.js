// A narrow read-only feed for the toolbar extension. Uses the same public read
// permissions as the app; no service-role key or database writes are needed.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({error: 'Method not allowed'});
  }
  try {
    const origin = process.env.VITE_SUPABASE_URL?.trim();
    const key = process.env.VITE_SUPABASE_ANON_KEY?.trim();
    if (!origin || !key) throw new Error('Missing configuration');
    const url = new URL('/rest/v1/foos_games', origin);
    url.search = new URLSearchParams({
      select: 'id,paused_at,rivalry:foos_rivalries!inner(player_a,player_b)',
      ended_at: 'is.null',
      deleted_at: 'is.null',
      'rivalry.deleted_at': 'is.null',
      started_at: `lte.${new Date().toISOString()}`,
      order: 'started_at.desc,id.asc',
      limit: '2',
    }).toString();
    const result = await fetch(url, {
      headers: {apikey: key, Authorization: `Bearer ${key}`},
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    });
    if (!result.ok) throw new Error('Status query failed');
    const rows = await result.json();
    if (!Array.isArray(rows)) throw new Error('Invalid status');
    const games = rows.map(row => {
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(row.id) ||
          typeof row.rivalry?.player_a !== 'string' || typeof row.rivalry?.player_b !== 'string') {
        throw new Error('Invalid game');
      }
      return {id: row.id, players: `${row.rivalry.player_a} vs ${row.rivalry.player_b}`, paused: Boolean(row.paused_at)};
    });
    // Shared short cache keeps polling inexpensive; never serve stale on errors.
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=10, must-revalidate');
    return res.status(200).json({version: 1, checkedAt: new Date().toISOString(), games});
  } catch {
    return res.status(503).json({error: 'Live status unavailable'});
  }
}
