# League History Implementation Plan

**Goal:** A responsive sports archive below Game history, automatically reconstructed from completed games.

**Approved design:** Newest-first timeline, substantial milestone typography, jerseys and scorelines for match stories, compact category/player filters. Group moments belonging to the same game. No shutout or streak-ended events. Include milestones every 4 table hours, 50 games, 500 goals; debuts; directional first 1v1 victories; first scorelines; first D2-over-D1 1v1; rivalry meetings at 25, 50, then every 50; broken league run/comeback/total-score records.

**Architecture:** Pure `leagueHistory(games, rivalries, now)` derives typed game-linked entries. Reuse participant, score, playing-time and highlight helpers. `LeagueHistory.tsx` renders and filters those entries. No database changes or writes; edits/deletions recalculate the archive.

**Constraints:** Use recorded completed games only. Exclude deleted/future/invalid games and invalid rivalries. Time uses final goal elapsed time once per game. Unknown team scorers stay unassigned. Divisions use current mappings until the app supports historical division membership. No release in this task; localhost review.

## Tasks
- [x] Test chronological backfill, threshold boundaries, reverse first wins, strict 1v1 upset, duplicate rivalry lineups, record ties, deletions and unknown scorers.
- [x] Implement `src/lib/leagueHistory.ts` and verify those tests.
- [x] Build `src/pages/LeagueHistory.tsx` and `league-history.css`; add route/navigation and update navigation regression expectations.
- [x] Verify category/player filtering, grouped game links, empty state, build, laptop and narrow phone layout.
- [x] Obtain a clean full-suite run before release.

## Review focus
Stable ordering for simultaneous games; thresholds crossed more than once in a game; canonical rivalry grouping across side flips; directional first wins excluding draws/teams; no invented goal scorer. Sidebar should fit compact laptop height with all 14 links.

## Preview verification
- Nine League History tests passed, including an early record-break regression found in independent review.
- Production build passed; existing bundle-size warning remains.
- Browser verified filters, pagination, empty state, 320/375px phone layouts and a 1280×640 laptop sidebar without navigation scrolling. No browser console errors.
- Initial full suite: 730/731 passed; existing winning-score flow failed, then passed alone. Concurrent build/suite rerun hit multiple timeouts. A lower-concurrency run still hit six existing App.flow failures and was stopped after prolonged execution. Full-suite release verification remains outstanding; no deployment performed.

## Release verification — December 4, 2026
- User approved rollout. Fresh full suite passed: 118 files, 731 tests. Earlier timing failures did not recur.
- Added the League History release to the public Changelog.
