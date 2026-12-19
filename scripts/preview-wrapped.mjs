// Run with node scripts/preview-wrapped.mjs. This server has no write path.
import { createServer, loadEnv } from 'vite';

const env = loadEnv('development', process.cwd());
const key = env.VITE_SUPABASE_ANON_KEY;
const response = await fetch(new URL('/rest/v1/rpc/foos_sync_delta', env.VITE_SUPABASE_URL), {
  method: 'POST',
  headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
  body: JSON.stringify({ p_cursor: null, p_manifest: null }),
  signal: AbortSignal.timeout(20000)
});
if (!response.ok) throw new Error('League read failed (' + response.status + ')');
const { catalog, games } = await response.json();
if (!catalog?.rivalries || !games?.length) throw new Error('Missing league history');
const snapshot = { players: catalog.players, rivalries: catalog.rivalries, games };
const now = Date.now();
const server = await createServer({
  server: { host: 'localhost', port: 5190, strictPort: true, cors: false },
  plugins: [{
    name: 'wrapped-local',
    configureServer(vite) {
      vite.middlewares.use('/wrapped-data.json', async (_req, res, next) => {
        try {
          const { seasonReview } = await vite.ssrLoadModule('/src/wrapped/season.ts');
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify(seasonReview(snapshot, now)));
        } catch (error) { next(error); }
      });
    }
  }]
});
await server.listen();
console.log('Loaded', games.length, 'games. Preview at http://localhost:5190/wrapped.html');
