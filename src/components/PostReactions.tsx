import { useState } from 'react';
import { postReactions, type Thread } from '../lib/forum';
import { findCommentEmoji } from '../lib/commentEmojis';
import { openProfilePicker } from '../lib/profile';
import type { Player } from '../lib/types';
import { CommentEmoji } from './CommentEmoji';
import { Dialog } from './Dialog';

export type ReactToPost=(actor:string,emoji:string,active:boolean)=>Promise<void>;

export function PostReactions({thread,author,players,open,close,react}:{
  thread:Thread;author?:Player;players:Player[];open:boolean;close:()=>void;react:ReactToPost;
}) {
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  const reactions=thread.reactions??{};
  async function toggle(emoji:string,active:boolean){
    if(pending) return;
    if(!author) return openProfilePicker();
    setPending(true);
    setError('');
    try { await react(author.id,emoji,active); close(); }
    catch(e) { setError(e instanceof Error?e.message:'Couldn’t save reaction. Try again.'); }
    finally { setPending(false); }
  }
  function button(emoji:string,picker:boolean){
    const ids=reactions[emoji]??[];
    const mine=!!author && ids.includes(author.id);
    const names=ids.map(id=>players.find(p=>p.id===id)?.name).filter(Boolean).join(', ');
    const custom=findCommentEmoji(emoji);
    const label=custom?.label??emoji;
    return <button key={emoji} type="button" title={names||label} aria-pressed={mine}
      aria-label={(mine?'Remove reaction ':'React with ')+label+(names?' · '+names:'')}
      onClick={()=>toggle(emoji,!mine)} disabled={pending}>
      {custom?<CommentEmoji id={emoji} decorative size={picker?32:22}/>:<span>{emoji}</span>}
      {!picker && <b>{ids.length}</b>}
    </button>;
  }
  const used=postReactions.filter(emoji=>reactions[emoji]?.length);
  return <>
    {!!used.length && <div className="post-reactions" role="group" aria-label="Post reactions">
      {used.map(e=>button(e,false))}
    </div>}
    {open && <Dialog title="React to post" className="reaction-picker" dismissible={!pending}
      onClose={()=>{setError('');close();}}>
      <div className="reaction-grid">{postReactions.map(e=>button(e,true))}</div>
      {error && <p role="alert">{error}</p>}
    </Dialog>}
    {!open && error && <p role="alert">{error}</p>}
  </>;
}
