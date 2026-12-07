> Implementation amendment (Dec 6): user approved no-login friends-only comments. The updated design and ledger supersede anonymous Auth tasks below: browser capability tokens, private server hashes, no Auth setting changes. Localhost stays browser-local; cloud migration is verified in isolated Postgres and is not live.

# Game comments implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task after the proposed design is approved. This is a planning artifact, not authorization to change the live database.

**Goal:** Give spectators and the scorer one live conversation per game, retained and usable on its finished report.

**Architecture:** Store comments separately from scoring state. A game-scoped controller reconciles paginated history and realtime invalidations, shared by inline and fullscreen views. Anonymous browser sessions own messages; the existing selected profile supplies their displayed attribution.

**Tech stack:** Existing React, TypeScript, Supabase JS, Postgres/RLS/RPC, Supabase Realtime, CSS, Vitest, and Testing Library. No new UI or messaging dependency is required.

**Spec:** `docs/superpowers/specs/2026-12-06-game-comments-design.md` — all defaults remain proposed until reviewed.

## Global constraints

- No new navigation tab; integrate into LiveWatch, Game, and TableScorer.
- Never put comments in `Game.goals`, `foos_load_state`, or the score mutation lock.
- No selected-profile-based edit/moderation authorization.
- Plain text, 1–500 Unicode code points, one flat chronology with quoted replies.
- Three-second minimum between new posts; at most 20 new posts/minute/session; retries do not consume extra quota.
- Combined edit/remove limit: 60/minute/session.
- Initial/latest and older history pages contain at most 50 items; changes pages contain at most 100 items.
- Display at most 200 history rows; preserve the visual anchor when evicting a distant page and keep Newer/Latest navigation available.
- Read-only browsing creates no anonymous account. Activation requires a shared-project authorization audit.
- Preserve game history through finishing; preserve drafts across comment presentation changes; no automatic post when connectivity returns.
- Do not post test messages into real league games. Use local or isolated fixtures.

## Review focus

1. A user switches game/profile while a send is in flight: original game/author remain fixed and no result leaks to the new thread. Tasks 2–3.
2. A socket drops during an edit or deletion of an older loaded comment: reconcile updates/tombstones using a committed sequence. Task 3.
3. A game ends/archives/discards while a post is submitted: one authoritative accepted message or a rejected send; never an orphan. Tasks 1 and 5.
4. The scorer opens native fullscreen on a phone with the keyboard: comments are visible in the fullscreen root without ghost taps or focus loss. Tasks 4–5.
5. Another app in the same Supabase project trusts all authenticated users: anonymous sign-in must not activate until that exposure is resolved. Task 1.

## Proposed file map

Create:
- `src/lib/gameComments.ts`: types, validation, ordered merge, cursor handling, local ownership-aware predicates.
- `src/lib/commentsClient.ts`: separate lazy persistent Supabase client/session setup.
- `src/lib/commentsRepository.ts`: API contract, Supabase and local-demo implementations.
- `src/lib/useGameComments.ts`: controller/provider, queries, realtime recovery, drafts and unread state.
- `src/components/GameComments.tsx`: list, rows, quoted replies, composer, presentation variants.
- `src/components/game-comments.css`: rail, narrow tabs, disclosure and fullscreen drawer.
- Matching `.test.ts`/`.test.tsx` files for those behavior units.
- A CLI-generated migration under `supabase/migrations/` named `foos_game_comments`; generate its timestamp during implementation.
- `supabase/game-comments-check.sql`: transactional permission, race, and lifecycle checks.

Modify:
- `src/pages/LiveWatch.tsx`, `src/pages/live-watch.css`: rail or Goals/Comments tabs.
- `src/pages/Game.tsx`: provider, inline scorer disclosure, final-report conversation/jump link, discard wording.
- `src/components/TableScorer.tsx` and its existing stylesheet: fullscreen trigger/drawer placement and inertness.
- Existing Game/LiveWatch/TableScorer test files: integration coverage.
- `supabase/README.md`, `src/content/changelog.ts`: operating contract and actual release entry.

## Contracts shared across tasks

