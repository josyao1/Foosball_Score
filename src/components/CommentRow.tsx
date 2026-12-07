import {useState} from 'react';
import {CornerUpLeft} from 'lucide-react';
import {useGameComments} from '../lib/useGameComments';
import {clock} from '../lib/stats';
import type {GameComment} from '../lib/gameComments';
import {PlayerJersey} from './PlayerJersey';
import {CommentEmoji} from './CommentEmoji';

const time=(value:string)=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'numeric',minute:'2-digit'}).format(new Date(value));
export function CommentRow({row}:{row:GameComment}){
 const c=useGameComments(),[editing,setEditing]=useState(false),[text,setText]=useState(row.body??''),[removing,setRemoving]=useState(false),[busy,setBusy]=useState(false),[editRevision,setEditRevision]=useState(row.revision),[deleteRevision,setDeleteRevision]=useState(row.revision);
 const reference=[...c.rows,...c.references].find(r=>r.id===row.replyToId);
 async function save(body:string|null){setBusy(true);try{await c.change({...row,revision:body===null?deleteRevision:editRevision},body);setEditing(false);setRemoving(false);}catch{}finally{setBusy(false);}}
 return <article className={`game-comment${row.deletedAt?' is-removed':''}`} id={`comment-${row.id}`}>
  <PlayerJersey name={row.authorName} appearance={c.players.find(p=>p.id===row.authorPlayerId)?.appearance??row.authorAppearance??undefined} decorative/>
  <div className="comment-content"><header><strong>{row.authorName}</strong><time dateTime={row.createdAt} title={new Date(row.createdAt).toLocaleString('en-US',{timeZone:'America/Los_Angeles'})}>{time(row.createdAt)}</time></header>
   {row.replyToId&&<blockquote><CornerUpLeft size={12}/><span>{reference&&!reference.deletedAt?<><b>{reference.authorName}</b> {reference.kind==='emoji'&&reference.emojiId?<CommentEmoji id={reference.emojiId} size={20}/>:reference.body}</>:reference?'Comment removed':'Earlier comment'}</span></blockquote>}
   {editing&&!row.deletedAt?<div className="comment-edit"><textarea aria-label="Edit comment text" value={text} onChange={e=>setText(e.target.value)} disabled={busy}/><button disabled={busy||!text.trim()} onClick={()=>void save(text)}>Save</button><button disabled={busy} onClick={()=>setEditing(false)}>Cancel</button></div>:<p>{row.deletedAt?'Comment removed':row.kind==='emoji'&&row.emojiId?<CommentEmoji id={row.emojiId}/>:row.body}</p>}
   {!row.deletedAt&&<><div className="comment-context" title="Score when posted">{row.context.phase==='postgame'?'After full time':`${row.context.scoreA}–${row.context.scoreB} · ${clock(row.context.elapsedMs)} played`}{row.editedAt&&<span> · Edited</span>}</div>
    <div className="comment-actions"><button disabled={Boolean(c.pending)} onClick={()=>c.setReply(row)}><CornerUpLeft size={12}/>Reply</button>{row.ownerId===c.owner&&<>{row.kind!=='emoji'&&<button aria-label="Edit comment" onClick={()=>{setText(row.body??'');setEditRevision(row.revision);setEditing(true);}}>Edit</button>}<button aria-label="Delete comment" onClick={()=>{setDeleteRevision(row.revision);setRemoving(true);}}>Delete</button></>}</div>
    {removing&&<div className="comment-delete-confirm"><span>Remove this comment?</span><button disabled={busy} onClick={()=>void save(null)}>Remove</button><button disabled={busy} onClick={()=>setRemoving(false)}>Cancel</button></div>}
   </>}
  </div>
 </article>;
}
