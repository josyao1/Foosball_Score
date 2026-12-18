import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SmilePlus, ArrowLeft, Check, ChevronDown, Ellipsis, Film, Link2, MessageCircle, Reply, Plus, Pencil, Pin, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../components/Dialog';
import { usePageState } from '../components/PageHistory';
import { gameHistory } from '../components/RecentGames';
import { forumInlines, type Inline } from '../lib/forumFormatting';
import { ForumFilm } from '../components/ForumFilm';
import { CommentEmoji } from '../components/CommentEmoji';
import { PostReactions, type ReactToPost } from '../components/PostReactions';
import { ForumComposer } from '../components/ForumComposer';
import { PlayerJersey } from '../components/PlayerJersey';
import { topics, type Details, type Topic, type Match, forumParts, forumRepository, withoutMessage, type Draft, type Post, type Thread } from '../lib/forum';
import { playerAppearance } from '../lib/playerAppearance';
import { canSelectProfile, selectedPlayer, useProfile } from '../lib/profile';
import { useForumVisit } from '../lib/forumUnread';
import { useStore } from '../lib/store';
import { dateFormatter, gameDate, shortTime } from '../lib/time';
import type { Player } from '../lib/types';
import './forum.css';

const pageSize = 15;
const shortDate = dateFormatter({month:'short',day:'numeric'});
const profilePath = (p:Player)=>'/players/'+encodeURIComponent(p.id);
const tint = (p:Player)=>({'--kit':playerAppearance(p).color} as CSSProperties);

function Byline({post,players}:{post:Post;players:Player[]}) {
  const player = players.find(p=>p.id===post.authorId);
  const today = gameDate(post.createdAt)===gameDate(Date.now());
  return <>
    {player && <Link className="forum-by" to={profilePath(player)}>
      <PlayerJersey name={player.name} decorative/>{player.name}
    </Link>}
    <time dateTime={post.createdAt} title={gameDate(post.createdAt)+' · '+shortTime(post.createdAt)}>
      {!today && <>{shortDate(post.createdAt)}<span className="forum-exact-time"> · </span></>}
      <span className={today?undefined:'forum-exact-time'}>{shortTime(post.createdAt)}</span>
      {post.editedAt && <span className="forum-edited" title={gameDate(post.editedAt)+' · '+shortTime(post.editedAt)}> · edited</span>}
    </time>
  </>;
}

function Text({body,players,preview,limit}:{body:string;players:Player[];preview?:boolean;limit?:number}) {
  function render(items:Inline[]):ReactNode {
    return items.map((item,i)=>{
      if (typeof item!=='string') {
        const Tag = item.mark==='**' ? 'strong' : item.mark==='*' ? 'em' : 'u';
        return <Tag key={i}>{render(item.children)}</Tag>;
      }
      return forumParts(item,players).map((part,j)=>{
        if (typeof part==='string') return part;
        if ('emote' in part) return <CommentEmoji key={j} id={part.emote} size={32}/>;
        const props = {className:'forum-tag',style:tint(part.player)};
        return preview ? <span key={j} {...props}>@{part.player.name}</span> :
          <Link key={j} {...props} to={profilePath(part.player)}>@{part.player.name}</Link>;
      });
    });
  }
  return <>{render(forumInlines(body,limit))}</>;
}

function CopyPostLink({id}:{id:string}) {
  const [result,setResult] = useState<'copied'|'manual'>();
  const url = new URL('/forum?post='+encodeURIComponent(id),window.location.origin).href;
  useEffect(()=>{
    if (result!=='copied') return;
    const timeout = window.setTimeout(()=>setResult(undefined),2200);
    return ()=>window.clearTimeout(timeout);
  },[result]);
  async function copy() {
    try { await navigator.clipboard.writeText(url); setResult('copied'); }
    catch { setResult('manual'); }
  }
  return <>
    <button type="button" className="forum-link" onClick={copy} aria-live="polite" title="Copy link to this post">
      {result==='copied' ? <><Check size={16}/> Copied</> : <><Link2 size={16}/> <span>Copy link</span></>}
    </button>
    {result==='manual' && <input className="forum-link-input" aria-label="Post link" readOnly value={url} autoFocus
      onFocus={event=>event.currentTarget.select()} onBlur={()=>setResult(undefined)}/>}
  </>;
}

