import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createCloudCommentsRepository, createLocalCommentsRepository } from './commentsRepository';
import { commentToken, ownerFingerprint, mergeCommentRows, commentOrder, validateCommentBody,
  type CommentsRepository, type GameComment, type CommentCursor, type SendComment } from './gameComments';
import { cloudConfigured } from './supabase';
import type { Game, Player, Rivalry } from './types';

function useController(game: Game, rivalry: Rivalry, players: Player[], provided?: CommentsRepository) {
  const source = useRef({ game, rivalry, players });
  source.current = { game, rivalry, players };
  const [repo, setRepo] = useState<CommentsRepository | null>(provided ?? null);
  const [owner, setOwner] = useState('');
  const [rows, setRows] = useState<GameComment[]>([]);
  const [references, setReferences] = useState<GameComment[]>([]);
  const [referenceEpoch,setReferenceEpoch] = useState(0);
  const rowsRef = useRef<GameComment[]>([]);
  const [total, setTotal] = useState(0), [earlier, setEarlier] = useState<CommentCursor | null>(null);
  const [latest, setLatest] = useState(true), latestRef = useRef(true);
  const sequence = useRef(0), ready = useRef(false), mounted = useRef(true);
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [syncError, setSyncError] = useState(''), [status, setStatus] = useState('connected');
  const [draft, setDraft] = useState(''), [reply, setReply] = useState<GameComment | null>(null);
  const [pending, setPending] = useState<SendComment | null>(null), [sending, setSending] = useState(false);
  const sendLock = useRef(false), [lastRead, setLastRead] = useState<string | null>(null);
  const readKey = `tabletalk.comments.read:${game.id}`;
  // History loads and reconciliation share a queue: a stale snapshot can never
  // overwrite a newer change cursor, including while the user pages backwards.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  function serial<T>(work: () => Promise<T>): Promise<T> {
    const next = queue.current.then(work, work);
    queue.current = next.catch(() => {});
    return next;
  }
  function commit(next: GameComment[]) { rowsRef.current = next; setRows(next); }
  function merge(incoming: GameComment[]) {
    const old = rowsRef.current;
    const eligible = incoming.filter(r => old.some(o => o.id === r.id)
      || (latestRef.current && (!old.length || commentOrder(r, old[0]) >= 0)));
    const next = mergeCommentRows(old, eligible);
    if (latestRef.current && next.length > 200) {
      const first = next.at(-200)!;
      setEarlier({ createdAt: first.createdAt, id: first.id });
    }
    commit(latestRef.current ? next.slice(-200) : next.slice(0, 200));
    setReferences(oldRefs => mergeCommentRows(oldRefs, incoming.filter(r => oldRefs.some(o => o.id === r.id))));
    setReply(oldReply => oldReply ? incoming.find(r => r.id === oldReply.id && r.revision >= oldReply.revision) ?? oldReply : null);
  }
  useEffect(() => {
    mounted.current = true;
    try { setLastRead(localStorage.getItem(readKey)); } catch { /* Reading remains available without storage. */ }
    return () => { mounted.current = false; };
  }, [readKey]);
  useEffect(() => {
    let dead = false;
    void (async () => {
      try {
        const current = provided ?? (cloudConfigured && !import.meta.env.DEV
          ? createCloudCommentsRepository()
          : createLocalCommentsRepository(localStorage, await ownerFingerprint(commentToken()), (id, pid) => {
            const data = source.current;
            return { game: data.game.id === id ? data.game : undefined, rivalry: data.rivalry, player: data.players.find(p => p.id === pid) };
          }));
        const id = await current.ownerId();
        if (!dead) { setRepo(current); setOwner(id); }
      } catch {
        if (!dead) { setError('This browser cannot save comment ownership. Enable browser storage to comment.'); setLoading(false); }
      }
    })();
    return () => { dead = true; };
  }, [provided]);
  const load = async (before?: CommentCursor) => {
    if (!repo) return;
    setLoading(true);
    await serial(async () => {
      if (!mounted.current) return;
      try {
        const page = await repo.load(game.id, before);
        if (!mounted.current) return;
        if (before) {
          commit(mergeCommentRows(rowsRef.current, page.items).slice(0, 200));
          latestRef.current = false; setLatest(false);
        } else {
          commit(page.items); setReferences([]); setReferenceEpoch(n=>n+1); sequence.current = page.watermark; ready.current = true;
          latestRef.current = true; setLatest(true);
        }
        setEarlier(page.earlier); setTotal(page.total); setSyncError('');
      } catch (e) { if (mounted.current) setSyncError(e instanceof Error ? e.message : 'Could not load comments.'); }
      finally { if (mounted.current) setLoading(false); }
    });
  };
  useEffect(() => {
    if (!repo) return;
    let dead = false, queued = false, again = false, lastSync = 0, connected = true;
    const reconcile = () => {
      if (dead) return;
      if (queued) { again = true; return; }
      queued = true;
      void serial(async () => {
        if (dead) return;
        try {
          if (!ready.current) {
            const page = await repo.load(game.id);
            if (dead) return;
            commit(page.items); setEarlier(page.earlier); setTotal(page.total);
            sequence.current = page.watermark; ready.current = true;
          }
          let more = true;
          while (more && !dead) {
            const change = await repo.changes(game.id, sequence.current);
            if (dead) return;
            merge(change.items); setTotal(change.total);
            sequence.current = change.nextSequence; more = change.hasMore;
          }
          setSyncError(''); lastSync = Date.now();
        } catch (e) { if (!dead) setSyncError(e instanceof Error ? e.message : 'Could not refresh comments.'); }
        finally {
          queued = false;
          if (!dead) { setLoading(false); if (again) { again = false; reconcile(); } }
        }
      });
    };
    const stop = repo.subscribe(game.id, reconcile, state => {
      if (dead) return;
      connected = state === 'connected'; setStatus(state); if (connected) reconcile();
    });
    reconcile();
    const interval = window.setInterval(() => {
      if (!document.hidden && Date.now() - lastSync >= (connected ? 30000 : 8000)) reconcile();
    }, 8000);
    const focus = () => { if (!document.hidden) { setReferenceEpoch(n=>n+1); reconcile(); } };
    window.addEventListener('focus', focus); document.addEventListener('visibilitychange', focus);
    return () => {
      dead = true; ready.current = false; stop(); clearInterval(interval);
      window.removeEventListener('focus', focus); document.removeEventListener('visibilitychange', focus);
    };
  }, [repo, game.id]);
  // Cache only parents needed by the visible window (plus the selected reply).
  // Depending on IDs, not cache changes, prevents refetch/eviction loops.
  const referenceIds = [...new Set([...rows.map(r => r.replyToId), reply?.id]
    .filter((id): id is string => Boolean(id) && !rows.some(r => r.id === id)))].sort().join(',');
  useEffect(() => {
    if (!repo) return;
    let dead = false;
    const ids = referenceIds ? referenceIds.split(',') : [];
    if (!ids.length) { setReferences([]); return; }
    void (async () => {
      try {
        const found: GameComment[] = [];
        for (let i = 0; i < ids.length; i += 50) {
          found.push(...await repo.references(game.id, ids.slice(i, i + 50)));
          if (dead) return;
        }
        setReferences(old => mergeCommentRows(found, old.filter(r => ids.includes(r.id))));
        setReply(old => old ? found.find(r => r.id === old.id && r.revision >= old.revision) ?? old : null);
      } catch { /* A later refresh retries references; never spin on an absent parent. */ }
    })();
    return () => { dead = true; };
  }, [repo, game.id, referenceIds, referenceEpoch]);
  async function send(authorPlayerId: string) {
    if (!repo || sendLock.current) return;
    let body: string;
    try { body = validateCommentBody(pending?.body ?? draft); }
    catch (e) { setError((e as Error).message); return; }
    sendLock.current = true; setSending(true); setError('');
    const input = pending ?? { id: crypto.randomUUID(), gameId: game.id, authorPlayerId, body, replyToId: reply?.id ?? null };
    setPending(input);
    try {
      await repo.send(input);
      if (!mounted.current) return;
      setDraft(''); setReply(null); setPending(null); await load();
    } catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : 'Comment did not send. Retry when ready.'); }
    finally { sendLock.current = false; if (mounted.current) setSending(false); }
  }
  async function change(row: GameComment, body: string | null) {
    if (!repo) return;
    try {
      const updated = await (body === null ? repo.remove(row.id, row.revision) : repo.edit(row.id, row.revision, body));
      if (mounted.current) { merge([updated]); setError(''); }
    } catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : 'Could not change comment.'); throw e; }
  }
  const cursor = (row: GameComment) => `${row.createdAt}|${row.id}`;
  const unread = rows.filter(r => !r.deletedAt && r.ownerId !== owner && (!lastRead || cursor(r) > lastRead)).length;
  function markRead() {
    const last = rowsRef.current.at(-1);
    if (!last || !latestRef.current) return;
    const value = cursor(last); setLastRead(value);
    try { localStorage.setItem(readKey, value); } catch { /* Unread state is optional. */ }
  }
  return { game, players, rows, references, total, earlier, latest, loading, error: error || syncError, status, draft, setDraft,
    reply, setReply, pending, sending, send, change, owner, unread, markRead,
    clearPending: () => { setPending(null); setError(''); }, loadEarlier: () => earlier ? load(earlier) : Promise.resolve(),
    showLatest: () => load(), local: repo?.local ?? import.meta.env.DEV };
}
type Controller = ReturnType<typeof useController>;
const Context = createContext<Controller | null>(null);
export function GameCommentsProvider({ game, rivalry, players, repository, children }: {
  game: Game; rivalry: Rivalry; players: Player[]; repository?: CommentsRepository; children: ReactNode;
}) {
  const value = useController(game, rivalry, players, repository);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useGameComments() { const value = useContext(Context); if (!value) throw new Error('Comments provider missing'); return value; }
export function useOptionalGameComments() { return useContext(Context); }