```ts
type CommentCursor = { createdAt: string; id: string };
type GameComment = {
  id: string; gameId: string; ownerId: string | null;
  authorPlayerId: string; authorName: string;
  authorAppearance: PlayerAppearance | null;
  body: string | null; replyToId: string | null;
  createdAt: string; editedAt: string | null; deletedAt: string | null;
  revision: number; changeSeq: number;
  context: {
    phase: 'live' | 'postgame'; scoreA: number; scoreB: number;
    elapsedMs: number; gameRevision: number; lastGoalId: string | null;
  };
};
type CommentPage = {
  items: GameComment[]; earlier: CommentCursor | null;
  watermark: number; total: number;
};
type CommentChanges = {
  items: GameComment[]; nextSequence: number; hasMore: boolean; total: number;
};
type SendComment = {
  id: string; gameId: string; authorPlayerId: string;
  body: string; replyToId: string | null;
};
interface CommentsRepository {
  load(gameId: string, before?: CommentCursor): Promise<CommentPage>;
  changes(gameId: string, afterSequence: number): Promise<CommentChanges>;
  send(input: SendComment): Promise<GameComment>;
  edit(id: string, expectedRevision: number, body: string): Promise<GameComment>;
  remove(id: string, expectedRevision: number): Promise<GameComment>;
  subscribe(gameId: string, onInvalidate: () => void,
    onStatus: (status: 'connected' | 'reconnecting') => void): () => void;
}
```

Ownership fields and context are returned by the server, never accepted in SendComment. Reply previews outside the current page are loaded with a bounded same-game `foos_get_comment_references` RPC; this avoids loading an entire conversation to quote one earlier message. A deleted reference returns only tombstone metadata.

### Task 1: Storage, ownership, and access prerequisites

- [ ] Audit the shared project's current authenticated-role access and confirm anonymous sign-in can be enabled without exposing another app. Record the decision; do not switch it on if unresolved.
- [ ] Generate the migration file through the installed Supabase CLI after checking its help/version. Build and test the schema in an isolated database first.
- [ ] Add `foos_game_comments`, private per-game sequence and per-owner rate-limit tables, RLS/read grants, explicit RPC grants, and cascade behavior specified in the design.
- [ ] Define API functions `foos_load_comments`, `foos_comment_changes`, `foos_get_comment_references`, `foos_send_comment`, `foos_edit_comment`, `foos_remove_comment`. Map snake_case rows to the typed contracts above in the repository.
- [ ] Add tests proving: session B cannot edit/remove session A's comment; selected player spoofing never grants ownership; direct writes and unauthenticated writes fail; cross-game replies fail; score context is server-derived; whitespace/501-code-point posts fail; 500-code-point emoji text succeeds; stale revision fails without overwriting; retries return one original row; reused ID/different payload fails.
- [ ] Test concurrent rate-limited writes and finish/archive/discard races. Reads and writes reject archived parents; restore reveals the original rows; purge/discard cascades; a comment never changes the game's scoring revision. Lock comment sequence/rate rows in a consistent order and use a documented read/row-lock strategy for game lifecycle races.
- [ ] Verify sequence reconciliation under simultaneous writes. Confirm anonymous accounts lose no unrelated constraints and only this table is added to the Realtime publication.
- [ ] Run transactional SQL checks and database advisors; require zero failing assertions and no newly introduced permission warnings. Commit the isolated-tested migration and checks, without applying to production yet.

### Task 2: Repository and isolated browser identity

- [ ] Write unit tests for `validateCommentBody(body: string): string`, `mergeCommentRows(existing, incoming): GameComment[]`, and stable chronological cursors. Validate code points on server and client consistently.
- [ ] Implement `commentsClient.ts` with its own auth storage key, lazy creation, one in-flight session creation per browser client, token refresh, and no changes to `createCloudRepository` or Presence.
- [ ] Implement CommentsRepository, errors with stable codes (`unavailable`, `session`, `rate_limit`, `conflict`, `not_found`, `forbidden`, `network`), and retry-after seconds where applicable.
- [ ] Implement local demo persistence in a separate namespaced storage key with storage events; cloud comments never fall back to local demo after a server error.
- [ ] Tests: lost acknowledgement retry, no auth created for read, identity failure preserves draft, author fixed across profile switch, storage failure explicitly fails ownership persistence, owner UUID never accepted from a caller, and no accidental scoring RPC calls.
- [ ] Run `npx vitest run src/lib/gameComments.test.ts src/lib/commentsRepository.test.ts` and require all tests passing.

### Task 3: One controller per game

