# Hybrid Elo cutover: development preview and production checklist

This branch **does not modify the shared Supabase database** or production
`master` deployment. It implements a read-only historical calibration
snapshot followed by chronological, participant-only Elo updates.

## Algorithm

- Pre-cutover: preserve the legacy regularized Bradley–Terry Elo-scale fit,
  all three format modes, historical game impacts, histories and peaks.
- Cutover: use the exact frozen last pre-cutover rating as each player's
  starting Elo. No artificial calibration-week point movement.
- Post-cutover: standard Elo formula `K × weight × (actual - expected)`
  with **K = 32**, the original score-margin multiplier (1×–2×), and
  original format weights (1v1 = 1, 2v2 = 0.5, uneven = 0.25).
  Uneven games use the pair's mean plus 100 Elo. Split each side's zero-sum
  swing evenly across members.
- In 2v2 each side uses 70% of its lower rating and 30% of its higher rating.
  Blend the resulting Elo probability with the last three or fewer completed
  post-cutover meetings between these exact pairs. Use
  `(4 × probability + wins + 0.5 × draws) / (4 + meetings)`.
  Lookup uses player IDs regardless of side and lineup order. Record the
  outcome only after settlement. Live previews read the same history.
- Only players in the game change Elo. New players default to 1200.
- All, Solo, Team modes have distinct frozen starting ratings and independent
  post-cutover replay. Any player needs at least one 1v1 to enter a ranking.
- Correcting/deleting **post-cutover** games deterministically replays later
  post-cutover changes from the same frozen baseline.
- Correcting/deleting **pre-cutover** records does not change historical Elo
  ratings or their frozen impacts. Such edits require separate review if their
  win/loss metadata is expected to match the frozen historical snapshot.

## Development preview

The immutable snapshot is stored at `src/lib/eloCalibration.ts`.
The refreshed development snapshot contains **256 completed historical games**
through **2026-12-07T22:26:46.083Z** (2:26 PM Pacific), including Frank's
11–9 win and Drew's 10–7 rematch win.

The original 254-game calibration is retained, including a November 17
Josh–Andrew game (`9ac2011f-23af-4815-84d2-d73066defc66`) that was
subsequently permanently removed from the current Supabase game table.
Its outcome, participants, and margin weight were recovered from the
previously frozen Elo impact **for rating evidence only**. We did not
invent or recreate a match record or an exact final score in the database.
Replaying the 254 historical evidence items matched the original calibrated
ratings within 0.000000004 Elo before refitting the two new results.

The final snapshot was calculated using the unchanged legacy model at the
precise cutoff recorded in the source file.
It includes historical game IDs and timestamps, modes' raw ratings,
player-format records, all original game impact values, career peaks,
and compact historical rating trails.

The shared-cloud application switches to `hybridEloRatings` in
`src/lib/useElo.ts`. Local/offline demo data continues to use the old
rating model; the original `eloRatings` and `eloFit` remain intact as
the audit reference. The projections inspect `fit.model` so old standalone
tests still use old rules while live cloud pages settle with the hybrid rules.

All Elo visuals must source `useElo`: rankings, weekly movers, largest
swings, career trails, game result cards, compare and live/watch stakes.
`standardEloUpdate` is the **single** future settlement and projection
function. The historical explanation remains accurate on pre-cutover games.

## Production cutover checklist (do not skip)

1. Stop/coordinate concurrent game finishing, and agree on a concrete
   UTC cutoff after the last completed game (no incomplete games should
   be accidentally counted as historical).
2. **Regenerate the snapshot from current production data at the actual
   release cutoff**, not the static development-preview snapshot. Store it
   in source control with its game ID catalog and per-mode histories, peaks,
   impacts and baseline ratings.
3. Verify snapshot includes every completed eligible game through cutoff,
   that its per-mode ratings equal the original `eloRatings` run on the
   same data, and the snapshot's integrity test passes.
4. Run Elo, projection, live spectator, compare, game result, cloud
   integration and scoring regression tests. Confirm a previewed
   game payout exactly equals the settled payout.
5. Confirm all pages show the identical hybrid calculation, no indirect
   post-cutover movements, and no baseline jump in weekly movers.
6. Release using the exact reviewed commit to the actual production branch
   `master`; verify Vercel READY and the production alias. Do not
   accidentally ship the test-only branch or lagging `dev` ref.
7. Preserve this version of the snapshot for rollback. Rollback of the
   application code restores the old UI; any games played after cutover
   still exist in the database and are never deleted by the Elo switch.

**Snapshot lifecycle:** do not silently recalibrate on each refresh or new
opponent result. A production snapshot is a versioned checkpoint. Future
league-season resets or explicit recalibrations require a new checkpoint
and conscious approval.

**Development constraints:** the branch's snapshot references completed
games as of its export time; this is only a preview. Do not promote its
snapshot unchanged if any new game was recorded before the real release.
