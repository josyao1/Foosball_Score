# Game comments — implementation design

Status: approved for localhost implementation. Cloud migration tested in isolated Postgres; production activation remains a separate rollout.

## Condensed handoff

- Production release `0a547bf` is live on December 6, 2026, Pacific time. Vercel deployment `dpl_8Nw11HpbkPhfF7ZStPZpvsj17yqX` is READY and the production domain serves the matching built assets.
- The release includes Record book, Scorigami inside League stats, reorganized navigation, live Elo stakes, goal animations, and Manage goals. It preserves remote Divisions updates through `4aded64`.
- Release verification: 760/761 tests passed in the full run; the remaining failure was an obsolete navigation-order expectation. After correcting that expectation, all 50 tests in its file passed. Production build passed. Prior laptop/phone book checks passed.
- Current request: plan comments during live spectating, visible to scorer and spectators, retained with the finished game. Approved for implementation with no login.

## Product intent

One durable conversation belongs to each game. Watching, scoring, and opening a finished game are different views of the same conversation; finishing the game never copies or migrates messages. Comments must not interfere with recording goals or become a new sidebar destination.

Approved defaults: selected-profile posting, browser-token ownership, replies as inline quotes, 500-character plain text, author editing/deletion, and continuing the conversation after full time.

## Existing code and constraints

- `src/pages/LiveWatch.tsx` has an arena containing the scoreboard, clock, and expandable Elo stakes, followed by a goal timeline. It also stays usable after a game ends.
- `src/pages/Game.tsx` renders the live scorer or the finished-game report. `src/components/TableScorer.tsx` has its own dialog and native fullscreen surface.
- `src/lib/store.tsx` refreshes the complete score state every eight seconds and uses one mutation lock. Comments must have their own repository and state so sending a message cannot block a goal or download every game's comments.
- `src/lib/useSpectatorCount.ts` uses ephemeral Supabase Presence. Presence is suitable for the viewer count, not message storage. Comment subscriptions must not count the scorer as a spectator or create duplicate presence.
- `src/lib/profile.ts` stores a selected player locally. It does not authenticate that player. Existing Supabase clients explicitly disable persistent auth; the comments client must be separate.
- `supabase/README.md` documents deliberately shared public game access and a project used by other applications. The scoring route is not an administrator identity.
- Finishing preserves the game ID; rematches create another ID. Goal corrections can replace goal rows, and completed-game deletion uses a recoverable backlog.

## Approaches considered

1. **Saved messages plus Supabase Realtime — recommended.** Persist each message in Postgres and deliver changes to the current game's subscribers. Supports history, ownership, reconnect recovery, and multiple viewers without changing score saving.
2. **Saved messages using polling only.** Simpler transport but comments feel delayed, especially during fast exchanges. Retain polling as a degraded-connection fallback.
3. **Broadcast-only chat.** Fast but does not provide reliable history or recovery. Rejected because preserving the conversation is a core requirement.

For ownership, use a cryptographically random 32-byte browser token persisted locally. The server hashes it with SHA256 and records only the fingerprint in comments. This establishes browser ownership, not a verified player. No Supabase Auth settings or accounts are involved. Full accounts would provide cross-device identity but require a separate account/linking experience. Never authorize edits by selected player name, player ID, route, or user-editable metadata.

## Visual integration

Use the existing cream background, brown text, fine rules, jersey artwork, and compact type. Label the feature **Comments**. Avoid a second oversized framed card, chat bubbles, neon colors, and long explanatory subtitles.

### Spectator, wide laptop

At a page-content width of at least 1180px, use a two-column arena/conversation layout: flexible scoreboard at least 780px wide and a 300–340px comments rail with a single vertical divider. Below that width, stack comments beneath the full-width arena; do not squeeze the scoreboard to preserve a side rail. This threshold applies to content width after the sidebar, not window width.

The rail has a compact heading/count, a bounded scroll region, and composer at the bottom. Cap its height at the smaller of 560px and viewport height minus the page header. A few comments should leave a short panel rather than a forced empty skyscraper. Keep the existing goal timeline below the arena. The Elo disclosure remains part of the arena, below its footer.

