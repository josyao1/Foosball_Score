import {JumpLink} from './PageHistory';
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {MessageCircle,Send,CornerUpLeft,ChevronDown,ArrowDown,X} from 'lucide-react';
import {useGameComments,useOptionalGameComments} from '../lib/useGameComments';
import {useProfile,openProfilePicker,selectedPlayer} from '../lib/profile';
import {score} from '../lib/stats';
import {PlayerJersey} from './PlayerJersey';
import {Dialog} from './Dialog';
import {CommentRow} from './CommentRow';
import {CommentEmojiPicker} from './CommentEmojiPicker';
import './game-comments.css';

export function GameComments({archive=false}:{archive?:boolean}){
 const c=useGameComments(),profile=useProfile(),player=selectedPlayer(c.players,profile);
 // Keep removed rows in the sync cache so replies can identify deleted parents.
 const visibleRows=useMemo(()=>c.rows.filter(row=>!row.deletedAt),[c.rows]);
 const visible=useRef(false), list=useRef<HTMLDivElement>(null),atBottom=useRef(true),previousIds=useRef(new Set<string>()),[unseen,setUnseen]=useState<string[]>([]);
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
  const added=visibleRows.filter(r=>!previousIds.current.has(r.id)).map(r=>r.id);previousIds.current=new Set(visibleRows.map(r=>r.id));
  if(atBottom.current&&c.latest){el.scrollTop=el.scrollHeight;setUnseen([]);if(!document.hidden&&visible.current)c.markRead();}
  else {const ids=previousIds.current;setUnseen(old=>old.filter(id=>ids.has(id)).concat(added));}
 },[visibleRows,c.latest]);
 const onScroll=()=>{const el=list.current;if(!el)return;atBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<80;if(atBottom.current&&c.latest){setUnseen([]);if(!document.hidden&&visible.current)c.markRead();}};
 const newBelow=unseen.length;
 const finalScore=score(c.game.goals);
 const firstPostgame=visibleRows.findIndex(r=>r.context.phase==='postgame');
 async function earlier(){const el=list.current,height=el?.scrollHeight??0,top=el?.scrollTop??0;atBottom.current=false;await c.loadEarlier();requestAnimationFrame(()=>{if(el)el.scrollTop=top+el.scrollHeight-height;});}
 async function send(){if(!player&&!c.pending)return;atBottom.current=true;await c.send(c.pending?.authorPlayerId??player!.id);}
 return <section className={`game-comments${archive?' comments-archive':''}`} id={archive?'game-comments':undefined} aria-label="Game comments">
  <header className="comments-heading"><h2><MessageCircle size={18}/>Comments {c.total>0 && <span>{c.total}</span>}</h2>{c.status==='reconnecting'&&<small>Reconnecting…</small>}</header>
  {c.local&&<div className="comments-preview">Local preview · saved on this browser</div>}
  <div className="comments-list" ref={list} onScroll={onScroll} tabIndex={0} aria-label="Conversation">
   {c.earlier&&c.total>0&&<button className="comments-earlier" onClick={()=>void earlier()} disabled={c.loading}>Load earlier</button>}
   {!visibleRows.length&&!c.total&&!c.loading&&!c.error&&<div className="comments-empty"><MessageCircle size={27}/><strong>{c.game.ended_at?'Keep the conversation going.':'Got something to say?'}</strong><span>Be the first to comment.</span></div>}
   {c.loading&&!visibleRows.length&&<p className="comments-notice">Loading comments…</p>}
   {visibleRows.map((row,i)=><div key={row.id}>{fullTimeVisible&&i===firstPostgame&&<div className="comments-fulltime">Full time · {finalScore.a}–{finalScore.b}</div>}<CommentRow row={row}/></div>)}
   {fullTimeVisible&&firstPostgame<0&&visibleRows.length>0&&c.latest&&<div className="comments-fulltime">Full time · {finalScore.a}–{finalScore.b}</div>}
  </div>
  {(newBelow>0||!c.latest)&&<button className="comments-new" onClick={()=>{atBottom.current=true;setUnseen([]);void c.showLatest();}}><ArrowDown size={13}/>{c.latest?`${newBelow} new comments`:'Back to latest'}</button>}
  <div className="comments-composer">
   {c.error&&<p role="alert" className="comments-error">{c.error}</p>}
   {c.reply&&<div className="comments-replying"><CornerUpLeft size={13}/><span>Replying to <b>{c.reply.authorName}</b><small>{c.reply.body}</small></span><button aria-label="Cancel reply" disabled={Boolean(c.pending)} onClick={()=>c.setReply(null)}><X size={14}/></button></div>}
   {player?<div className="comments-identity"><PlayerJersey name={player.name} decorative/><span>Posting as <b>{player.name}</b></span><button disabled={Boolean(c.pending)} onClick={openProfilePicker}>Change</button></div>:<button className="comments-choose" onClick={openProfilePicker}>Choose profile to comment</button>}
   <form onSubmit={e=>{e.preventDefault();void send();}}>
    <textarea aria-label="Add a comment" placeholder="Add a comment…" rows={2} value={c.draft} disabled={c.sending||Boolean(c.pending)} onChange={e=>c.setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&window.matchMedia('(pointer:fine)').matches){e.preventDefault();void send();}}}/>
    <button aria-label={c.pending&&!c.sending?'Retry comment':'Send comment'} type="submit" disabled={c.sending||(!player&&!c.pending)||(!c.pending&&(!c.draft.trim()||[...c.draft.trim()].length>500))}>{c.sending?'Sending…':c.pending?'Retry':<Send size={17}/>}</button>
   </form>
   <CommentEmojiPicker disabled={!player||c.sending||Boolean(c.pending)} onSend={id=>{if(player)void c.sendEmoji(player.id,id);}}/>
   <div className="comments-compose-footer">{c.pending&&!c.sending?<button onClick={c.clearPending}>{c.pending.kind==='emoji'?'Cancel emoji retry':'Edit draft / cancel retry'}</button>:!c.game.ended_at?<button className="comment-effects-toggle" aria-pressed={c.effectsEnabled} onClick={()=>c.setEffectsEnabled(!c.effectsEnabled)}>Live emoji effects {c.effectsEnabled?'on':'off'}</button>:<span/>}<span className={[...c.draft.trim()].length>500?'is-over':''}>{[...c.draft.trim()].length}/500</span></div>
  </div>
 </section>;
}
export function CommentsDisclosure({fullscreen=false}:{fullscreen?:boolean}){
 const c=useOptionalGameComments(),[open,setOpen]=useState(false);if(!c)return null;
 const trigger=<button type="button" className={fullscreen?'table-tool':'comments-toggle'} aria-expanded={open} onClick={()=>setOpen(v=>!v)}><MessageCircle size={16}/>Comments {c.total>0 && <span>{c.total}</span>}{c.unread>0&&<b className="comments-unread">{c.unread}</b>}{!fullscreen&&<ChevronDown size={15}/>}</button>;
 return <div className={fullscreen?'comments-fullscreen-control':'comments-disclosure'}>{trigger}{open&&(fullscreen?<Dialog title="Comments" className="comments-modal" onClose={()=>setOpen(false)} closeOnBackdrop><GameComments/></Dialog>:<GameComments/>)}</div>;
}
export function WatchCommentsLayout({arena,timeline}:{arena:ReactNode;timeline:ReactNode}){
 const c=useGameComments(),[tab,setTab]=useState<'goals'|'comments'>('goals');
 return <div className="watch-conversation-layout" data-tab={tab}>
  {arena}
  <div className="watch-conversation-tabs"><button aria-pressed={tab==='goals'} onClick={()=>setTab('goals')}>Goals</button><button aria-pressed={tab==='comments'} onClick={()=>setTab('comments')}>Comments{c.total>0 && ` · ${c.total}`}{c.unread>0&&<b className="comments-unread">{c.unread}</b>}</button></div>
  <aside className="watch-comments-rail"><GameComments/></aside><div className="watch-feed">{timeline}</div>
 </div>;
}
export function CommentsJump(){
 const {total}=useGameComments();
 if(!total)return null;
 return <JumpLink className="comments-jump" id="game-comments">
   <MessageCircle size={15} aria-hidden="true"/><span className="comment-label">Comments</span> {total}
 </JumpLink>;
}