- [ ] Implement `GameCommentsProvider({gameId, children})` and `useGameComments()` exposing rows, total, status, unread, history loading, send/edit/remove, reply state, draft, and mark-read action. Use the repository interface from Task 2.
- [ ] Subscribe first, then reconcile an atomic history/watermark snapshot. Fetch missed changes in sequence order, merge by ID/revision, ignore older revisions, and retain optimistic failed/pending messages separately.
- [ ] Add background repair every 30 seconds while visible, fallback polling every 8 seconds when disconnected, focus recovery, unmount cleanup, and stale-game response protection.
- [ ] Add tests for out-of-order/duplicate events, an edit and deletion missed while disconnected, more than 100 missed changes, concurrent history pagination, unloaded older-message edits, switching games mid-send, StrictMode remount, and one controller used by inline/fullscreen views.
- [ ] Unread tracks new committed messages, not one's own pending sends or edits. Reading earlier content does not auto-mark new arrivals read. Store last-read cursor per game/session locally.
- [ ] Run `npx vitest run src/lib/useGameComments.test.tsx`; require no leaked subscriptions/timers and all behavior assertions passing.

### Task 4: Conversation UI

- [ ] Implement GameComments variants `rail`, `inline`, and `drawer` using one controller. Reuse PlayerJersey/ProfilePicker, existing fonts, colors and focus styles.
- [ ] Add compact rows, inline quoted reply references, count/unread controls, author-only actions, revision-conflict messages, full-time separator, plain text composer, sending/retry states, and Load earlier.
- [ ] Implement bottom-follow threshold of 80px, scroll-anchor preservation, 44px targets, keyboard/IME rules, Escape/focus restoration, reduced-motion handling, and polite unread announcements.
- [ ] Test no HTML rendering, long names/tokens, empty/deleted/replied-to messages, author switch while pending, duplicate Send presses, missing profile, edit conflict, keyboard send vs newline, and focused text unaffected by score refresh.
- [ ] Run `npx vitest run src/components/GameComments.test.tsx` and inspect component fixtures at 360/390/1024/1440px before integration.

### Task 5: Watch, score, fullscreen, and final-report integration

- [ ] Mount a game-scoped provider on each relevant route. Match the design's 1180px **content-width** rail threshold, narrow Goals/Comments switch, scorer disclosure/unread badge, and final-report jump target.
- [ ] Pass the shared controller access into TableScorer's actual fullscreen root. Render a drawer inside that root and make covered controls inert. Avoid mounting a second composer when the drawer is open.
- [ ] Add integration tests: spectator sends → another spectator and scorer receive; goal save and comment send proceed independently; finish keeps conversation/draft; postgame reply stays in same thread; rematch starts empty; pause leaves comments available; discard confirmation mentions messages.
- [ ] Verify final pages and ended watch pages agree on the same thread and source game ID. Restore comments after backlog restore; hide them on archived targets.
- [ ] Run affected page/component tests, then one full `npm test` and `npm run build` after all edits are complete. Resolve actual failures before release.

### Task 6: Reviewable preview and release

- [ ] Exercise three independent browser sessions using isolated data, including two spectators and a fullscreen scorer. Inspect laptop/phone keyboard layouts and record counts/latencies. Target normal receipt within 2 seconds in the test environment; show connection degradation honestly when it cannot be met.
- [ ] Verify 500+ messages do not cause unbounded initial fetch/DOM growth. Keep a bounded active window with explicit paging and preserve anchors; collapsed panels keep lightweight subscription/unread state.
- [ ] Present the localhost UI for critique. Do not publish the comments feature merely because the prior Record book release was authorized.
- [ ] After release authorization: apply additive database changes, verify least-privilege behavior and session setup, then publish UI. Update the Changelog at that point.
- [ ] Production smoke checks use an agreed test fixture, never fabricated chat in a real league game. On failure disable the comment UI while keeping persistent rows and scoring intact; investigate before retrying.

## Completion criteria

A comment sent from one viewer appears for the scorer and other viewers, survives reload and game completion, remains editable only by its owning session, does not block scoring, and fits laptop/phone/fullscreen layouts without obscuring controls. No new tab, no identity claim beyond the selected profile, and no loss of thread history on finish.

## Implemented preview

Completed on `codex/game-comments`; production unchanged. See the design document’s Preview verification section for test and UI evidence. Production build passes. Shared database migration remains pending rollout.