```text
LIVE SCOREBOARD                         COMMENTS · 8
                                        [jersey] chris       2:14
   josh          7–6        brooks       that bank was ridiculous
                                        7–6 · 3:42 played
   clock / goals / Elo disclosure        Reply              ···
                                        ------------------------
                                        [jersey] josh        2:15
                                        > chris: that bank…
                                        knew exactly what I was doing
                                        ------------------------
                                        Posting as josh  [Change]
                                        [Add a comment…    ] [Send]
```

The time near the author is the message's local display time using the app's Pacific formatting. The small score/elapsed tag is the game state recorded when sent. Only use sample copy in design documents, never seed it into production.

### Spectator, phone and narrow laptop

Keep the arena full width. Immediately underneath it use a compact underlined switch: **Goals | Comments · 8**. Default to Goals; remember a user's selection only for this game/tab. New messages add a small unread count, never force a tab change. Comments uses the same list and composer; on phones cap the list at `min(420px, 55dvh)` while leaving enough space for the keyboard. Keep the composer inside the panel rather than adding another fixed bar above the existing mobile navigation. Respect safe areas and 44px action targets.

When the composer receives focus, bring that control into view without repeatedly scrolling on each new message. Enter inserts a newline on mobile; the visible Send button submits. On desktop Enter sends, Shift+Enter inserts a newline, and IME composition must not submit.

### Scorer

Put **Comments · N** next to the spectator indicator or in the existing compact tool row. A new message produces a small unread dot/count, not a toast over the rung buttons. The normal scoring page opens a disclosure immediately below the scoring controls and Manage goals, above the goal feed. The scorer can read and reply without changing the scoring layout or pausing the game.

Fullscreen needs an explicit integration: opening Comments renders a drawer **inside the actual fullscreen surface** in TableScorer, not a body portal hidden behind native fullscreen. Use a compact modal inside that fullscreen surface, with a bounded conversation area on phones. While the drawer is open, the covered scorer controls are inert to prevent accidental goals. Closing restores focus to the Comments button. Opening/closing comments does not save, finish, or pause a game. Do not mount two independent comment stores or duplicate composers for the same fullscreen transition.

No automatic message preview, sound, push notification, or text animation on the scoring screen. The lightweight unread badge is always available, including fullscreen.

### Finished game

Add **Comments · N** to the finished result's existing action area as a jump link. Render the saved conversation after the goal timeline and before the report footer/rematch actions. Initially show the latest 50 messages in chronological order with Load earlier above. Do not fetch all comments on the global Games page merely to show counts.

Insert a thin **Full time · 10–8** divider between live and postgame messages. Keep postgame commenting open indefinitely while the game is active in history. Use the same thread on an ended `/watch/:id` page and `/game/:id`. Mark each message's live/postgame phase at send time; historical game corrections must not silently move or relabel the text people already posted. A reopened game, if later supported, can show a new phase separator without creating another thread.

## Message behavior

- Reading requires no profile or sign-in prompt. Posting uses the existing profile choice and jersey; show a clear **Posting as [name] · Change** line. If none is selected, show **Choose profile to comment** using the current picker.
- The comments provider initializes browser ownership without a login modal. If storage is unavailable, the panel explains that it cannot save ownership.
- Plain text only, 1–500 Unicode code points after trimming. Preserve line breaks, wrap long tokens, render through React text nodes. No HTML, markdown rendering, attachments, automatic embeds, or link previews for the first release.
- Reply creates a compact quoted reference above the composer. Replies stay in the main chronological stream; no nested-column layout. The quote is resolved from the referenced message, not a copied body that would survive deletion. Deleted references display **Comment removed**.
- Authors can edit their own message on the same browser session; show **Edited** without moving it in the chronology. Delete requires confirmation and leaves a content-free tombstone to preserve replies. Editing author, game, creation time, reply target, or match context is not permitted.
- Switching the profile picker does not rewrite old messages or transfer ownership. On a shared scoring device, anyone using that same browser session can manage its messages; this is device ownership, not person-level security. Clearing browser storage or using a different device loses that ownership. These are the costs of avoiding accounts.
- Display current jersey artwork by player ID, with a name and appearance snapshot as fallback. Store the author name at send time to preserve attribution through renames; current-profile linking can remain available.
- Comments panels open with a restrained 140ms reveal and honor reduced motion. Individual messages appear immediately, avoiding animation during scoring.
- Auto-scroll only when within 80px of the bottom or after the user sends. If reading earlier messages, hold position and show **3 new comments ↓**. Loading earlier preserves the current visual anchor.
- Unread counts are local to this browser and game. Mark read only when the panel is visible, the document is foregrounded, and the latest content has been reached. Do not announce every arriving message to a screen reader while the scorer is entering goals; announce a count politely.
- Offline/failed sends remain visibly pending or failed with Retry and Remove. Do not silently queue and later post text under a changed identity. Retry uses the original message ID and original selected author; allow cancellation before changing author.