function ForumPin({pinned,change}:{pinned:boolean;change?:()=>Promise<void>}) {
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  const label=pinned?'Unpin post':'Pin post';
  const content=<><Pin size={15} fill={pinned?'currentColor':'none'}/><span>{pinned?'Pinned':'Pin'}</span></>;
  if (!change) return pinned ? <span className="forum-pin is-pinned" title="Pinned">{content}</span> : null;
  async function toggle() {
    if (pending || !change) return;
    setPending(true);
    setError('');
    try { await change(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Couldn’t update the pin. Try again.'); }
    finally { setPending(false); }
  }
  return <>
    <button type="button" className={'forum-pin'+(pinned?' is-pinned':'')}
      aria-label={label} title={label} onClick={toggle} disabled={pending}>{content}</button>
    {error && <span className="forum-pin-error" role="alert">{error}</span>}
  </>;
}

function Discussion({thread,open,setOpen,react,isNew,players,author,send,matches,local,direct,changePin,remove}:{
  react:ReactToPost;open:boolean;setOpen:(value:boolean)=>void;
  thread:Thread;isNew:boolean;players:Player[];author?:Player;send:(draft:Draft)=>Promise<void>;matches:Match[];local:boolean;direct:boolean;
  changePin?:()=>Promise<void>;
  remove:(post:Post,root:boolean)=>void;
}) {
  const [reactionsOpen,setReactionsOpen]=useState(false);
  const [editing,setEditing] = useState<(Post & Details)|null>(null);
  const deleteButton = (post:Post)=>{
    if (!author || !(canEdit(post) || author.id===thread.moderatorId)) return null;
    const root=post.id===thread.id;
    const label=root?'Delete post':'Delete reply';
    return <button type="button" className="forum-delete" disabled={!!editing}
      title={label} aria-label={label} onClick={()=>remove(post,root)}><Trash2 size={15}/></button>;
  };
  const canEdit = (post:Post)=>!!author && (
    (author.id===post.authorId && (local || post.owned)) ||
    (post.id===thread.id && author.id===thread.moderatorId)
  );
  useEffect(()=>{setEditing(null);},[author?.id,thread.moderatorId]);
  const match = thread.gameId ? matches.find(m=>m.game.id===thread.gameId) : undefined;
  const editingRoot = editing?.id===thread.id;
  const [target,setTarget] = useState<Post|null>(null);
  const waiting=open && thread.replyCount!==undefined;
  const summary = !direct && (waiting || !open) && !editing && !target;
  const count = thread.replyCount??thread.replies.length;
  const mention = target && target.id!==thread.id ? players.find(p=>p.id===target.authorId)?.name : undefined;
  const owner = players.find(p=>p.id===thread.authorId);
  const long = thread.body.length>350 || thread.body.split('\n').length>6;
  const excerpt = [...thread.body].slice(0,300).join('').split('\n').slice(0,5).join('\n').trimEnd();
  useEffect(()=>{
    if (thread.removed) setTarget(null);
    if (editing && (editingRoot ? thread.removed : !thread.replies.some(r=>r.id===editing.id))) setEditing(null);
  },[thread,editing,editingRoot]);
  const card = useRef<HTMLElement>(null);
  function collapse() {
    setOpen(false);
    if (card.current && card.current.getBoundingClientRect().top<0) {
      card.current.scrollIntoView({block:'start'});
    }
  }
  const toggle = !direct && <button className="forum-toggle" type="button"
    aria-busy={waiting} aria-expanded={!summary} disabled={!!editing || !!target}
    aria-label={(waiting?'Cancel opening':summary?'Open':'Collapse')+' discussion · '+(thread.title || owner?.name || 'Post deleted')+
      ' · '+count+(count===1?' reply':' replies')}
    onClick={open?collapse:()=>setOpen(true)}>
    <MessageCircle size={15}/>{waiting?'…':count}<ChevronDown size={16}/>
  </button>;
  return <article ref={card} className={'forum-thread'+(summary?' is-summary':'')} style={owner && tint(owner)}>
    {thread.removed ? <div className="forum-actions forum-removed">
      <span>Post deleted</span>
      {toggle}
    </div> : <>
    <div className="forum-entry forum-author">
      <Byline post={thread} players={players}/>
      {isNew && <span className="forum-new">New</span>}
      <span className="forum-flair" data-topic={thread.topic}>{thread.topic??'Discussion'}</span>
      <ForumPin key={author?.id} pinned={!!thread.pinnedAt} change={summary?undefined:changePin}/>
      <button type="button" className="forum-react" aria-label="React to post" aria-haspopup="dialog"
        onClick={()=>setReactionsOpen(true)}><SmilePlus size={18}/></button>
      {toggle}
    </div>
    {summary ? <div className="forum-preview">
      {thread.title && <h2><Text body={thread.title} players={players} preview/></h2>}
      {thread.body && <p><Text body={thread.body} limit={excerpt.length} players={players} preview/></p>}
      {(thread.gameId || thread.clip || thread.hasClip) && <span><Film size={13}/>{thread.gameId?'Game attached':'Video clip'}</span>}
    </div> : editingRoot ? <ForumComposer author={author} players={players} editing={editing} matches={matches} moderatorId={thread.moderatorId}
      close={()=>setEditing(null)} send={send}/> : <>
    {thread.title && <h2><Text body={thread.title} players={players}/></h2>}
    {thread.body && <p className="forum-copy">
      <Text body={thread.body} players={players}/>
    </p>}
    <ForumFilm details={thread} match={match}/>
    <div className="forum-actions">
      <button type="button" onClick={()=>setTarget(thread)} aria-label={'Reply to '+(owner?.name??'post')}>
        <Reply size={16}/> Reply
      </button>
      {canEdit(thread) && <button type="button" disabled={!!editing} aria-label="Edit post" onClick={()=>setEditing(thread)}>
        <Pencil size={14}/> <span className="forum-edit-label">Edit</span>
      </button>}
      {deleteButton(thread)}
      <CopyPostLink id={thread.id}/>
    </div>
    </>}
    </>}
    {!thread.removed && !editingRoot && <PostReactions thread={thread} author={author} players={players}
      open={reactionsOpen} close={()=>setReactionsOpen(false)} react={react}/>}
    {!summary && (count>0 || target) && <div className="forum-chain">
      {thread.replies.map(post=>{
        const controls = <>
          {canEdit(post) && <button type="button" className="forum-edit-reply" aria-label="Edit reply"
            title="Edit reply" disabled={!!editing} onClick={()=>setEditing(post)}>
            <Pencil size={14}/>Edit
          </button>}
          {deleteButton(post)}
        </>;
        return <div key={post.id} className="forum-entry">
        <div className="forum-reply-byline"><Byline post={post} players={players}/></div>
        {editing?.id===post.id ?
          <ForumComposer author={author} players={players} editing={editing} threadId={thread.id}
            close={()=>setEditing(null)} send={send}/> : <>
        {(canEdit(post) || (author && author.id===thread.moderatorId)) &&
          <details className="forum-reply-options">
            <summary aria-label="Reply options"><Ellipsis size={17}/></summary>
            <div>{controls}</div>
          </details>}
        {!thread.removed && <button type="button" className="forum-reply" onClick={()=>setTarget(post)}
          aria-label={'Reply to '+(players.find(p=>p.id===post.authorId)?.name??'comment')}>
          <Reply size={15}/> <span>Reply</span>
        </button>}
        <p><Text body={post.body} players={players}/></p>
        </>}
      </div>;})}
      {target && <ForumComposer key={target.id} threadId={thread.id} author={author} players={players} mention={mention}
        send={send} close={()=>setTarget(null)}/>}
    </div>}
    {!direct && !summary && !target && !editing && (long || count>2) &&
      <button type="button" className="forum-fold" onClick={collapse}>Collapse <ChevronDown size={15}/></button>}
  </article>;
}

export function Forum() {
  const [search] = useSearchParams();
  const postId = search.get('post') ?? undefined;
  return <ForumFeed key={postId===undefined?'feed':'post-'+postId} postId={postId}/>;
}

function ForumFeed({postId}:{postId?:string}) {
  const direct = postId!==undefined;
  const {players,cloud,games,rivalries} = useStore();
  const [writing,setWriting] = useState(false);
  const [filter,setFilter] = usePageState<Topic|undefined>('topic',undefined);
  const [expanded,setExpanded] = usePageState<string[]>('expanded',[]);
  const openIds = cloud ? expanded : undefined;
  const showGames = writing || direct || expanded.length>0;
  const matches = useMemo(()=>showGames?gameHistory(games??[],rivalries??[],new Map()):[],[showGames,games,rivalries]);
  const roster = useMemo(()=>(players??[]).filter(canSelectProfile).sort((a,b)=>a.name.localeCompare(b.name)),[players]);
  const author = selectedPlayer(roster,useProfile());
  // Device-only previews use the local roster. Shared leagues issue grants server-side.
  const localModerator = cloud ? undefined : (selectedPlayer(roster,'josh') ?? selectedPlayer(roster,'joshua'))?.id;
  const repository = useMemo(()=>forumRepository(cloud,localModerator),[cloud,localModerator]);
  const [threads,setThreads] = useState<Thread[]>();
  const [limit,setLimit] = usePageState('forumLimit',pageSize);
  const visible = useMemo(()=>threads?.slice(0,limit),[threads,limit]);
  // A shared link doesn't mark the rest of the feed as read.
  const isNew = useForumVisit(cloud,author?.id,direct ? undefined : visible);
  const [failed,setFailed] = useState(false);
  const [loading,setLoading] = useState(false);
  const latest = useRef(0);
  const [pinVersion,setPinVersion] = useState(0);
  const [removal,setRemoval]=useState<{post:Post;root:boolean;actor:string}>();
  useEffect(()=>setRemoval(undefined),[author?.id]);

  const load = useCallback(async () => {
    const request = ++latest.current;
    setLoading(true);
    try {
      const result = await repository.load(limit+1,filter,postId,openIds);
      if (request!==latest.current) return;
      setThreads(result);
      setFailed(false);
    } catch {
      if (request===latest.current) setFailed(true);
    } finally {
      if (request===latest.current) setLoading(false);
    }
  },[repository,limit,filter,postId,openIds]);

  useEffect(()=>{
    void load();
    const refresh = ()=>{if (!document.hidden) void load();};
    const storage = (e:StorageEvent)=>{if(e.key===repository.key) refresh();};
    const timer = repository.local ? undefined : window.setInterval(refresh,30000);
    window.addEventListener('storage',storage);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{
      latest.current++;
      clearInterval(timer);
      window.removeEventListener('storage',storage);
      document.removeEventListener('visibilitychange',refresh);
    };
  },[load,repository,pinVersion]);

  async function send(draft:Draft) {
    await repository.post(draft);
    if (!draft.threadId && filter && draft.topic!==filter) {
      setFilter(undefined);
      setLimit(pageSize);
    } else await load();
  }

  return <>
    {removal && removal.actor===author?.id && <ConfirmDialog
      title={removal.root?'Delete post?':'Delete reply?'} danger confirm="Delete"
      description={removal.root?'The post will be removed for everyone. Existing replies will stay visible.':'This reply will be removed for everyone.'}
      onClose={()=>setRemoval(undefined)}
      onConfirm={async()=>{
        const {post,actor}=removal;
        await repository.remove(post.id,actor,post.revision??1);
        setThreads(before=>before && withoutMessage(before,post.id));
        await load();
      }}
    />}
    <div className="forum-page forum-compact">
    <div className="forum-heading">
      <h1>Forum</h1>
      {repository.local && <small>Saved on this device</small>}
      {direct ? <Link className="forum-back" to="/forum"><ArrowLeft size={16}/> All posts</Link> :
      <button className="button primary" aria-expanded={writing} onClick={()=>setWriting(true)} disabled={writing}>
        <Plus size={18}/> New post
      </button>}
    </div>
    {writing && <ForumComposer players={roster} author={author} matches={matches} initialTopic={filter}
        send={send} close={()=>setWriting(false)}/>}
    {!direct && !writing && <div className="forum-filters" role="group" aria-label="Filter posts">
      {[undefined,...topics].map(topic=><button key={topic??'all'} aria-pressed={filter===topic}
        onClick={()=>{setFilter(topic);setLimit(pageSize);}}>{topic??'All'}</button>)}
    </div>}
    {failed && <p role="alert">Couldn’t refresh discussions. <button className="text-button" onClick={load}>Retry</button></p>}
    {!threads && !failed && <p role="status">Loading discussions…</p>}
    {!writing && threads?.length===0 && <div className="forum-empty"><MessageCircle/> {direct?'This post is unavailable.':filter?'No posts here yet.':'Start the first discussion.'}</div>}
    <section className="forum-feed" aria-label="Discussions">
      {visible?.map(t=><Discussion key={t.id} direct={direct} isNew={!direct && isNew(t)} thread={t} matches={matches}
        react={async(actor,emoji,active)=>{await repository.react(t.id,actor,emoji,active);await load();}}
        open={expanded.includes(t.id)}
        setOpen={value=>setExpanded(ids=>value?[...ids,t.id]:ids.filter(id=>id!==t.id))}
        local={repository.local} author={author} players={roster} send={send}
        remove={(post,root)=>author && setRemoval({post,root,actor:author.id})}
        changePin={author && author.id===t.moderatorId && t.pinnedAt!==undefined ? async()=>{
          await repository.setPinned(t.id,author.id,!t.pinnedAt);
          setPinVersion(version=>version+1);
        } : undefined}/>)}
    </section>
    {threads && threads.length>limit && <button className="forum-more" disabled={loading}
      onClick={()=>setLimit(limit+pageSize)}>Older discussions</button>}
  </div></>;
}
