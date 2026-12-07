import {useEffect,useRef,useState,type ReactNode} from 'react';
import {MessageCircle,Send,CornerUpLeft,ChevronDown,ArrowDown,X} from 'lucide-react';
import {useGameComments,useOptionalGameComments} from '../lib/useGameComments';
import {useProfile,openProfilePicker} from '../lib/profile';
import {score,clock} from '../lib/stats';
import type {GameComment} from '../lib/gameComments';
import {PlayerJersey} from './PlayerJersey';
import {Dialog} from './Dialog';
import './game-comments.css';

const time=(value:string)=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'numeric',minute:'2-digit'}).format(new Date(value));
function CommentRow({row}:{row:GameComment}){
 const c=useGameComments(),[editing,setEditing]=useState(false),[text,setText]=useState(row.body??''),[removing,setRemoving]=useState(false),[busy,setBusy]=useState(false),[editRevision,setEditRevision]=useState(row.revision),[deleteRevision,setDeleteRevision]=useState(row.revision);
 const reference=[...c.rows,...c.references].find(r=>r.id===row.replyToId);
 async function save(body:string|null){setBusy(true);try{await c.change({...row,revision:body===null?deleteRevision:editRevision},body);setEditing(false);setRemoving(false);}catch{}finally{setBusy(false);}}
 return <article className={`game-comment${row.deletedAt?' is-removed':''}`} id={`comment-${row.id}`}>
  <PlayerJersey name={row.authorName} appearance={c.players.find(p=>p.id===row.authorPlayerId)?.appearance??row.authorAppearance??undefined} decorative/>
  <div className="comment-content"><header><strong>{row.authorName}</strong><time dateTime={row.createdAt} title={new Date(row.createdAt).toLocaleString('en-US',{timeZone:'America/Los_Angeles'})}>{time(row.createdAt)}</time></header>
   {row.replyToId&&<blockquote><CornerUpLeft size={12}/><span>{reference&&!reference.deletedAt?<><b>{reference.authorName}</b> {reference.body}</>:reference?'Comment removed':'Earlier comment'}</span></blockquote>}
   {editing&&!row.deletedAt?<div className="comment-edit"><textarea aria-label="Edit comment text" value={text} onChange={e=>setText(e.target.value)} disabled={busy}/><button disabled={busy||!text.trim()} onClick={()=>void save(text)}>Save</button><button disabled={busy} onClick={()=>setEditing(false)}>Cancel</button></div>:<p>{row.deletedAt?'Comment removed':row.body}</p>}
   {!row.deletedAt&&<><div className="comment-context" title="Score when posted">{row.context.phase==='postgame'?'After full time':`${row.context.scoreA}–${row.context.scoreB} · ${clock(row.context.elapsedMs)} played`}{row.editedAt&&<span> · Edited</span>}</div>
    <div className="comment-actions"><button disabled={Boolean(c.pending)} onClick={()=>c.setReply(row)}><CornerUpLeft size={12}/>Reply</button>{row.ownerId===c.owner&&<><button aria-label="Edit comment" onClick={()=>{setText(row.body??'');setEditRevision(row.revision);setEditing(true);}}>Edit</button><button aria-label="Delete comment" onClick={()=>{setDeleteRevision(row.revision);setRemoving(true);}}>Delete</button></>}</div>
    {removing&&<div className="comment-delete-confirm"><span>Remove this comment?</span><button disabled={busy} onClick={()=>void save(null)}>Remove</button><button disabled={busy} onClick={()=>setRemoving(false)}>Cancel</button></div>}
   </>}
  </div>
 </article>;
}
export function GameComments({archive=false}:{archive?:boolean}){
 const c=useGameComments(),profile=useProfile(),player=c.players.find(p=>p.id===profile||p.name.toLowerCase()===profile);
 const visible=useRef(false), list=useRef<HTMLDivElement>(null),atBottom=useRef(true),previousIds=useRef(new Set<string>()),[newBelow,setNewBelow]=useState(0);
 const [fullTimeVisible,setFullTimeVisible]=useState(Boolean(c.game.ended_at));
 useEffect(()=>setFullTimeVisible(Boolean(c.game.ended_at)),[c.game.ended_at]);
 const current=useRef(c);current.current=c;
 useEffect(()=>{
  const el=list.current;if(!el||typeof IntersectionObserver==='undefined')return;
  const read=()=>{if(visible.current&&atBottom.current&&!document.hidden)current.current.markRead();};
  const observer=new IntersectionObserver(entries=>{visible.current=entries[0].isIntersecting;read();});
  observer.observe(el);document.addEventListener('visibilitychange',read);
  return ()=>{observer.disconnect();document.removeEventListener('visibilitychange',read);};
 },[]);
 useEffect(()=>{
  const el=list.current;if(!el)return;
  const added=c.rows.filter(r=>!previousIds.current.has(r.id)).length;previousIds.current=new Set(c.rows.map(r=>r.id));
  if(atBottom.current&&c.latest){el.scrollTop=el.scrollHeight;setNewBelow(0);if(!document.hidden&&visible.current)c.markRead();}
  else if(added)setNewBelow(n=>n+added);
 },[c.rows,c.latest]);
 const onScroll=()=>{const el=list.current;if(!el)return;atBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<80;if(atBottom.current&&c.latest){setNewBelow(0);if(!document.hidden&&visible.current)c.markRead();}};
 const finalScore=score(c.game.goals);
 const firstPostgame=c.rows.findIndex(r=>r.context.phase==='postgame');
 async function earlier(){const el=list.current,height=el?.scrollHeight??0,top=el?.scrollTop??0;atBottom.current=false;await c.loadEarlier();requestAnimationFrame(()=>{if(el)el.scrollTop=top+el.scrollHeight-height;});}
 async function send(){if(!player&&!c.pending)return;atBottom.current=true;await c.send(c.pending?.authorPlayerId??player!.id);}
 return <section className={`game-comments${archive?' comments-archive':''}`} id={archive?'game-comments':undefined} aria-label="Game comments">
  <header className="comments-heading"><h2><MessageCircle size={18}/>Comments <span>{c.total}</span></h2>{c.status==='reconnecting'&&<small>Reconnecting…</small>}</header>
  {c.local&&<div className="comments-preview">Local preview · saved on this browser</div>}
  <div className="comments-list" ref={list} onScroll={onScroll} tabIndex={0} aria-label="Conversation">
   {c.earlier&&<button className="comments-earlier" onClick={()=>void earlier()} disabled={c.loading}>Load earlier</button>}
   {!c.rows.length&&!c.loading&&!c.error&&<div className="comments-empty"><MessageCircle size={27}/><strong>{c.game.ended_at?'Keep the conversation going.':'Got something to say?'}</strong><span>Be the first to comment.</span></div>}
   {c.loading&&!c.rows.length&&<p className="comments-notice">Loading comments…</p>}
   {c.rows.map((row,i)=><div key={row.id}>{fullTimeVisible&&i===firstPostgame&&<div className="comments-fulltime">Full time · {finalScore.a}–{finalScore.b}</div>}<CommentRow row={row}/></div>)}
   {fullTimeVisible&&firstPostgame<0&&c.rows.length>0&&c.latest&&<div className="comments-fulltime">Full time · {finalScore.a}–{finalScore.b}</div>}
  </div>
  {(newBelow>0||!c.latest)&&<button className="comments-new" onClick={()=>{atBottom.current=true;setNewBelow(0);void c.showLatest();}}><ArrowDown size={13}/>{c.latest?`${newBelow} new comments`:'Back to latest'}</button>}
  <div className="comments-composer">
   {c.error&&<p role="alert" className="comments-error">{c.error}</p>}
   {c.reply&&<div className="comments-replying"><CornerUpLeft size={13}/><span>Replying to <b>{c.reply.authorName}</b><small>{c.reply.deletedAt?'Comment removed':c.reply.body}</small></span><button aria-label="Cancel reply" disabled={Boolean(c.pending)} onClick={()=>c.setReply(null)}><X size={14}/></button></div>}
   {player?<div className="comments-identity"><PlayerJersey name={player.name} decorative/><span>Posting as <b>{player.name}</b></span><button disabled={Boolean(c.pending)} onClick={openProfilePicker}>Change</button></div>:<button className="comments-choose" onClick={openProfilePicker}>Choose profile to comment</button>}
   <form onSubmit={e=>{e.preventDefault();void send();}}>
    <textarea aria-label="Add a comment" placeholder="Add a comment…" rows={2} value={c.draft} disabled={c.sending||Boolean(c.pending)} onChange={e=>c.setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&window.matchMedia('(pointer:fine)').matches){e.preventDefault();void send();}}}/>
    <button aria-label={c.pending&&!c.sending?'Retry comment':'Send comment'} type="submit" disabled={c.sending||(!player&&!c.pending)||!c.draft.trim()||[...c.draft.trim()].length>500}>{c.sending?'Sending…':c.pending?'Retry':<Send size={17}/>}</button>
   </form>
   <div className="comments-compose-footer">{c.pending&&!c.sending?<button onClick={c.clearPending}>Edit draft / cancel retry</button>:<span/>}<span className={[...c.draft.trim()].length>500?'is-over':''}>{[...c.draft.trim()].length}/500</span></div>
  </div>
 </section>;
}
export function CommentsDisclosure({fullscreen=false}:{fullscreen?:boolean}){
 const c=useOptionalGameComments(),[open,setOpen]=useState(false);if(!c)return null;
 const trigger=<button type="button" className={fullscreen?'table-tool':'comments-toggle'} aria-expanded={open} onClick={()=>setOpen(v=>!v)}><MessageCircle size={16}/>Comments <span>{c.total}</span>{c.unread>0&&<b className="comments-unread">{c.unread}</b>}{!fullscreen&&<ChevronDown size={15}/>}</button>;
 return <div className={fullscreen?'comments-fullscreen-control':'comments-disclosure'}>{trigger}{open&&(fullscreen?<Dialog title="Comments" className="comments-modal" onClose={()=>setOpen(false)} closeOnBackdrop><GameComments/></Dialog>:<GameComments/>)}</div>;
}
export function WatchCommentsLayout({arena,timeline}:{arena:ReactNode;timeline:ReactNode}){
 const c=useGameComments(),[tab,setTab]=useState<'goals'|'comments'>('goals');
 return <div className="watch-conversation-layout" data-tab={tab}>
  {arena}
  <div className="watch-conversation-tabs"><button aria-pressed={tab==='goals'} onClick={()=>setTab('goals')}>Goals</button><button aria-pressed={tab==='comments'} onClick={()=>setTab('comments')}>Comments · {c.total}{c.unread>0&&<b className="comments-unread">{c.unread}</b>}</button></div>
  <aside className="watch-comments-rail"><GameComments/></aside><div className="watch-feed">{timeline}</div>
 </div>;
}
export function CommentsJump(){const c=useGameComments();return <a className="comments-jump" href="#game-comments"><MessageCircle size={15}/>Comments · {c.total}</a>;}
