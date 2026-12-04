# Tabletalk Live

Minimal Manifest V3 Chrome toolbar extension. It shows a green LIVE badge while a
non-deleted, started and unfinished game exists. The click opens the existing
spectator page; no live game, multiple live games or a failed status check opens
Home. Paused games remain live, matching the website's banner.

## Packaging

Run `node scripts/package-live-extension.mjs` from the repository. The allowlisted
package is written to `public/downloads/tabletalk-live.zip` for downloading from
`https://foosball-score.vercel.app/downloads/tabletalk-live.zip`. Share that URL.
Installation instructions are inside the ZIP. No build or dependencies are needed
to load the extension. Toolbar icons derive from `public/ixl-league-180.png`.

## Live status endpoint

`GET /api/live-status` is a Vercel Node function using the existing server-side
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` environment variables. It queries
only unfinished, non-deleted games belonging to non-deleted rivalries, excluding
future start times. It returns at most two games (enough to distinguish one from
multiple), with ID, matchup label, pause flag and a response timestamp. It never
returns keys, goal histories or full player records, and makes no writes. Existing
public read permissions apply; no database migration is needed.

Success responses have a 10-second shared cache. Errors have no cache. Clicking
uses a fresh query string to avoid the shared cached answer. The extension rejects
malformed responses and responses older than 90 seconds. On an unavailable feed,
it clears the badge rather than pretending a game is still live.

Chrome alarms schedule checks every 30 seconds; sleep or browser throttling can
delay them. Install/startup checks run immediately; alarms are restored if missing.
Each event fetches state afresh. A transient task queue prevents overlapping
requests from overwriting a newer result; no game state depends on the worker
remaining alive. No storage, notifications, tabs-reading or content-script
permissions are requested.

## Validation

`npx vitest run tests/extension` exercises the API and extension event handlers
using simulated Chrome APIs and network responses. The package script checks PNG
sizes and ZIP contents. These automated tests do not replace installing the ZIP
in Chrome for a real toolbar check. Do not create production games just to test
the badge. After deployment, check the live endpoint and ZIP download too.

To release an update: increase manifest version, regenerate the ZIP, test and
push. Users replace files in the same installed folder and click Reload. An
unlisted Web Store distribution could provide automatic updates later.
