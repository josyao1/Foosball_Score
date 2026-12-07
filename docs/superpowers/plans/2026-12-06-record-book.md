# Record book implementation plan

**Goal:** A paged Record book plus interactive score distributions embedded in League stats.
**Architecture:** A pure record aggregation layer feeds a responsive book and details dialog. Existing score-chart interactions become a reusable section. Existing goal-edit and live-scoreboard work stays intact.
**Tech Stack:** React, TypeScript, CSS, Vitest.
**Spec:** ../specs/2026-12-06-record-book-design.md

## Constraints and review focus
- No new dependencies; retain theme, own-goal semantics, period conventions, tie choices and live updates.
- Validate DST/week boundaries, missing attribution, invalid/deleted games, ties, phone navigation and score-popover filtering.

## Tasks
- [ ] Extract score atlas with period input and separate all-time missing scores; preserve popup tests.
- [ ] Aggregate all record candidates with ties, prior best, dates and source games; test timing, weekly attribution and deleted games.
- [ ] Build responsive chapter spreads and record dialogs; test page/chapter navigation, empty records and source links.
- [ ] Replace navigation, redirect old URL, update related tests and internal links.
- [ ] Run relevant tests/build and browser review at laptop and phone widths. Leave localhost ready.