## Data and authorization

Add `foos_game_comments`, separate from games/goals and from `foos_load_state`:

| Field | Rule |
|---|---|
| `id uuid` | Client-generated idempotency key; primary key. |
| `game_id uuid` | Required game FK; permanent game purge cascades. |
| `owner_id text` | SHA256 fingerprint derived from the browser token in the database; never accept a caller-supplied owner fingerprint. Clearing the token loses edit rights. |
| `author_player_id uuid` | Existing selected player; display association, not proof of identity. |
| `author_name text`, `author_appearance jsonb` | Validated server-side snapshot from the player registry. |
| `body text` | Validated plain text; null when removed. |
| `reply_to_id uuid null` | Existing comment in this game; retained tombstone for deletion. |
| `created_at`, `edited_at`, `deleted_at` | Server timestamps; created_at immutable. |
| `revision integer` | Starts at 1; edit/remove require expected revision. |
| `phase`, `score_a`, `score_b`, `elapsed_ms`, `game_revision` | Server snapshot of the game when first inserted. |
| `last_goal_id uuid null` | Optional contextual reference, no cascading goal FK. |
| `change_seq bigint` | Monotonic per-game sequence for insert/edit/remove reconciliation. |

Index `(game_id, created_at, id)` for history and `(game_id, change_seq)` for incremental sync. A private per-game sequence row is locked/incremented by comment writes; this orders committed changes without depending on timestamps or global sequence allocation races. A per-owner rate-limit row serializes concurrent submissions. Never increment the scoring game revision. Brief parent/game SHARE locks prevent archive or purge racing with a write; lock order matches parent-first scoring operations.

Enable RLS. Reads require an existing, non-deleted game and non-deleted rivalry, matching the app's current public-reading model. Grant only the required read columns; no email, token, IP address, or secret appears in messages. Posting uses the browser capability token; possession of the publishable/anon API key or a public owner fingerprint does not grant edit/delete ownership. Names remain unverified, matching the friends-only profile picker.

Use narrowly scoped RPCs for create/edit/remove and history loading. Direct table writes are denied. If privileged functions are necessary, keep implementations in a non-exposed `foos_comments_private` schema behind explicit wrappers, revoke PUBLIC execution, set a fixed empty search path, qualify every object, derive and check the browser-token fingerprint explicitly, and grant only intended roles. Public wrapper functions remain SECURITY INVOKER. Private functions validate ownership, game visibility, reply/game consistency, immutable fields, rate limits, and revisions themselves. Do not assume route checks or generic `authenticated` policies are enough.

Create RPC retry semantics: if ID already exists, return it only to the same owner and only when its original immutable creation payload matches. Otherwise fail. Rate limits apply only to a genuinely new insert, not idempotent acknowledgement recovery. At most one new comment per 3 seconds and 20 per minute per session; return retry-after seconds. Limit combined edit/remove mutations to 60 per minute per session. These limits reduce accidental floods but are not proof against deliberate creation of new sessions.

Scorer status does **not** grant moderation rights. Initial controls are author edit/delete; league operators can remove abusive messages through the database's admin tools. A future moderator UI must use verified accounts and a server-managed role. Broad public promotion would need an identity/abuse review; browser tokens are not designed to prevent deliberate impersonation or token rotation. Existing game permissions remain unchanged.

The user explicitly chose a friends-only, no-login experience. No project-wide Auth feature is enabled. Localhost always uses separate local comments storage; production uses the cloud repository after additive migration rollout.

## Synchronization and lifecycle

`GameCommentsProvider` owns one controller per visible game and shares it between inline/fullscreen surfaces. A separate comments client disables Auth persistence, matching the score client's public-access model. It neither changes the score repository settings nor creates an account. A browser token is initialized for comment ownership; only its fingerprint is public.

