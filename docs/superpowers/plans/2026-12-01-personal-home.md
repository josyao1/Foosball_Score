# Personal Home Implementation Plan

> Execute locally in this session using executing-plans; no parallel delegation needed.

**Goal:** A usable personal-first Clubhouse Home on localhost:5174.
**Architecture:** Reuse existing personal results, weekly feature and history. Add small Home-specific presentation components. Keep all mutations in existing game flows.
**Tech Stack:** React, TypeScript, CSS container queries, Vitest.
**Spec:** ../specs/2026-12-01-personal-home.md

## Constraints and review focus
- Local only, no Slack tests or browser automation.
- Personal and league scopes visibly separated; current shared player selection stays authoritative.
- Weekly boundaries use Pacific Monday, excluding future/deleted/live/orphaned games.
- Ties, no games, no selected player and unknown legacy scorers must not invent personal achievements.
- Narrow columns and long team names wrap; no forced heights or overflow.

## Tasks
- [x] Add three illustrated personal bests using existing passport records. Test record links, excluded histories, solo-side 1v2 eligibility and profile changes.
- [x] Add HomePersonalBests, HomeLeagueOverview and HomeWeeklyGame components. Reuse personal results and weekly result markup; remove Home recommendation carousel and popup.
- [x] Arrange Dashboard with personal area first and neutral league section below. Add real personal shortcuts and known-goal milestone progress to HomePersonal.
- [x] Update Dashboard integration tests for player changes, league filters, hidden weekly feature, future/live games and removed recommendation. Run related tests and production build.
- [x] Review responsive CSS and change scope, then start Vite on port 5174 and check HTTP response.

## Validation
- All 582 tests passed across 86 files. Production build passed; existing bundle-size advisory remains.
- Local Vite server on port 5174 returned HTTP 200. No browser inspection was used.
- CSS reviewed for intrinsic sizing, narrow-column wrapping, stacked phone order and distinct league scope.
- Changes remain local and uncommitted. No database or Slack operations.

## Personal bests and efficiency refinement

- Three illustrated personal bests replace the repeated recent-results panel; highest-rated game removed.
- Laptop columns stretch to equal heights. Mobile cards keep natural heights and a narrower illustration column.
- Goals per minute replaces Winning shots, using total personal solo-side goals / total active solo-side minutes. Team-side histories are completely excluded. Own goals and zero-time games are excluded; zero-goal solo games still count in time.
- Existing Pacific calendar week/month and division filters apply. Rates are rounded to two decimals for display and tied ranks.
- Local implementation only; no Slack messages or publishing.

## Height balance refinement

- Removed the automatic margin above personal shortcuts that collected all surplus height in one blank gap.
- Reduced record row padding, number sizing, illustration spacing and stopwatch size so the right card needs less height.
- Desktop columns still stretch equally, sharing any remaining difference across the left sections; mobile remains naturally stacked.
- Production build and whitespace validation pass. CSS-only refinement; no browser inspection.

## Release checks

- Added a connected weekly scorecard with compact mobile rows, jersey tint and win/loss bars.
- All 584 tests pass across 86 files with two test workers. The initial concurrent build/test run timed out in two tests; the complete lower-concurrency rerun passed.
- User authorized publishing Home and solo-side Goals per minute to master. Dynamic trends remain a proposal for a later iteration.
