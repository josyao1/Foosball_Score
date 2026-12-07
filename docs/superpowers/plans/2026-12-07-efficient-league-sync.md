# Efficient league sync implementation plan

Goal: Reduce Supabase egress and needless writes while retaining live scoring, comments, and historical corrections.

Approved approach: Initial device-cached snapshot, cheap unchanged checks, changed-game downloads, slower idle polling, and immediate resume checks. Keep optimistic revision validation and existing public read permissions. No paid upgrades or unrelated-app changes.

Architecture: Transaction-deduplicated per-game/catalog version tokens. A stable read RPC compares a manifest; unchanged reads return a tiny cursor, changed reads return only affected games and catalog when needed. Active-ID manifests remove deleted/archived games and restore them correctly. Tokens are compared for equality, never ordered, avoiding commit-order gaps. Browser cache is scoped to backend URL, versioned, optional, and revalidated before use. No metadata polling reads historical goal rows.

Alternatives: Merely increasing the old timer reduces responsiveness and still downloads all history. A shared server cache can help cold loads later, but adds invalidation and another failure path; use incremental device caching first.

- [x] Add failing client sync tests: unchanged, changed/deleted/restored games, catalog changes, corrupt cache, failed request, concurrent refresh.
- [x] Implement sync/cache adapter and RPC migration; exercise SQL on disposable Postgres, including legacy/direct goal writes and rollback.
- [x] Replace delete/reinsert goal saves with validated differential writes; test duplicate IDs, cross-game IDs, attribution, undo/edit, stale revisions and Slack compatibility.
- [x] Add adaptive nonoverlapping refresh with hidden/offline suspension and error backoff. Keep live-game 8-second updates; idle checks 60 seconds; active-game banner checks 15 seconds.
- [x] Default development to local data, with explicit cloud opt-in. Inspect comment/presence lifecycles and scheduler without altering other apps.
- [ ] Run full tests/build, fresh review, migrate and measure initial/unchanged/delta responses, deploy and verify production. (Tests, build, review and migration complete; deployment verification pending.)

Review focus: Deletes/restores, direct corrections without revision bump, stale concurrent reads after writes, unavailable browser storage, and interrupted/failed requests. No dropping games/goals or resetting database statistics.

Ledger: Baseline league state 1,723,757 bytes uncompressed. Old polling 8 seconds and three queries per cycle. Live save RPCs delete all goals then reinsert all. Supabase counters sampled without reset; cron includes one foosball job every minute and unrelated daily/hourly cleanup. Host I/O attribution is not established by query counters alone.

Usage comparison baseline (user supplied): 6.379 GB cycle egress / 5 GB free quota; Dec 7 screenshot shows PostgREST 914.744 MB (99.7%), Realtime 2.797 MB (0.3%), Auth 12.015 KB, Functions 255 bytes. User says last week was predominantly PostgREST and expects comparable activity this week. Compare daily/weekly PostgREST totals after rollout, not a potentially reset organization-cycle total after Pro upgrade. Track games completed and approximate active-tab hours where available. No scheduled monitor has been created.

Review ledger: Fixed pre-write polling being reused by mutation reloads using a fresh-after-write path (including rivalry creation recovery). Fixed concurrent cross-game goal ID collisions on the actual UPSERT conflict branch; a two-connection local test verified rejection and full rollback. Fixed Strict Mode replay in backlog refresh and synchronous initialization errors trapping the refresh promise. Existing cross-tab edit/finish tests remain part of the full suite.

Production database measurement: Dec 7, 2026 at 00:55 Pacific (08:55 UTC), 247 active games. Old full state 1,723,757 bytes; new cold snapshot 1,736,710 bytes; unchanged response 65 bytes; sampled single-game delta 14,376 bytes. These are uncompressed JSON response sizes, not billed network usage. The sample delta includes the active-ID manifest; its size varies with the changed game. Cold devices still need one full snapshot. New version metadata is read-only to clients with RLS enabled. Foosball fallback outbox sweep changed from every minute to every five minutes; immediate wake remains.

Validation: 134 test files / 822 tests passed with two workers; production build passed. Default highly parallel suite hit wall-clock timeouts in app-flow tests; isolated flow suite (54 tests) and reduced-concurrency full run passed. SQL checks cover delta reads, direct corrections, permissions, differential inserts/deletes, duplicate IDs, concurrent cross-game collisions, pause/resume, archives and existing Slack behavior.
