import { useEffect, useState, type ReactNode, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { SmilePlus, Check, Ellipsis, Link2, Reply, Pencil, Pin, Trash2 } from 'lucide-react';
import { forumInlines, type Inline } from '../lib/forumFormatting';
import { ForumFilm } from './ForumFilm';
import { CommentEmoji } from './CommentEmoji';
import { PostReactions, type ReactToPost } from './PostReactions';
import { ForumComposer } from './ForumComposer';
import { PlayerJersey } from './PlayerJersey';
import { type Details, type Match, forumParts, type Draft, type Post, type Thread } from '../lib/forum';
import { playerAppearance } from '../lib/playerAppearance';
import { dateFormatter, gameDate, shortTime } from '../lib/time';
import type { Player } from '../lib/types';
import '../pages/forum.css';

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

export function Text({body,players,preview,limit}:{body:string;players:Player[];preview?:boolean;limit?:number}) {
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

export function Discussion({thread,react,players,author,send,matches,local,changePin,remove,replyMarker}:{
  replyMarker?:(post:Post)=>ReactNode;
  react:ReactToPost;
  thread:Thread;players:Player[];author?:Player;send:(draft:Draft)=>Promise<void>;matches:Match[];local:boolean;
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
  const mention = target && target.id!==thread.id ? players.find(p=>p.id===target.authorId)?.name : undefined;
  const owner = players.find(p=>p.id===thread.authorId);


  useEffect(()=>{
    if (thread.removed) setTarget(null);
    if (editing && (editingRoot ? thread.removed : !thread.replies.some(r=>r.id===editing.id))) setEditing(null);
  },[thread,editing,editingRoot]);
  return <article className="forum-thread" style={owner && tint(owner)}>
    {thread.removed ? <div className="forum-actions forum-removed">
      <span>Post deleted</span>
    </div> : <>
    <div className="forum-entry forum-author">
      <Byline post={thread} players={players}/>
      <span className="forum-flair" data-topic={thread.topic}>{thread.topic??'Discussion'}</span>
      <ForumPin key={author?.id} pinned={!!thread.pinnedAt} change={changePin}/>
      <button type="button" className="forum-react" aria-label="React to post" aria-haspopup="dialog"
        onClick={()=>setReactionsOpen(true)}><SmilePlus size={18}/></button>
    </div>
    {editingRoot ? <ForumComposer author={author} players={players} editing={editing} matches={matches} moderatorId={thread.moderatorId}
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
    {(thread.replies.length>0 || target) && <div className="forum-chain">
      {thread.replies.map(post=>{
        const controls = <>
          {canEdit(post) && <button type="button" className="forum-edit-reply" aria-label="Edit reply"
            title="Edit reply" disabled={!!editing} onClick={()=>setEditing(post)}>
            <Pencil size={14}/>Edit
          </button>}
          {deleteButton(post)}
        </>;
        return <div key={post.id} className="forum-entry">
        <div className="forum-reply-byline"><Byline post={post} players={players}/>{replyMarker?.(post)}</div>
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
  </article>;
}
