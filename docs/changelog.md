# Maintaining the Changelog

The public page lives at `/changelog`, last under League archive. Its content is in
`src/content/changelog.ts`; presentation lives in `src/pages/Changelog.tsx`.

## Editorial scope

Include new features and substantial redesigns that a returning player would
want to try. Use a short sentence-case title and one to three concrete bullets.
Give each major feature one entry. Fold smaller additions such as forum pinning
into the feature overview when useful, or omit them. Omit routine styling fixes, tests, internal maintenance,
small algorithm adjustments, and repeated revisions of the same feature.
A major calculation change affecting displayed records or rankings can get a
short bullet within its release. Do not invent version numbers.

## Adding a release

- Prepend an entry with a stable unique `id`, an ISO calendar `date` in Pacific
  time, a title, bullets, and the Git commit references supporting the claims.
- Use the production release date for new entries. Add notes with the release;
  preview-only features must not appear as already released.
- Optional `links` should lead to the relevant page or a maintained download.
- Keep entries newest first; same-day entries may be grouped by feature.
- Month navigation and the latest-update marker are generated automatically.
- Keep wording understandable to league members. Git references are for
  maintainers and are not displayed in the player-facing timeline.

## Historical provenance

The initial backfill was reviewed against `master` through `d5e4073`, verified
against GitHub on December 3, 2026. Dates are Pacific commit dates, not independently
verified deployment timestamps. Combined entries use the last day of the related
feature launch. The initial copy covers October 26–December 3, 2026.

The December 3 Compare release also introduces Elo explanations, hypothetical
rating stakes, and this Changelog. For an entry shipped in the same commit as its
feature, `commits` may remain empty: its introducing commit is the source reference.