Subscribe to this game's comment INSERT/UPDATE events, then reconcile a server snapshot. Treat events as invalidation signals and fetch changes by `change_seq`, rather than trusting arrival order or stale row payloads. On reconnect/focus, fetch all changes after the last acknowledged sequence, paginated until caught up. Snapshot includes a sequence watermark. Initial history fetch includes the latest 50 and its matching watermark in one database snapshot; load earlier with a stable `(created_at,id)` cursor. An edit to an unloaded older comment must not add it to the visible window; it will appear when that page is fetched. Removed rows remain tombstones, so no unfilterable realtime DELETE reliance is necessary.

Coalesce event bursts, unsubscribe on game changes/unmount, and ignore late responses using the requested game ID/generation. While visible, reconcile every 30 seconds as repair even when connected; if realtime is unavailable, use 8-second polling and a small Reconnecting label. Hidden tabs stop polling and reconcile on focus. Realtime is the fast path; the database is authoritative.

Retain at most 200 displayed rows at once, in 50-message pages. When browsing further back, drop the furthest newer page and keep an explicit Newer/Latest control; when following live, drop the oldest page. Preserve the visible anchor. Reply-reference data is a separate bounded cache and is refreshed when changes touch a referenced comment, even if that comment is outside the current history window.

Match score/clock context is a snapshot, not a promise that the final report will keep that score after corrections. Compute it from the database using the app's own-goal crediting and pause-time rules. Label its tooltip **Score when posted**. Do not mutate comments when a goal is reassigned/deleted. A contextual goal link is available only if that goal still exists in the final timeline.

Archiving a game/rivalry hides the thread and rejects new writes; restore makes it visible again. Permanent purge cascades comments and thread sequence metadata. Discarding an unfinished game also discards its conversation and must mention that consequence in the existing confirmation. A local-browser demo uses a separate local comments repository with storage-event synchronization and clearly retains its existing local-only status; demo text must never sync into production.

## Verification and rollout

Meaningful tests cover ownership, immutable attribution, cross-game replies, malformed text, rate limits under concurrent posts, idempotent lost acknowledgements, revision conflicts, pagination with equal timestamps, out-of-order realtime, missed edits/deletes on reconnect, deleted/restored parents, rematches, and comments arriving during a goal save. Repeated send failures cannot disable scoring.

Visually test two independent spectator sessions plus a scorer: 1440px laptop, 1024px laptop/tablet, 390px and 360px phone, phone keyboard, native fullscreen, reduced motion, long names/text, empty history, 500+ comments, and finish/rematch transitions. Verify no duplicate Presence count, no focus theft, no forced auto-scroll, no overlay over active rung targets, and retained draft across inline/fullscreen transitions.

Roll out additive storage/RPCs first, verify RPC permissions and browser ownership, then the UI. Old score clients must continue working. Missing comment schema/session issues disable comments locally with an inline unavailable state while scoring and watching remain usable. Add a concise Changelog entry only when the comments feature actually ships.

## Sources checked

Builder review completed: no consequential unanswered questions before implementation planning. The later no-login user clarification supersedes the anonymous-auth proposal. Browser-token ownership and a local-only preview are the recorded implementation rulings.

- Existing repository files above; production baseline verified December 6, 2026.
- [Supabase anonymous sign-ins](https://supabase.com/docs/guides/auth/auth-anonymous): session ownership without an account form, device/storage limitations, authenticated-role implications, and sign-up abuse controls.
- [Supabase Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes): publication, grants/RLS, filtered subscriptions, and reconnect considerations.
- [Supabase changelog](https://supabase.com/changelog.md): scanned relevant current changes; no SDK upgrade is proposed for this feature.

## Preview verification — December 6

- Full application suite: 773 tests across 126 files passed with two workers. An unrestricted parallel run timed out in unrelated existing layout/flow tests; limiting worker concurrency resolved those failures.
- SQL fixture checks passed in isolated local Postgres, including own-goal crediting and paused clock snapshots. The test database was stopped afterward. No live migration was applied.
- Browser checks: saved-game posting, editing and quoted replies at 390px; live scorer → fullscreen → spectator thread; profile selection inside fullscreen; spectator rail at 1440px and no horizontal overflow at 360px.
- Fresh independent code review: stale editor revisions, stale off-page quotes, bounded reference caching, and retry target consistency addressed. Regression tests cover lost acknowledgement retries, offline repair, stale editing, deleted quote refresh, and more than 200 distinct reply parents.
- Preview limitation: local messages are shared only between tabs on the same browser/origin, not across devices. Production Realtime still needs deployment-environment verification after the additive migration is applied.
