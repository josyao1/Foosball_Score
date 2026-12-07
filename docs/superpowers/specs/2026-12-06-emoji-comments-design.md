# Emoji comments and live echoes

Status: implemented for local review. Additive database migration verified in isolated PostgreSQL; production rollout pending.

## Product behavior

Add a compact emoji row immediately below the comment text box. Six recent/default emoji and a More button open a searchable picker. Buttons have 44px touch targets; images remain visually small. Clicking sends a standalone emoji as the chosen profile, without submitting or clearing a text draft or its reply target. No profile is selected automatically. Retain the existing profile chooser.

Emoji messages remain in the game's comment history with author jersey, name, time and score context. Render a 40px image, with a readable shortcode fallback. Support replies to and deletion of emoji messages; do not offer text editing of an emoji message. Ordinary text and replies retain their existing behavior. The picker may also be used after a game, but postgame messages produce no live effects.

For spectators and the scorer, each newly accepted live emoji produces a gentle echo at a safe edge of the scoreboard/scoring surface. Start with a 40px image, small author jersey/name, 90px upward travel, slight sideways drift, and 3 seconds total duration. One faint trailing copy provides the echo. No sound, flashing, confetti or obstruction of score controls. The overlay never receives pointer events. Keep it inside the active fullscreen/top-layer surface when needed.

Limit effects to three visible at once on laptop and two on phone. Queue at most three additional effects for at most five seconds; discard overflow visuals, never saved messages. Suppress effects while the tab is hidden, on history loads, reconnect catch-up, edits/deletes and navigation. Clear existing effects on game end or game change. Reduced-motion uses one stationary, static badge for two seconds, without a trail. Offer a locally remembered Live emoji effects toggle; disabling effects does not hide messages.

## Laptop layout

Prefer the screenshot's scoreboard-left/comments-right view. Current code requires 1180px of content width and a 780px scoreboard minimum. Start the revised container breakpoint at 960px, with a flexible scoreboard of at least 620px, comments 300–340px including its divider/padding, and a 20px gap. Scoreboard typography and internal spacing must respond to its own container, not the full viewport. The composer stays visible below a separately scrolling conversation rail.

Test 1280×720, 1366×768 and 1440×900 with expanded/collapsed navigation. Recover horizontal room by trimming spectator-page gutters before falling back to stacking. Do not override a user's saved sidebar preference. Smaller containers retain Goals/Comments tabs below the scoreboard; do not shrink controls to force columns. Preserve the draft, selected tab, scroll position and mounted conversation across breakpoint changes. Phone checks at 390×844 and 430×932, plus landscape and keyboard-open states.

## Storage dictionary

Use a database dictionary `foos_comment_emojis` with immutable ID, shortcode, accessible label, image path, static poster path, enabled flag and display order. Ship each image once under an immutable versioned static path on the site CDN. This avoids adding a storage service for the initial seven-image pack. Comment rows store only `kind: emoji`, its `emojiId`, and a server-generated `:shortcode:` body fallback. Normal messages default to `kind: text` and no emoji ID. Image bytes are not stored in message rows or broadcast through Realtime.

Assets are publicly readable, matching the existing public game/comment model; catalog writes are restricted to database administration and assets are changed only through a reviewed deployment. Do not put administrative credentials in the client. Use content-versioned object paths, retain retired assets and dictionary entries for old messages, and disable retired IDs for new sends. Never silently replace the artwork behind an old ID. Clients submit IDs only; the server resolves and validates them. The initial client catalog is bundled with the same IDs and paths as the database allowlist; changes must update both in one release. Load image files on demand. Reuse static posters in the picker/archive and animate the source image only in a live echo. Missing images display their shortcode without breaking layout.

Input from the user: named PNG/WebP/GIF files or a ZIP. Transparent originals are preferred. Import normalizes dimensions, generates static posters for animated files, records byte sizes and produces an asset manifest for review. Aim for 128–256px source dimensions. Do not depend on Slack authentication, Slack-hosted image URLs or a Slack integration. Start without a public upload/admin UI.

## Delivery and ownership

Reuse the existing comments repository, RPCs, Realtime invalidation and reconciliation. One durable accepted message drives both the history and live effect; no second broadcast service is needed. Existing browser-token ownership and chosen-profile identity remain unchanged. Shared text/emoji limits remain three seconds between messages and twenty messages per minute per browser owner.

Extend accepted-message handling explicitly. Do not derive effects from a component watching the rendered rows: paging, reconnects and edits would replay effects. Emit eligible new inserts before the controller's history-window filter. Sender acknowledgement updates the thread; only ordered server deltas can trigger effects. This avoids clock-skew and concurrent-refresh races; message UUIDs still deduplicate every effect. Retrying an accepted request must not produce a second effect. Never animate an unaccepted optimistic send.

Add server time to load/change responses and use it to assess freshness without trusting the device clock. New inserts must be live, undeleted, unedited initial revisions and at most eight seconds old. Baseline loads and catch-up after disconnect/hidden-tab intervals never animate. If a revision was edited before reconciliation, skipping its echo is preferable to replaying history. Preserve received messages and unread behavior regardless of visual eligibility.

Keep typed pending-send state separate from the text draft. While a send is pending or awaiting retry, prevent a different send from replacing its idempotency ID. Emoji retry uses the same immutable payload. Emoji success must not clear the text draft or its reply target. Replies to emoji display a static thumbnail/shortcode.

## Compatibility and rollout

Use an additive migration. Old clients continue displaying the generated shortcode; text RPC callers retain their existing shape and retry-hash behavior. Server mutations must reject editing an emoji into text while still allowing owner deletion. Tombstones hide both image and body. Catalog rows referenced by messages cannot be removed.

The initial catalog uses the seven supplied images (about 608 KiB total, at most 256px). Verify the migration in an isolated database, then local browser flows with two spectators and a scorer. Release order when authorized: additive database/catalog changes, then frontend with versioned assets. Keep older assets indefinitely. No production changes are part of this local review.

## Capacity observations, 2026-12-06

The local production build occupies about 1.5 MiB; public assets currently occupy about 60 KiB. The live application database measures 30,469,267 bytes (Postgres displays 29 MB); comment tables and their indexes total 155,648 bytes. These are size observations, not a complete quota or bandwidth audit. Vercel's billing endpoint returned costs_not_found; monthly Vercel consumption and plan were not confirmed.

An illustrative pack of 50 files averaging 100 KB is about 5 MB, stored once regardless of how many messages reference it. Actual animation sizes and monthly transfer must be measured after import. Supabase file storage, database size, Realtime use and Vercel traffic are separate limits.

References checked: https://vercel.com/docs/limits, https://supabase.com/docs/guides/storage/serving/downloads, https://supabase.com/docs/guides/platform/database-size, https://supabase.com/pricing.
