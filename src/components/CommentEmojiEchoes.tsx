import {useEffect,useState,useSyncExternalStore} from 'react';
import {createPortal} from 'react-dom';
import type {CommentEchoQueue} from '../lib/commentEchoes';
import {CommentEmoji} from './CommentEmoji';
import {PlayerJersey} from './PlayerJersey';
export function CommentEmojiEchoes({echoes,finished,effectsEnabled}:{echoes:CommentEchoQueue;finished:boolean;effectsEnabled:boolean}){
 const items=useSyncExternalStore(echoes.subscribe,echoes.snapshot);
 const [target,setTarget]=useState<Element>(document.body);
 const active=!finished && effectsEnabled && items.length>0;
 useEffect(()=>{
  if(!active)return;
  const updateTarget=()=>setTarget(document.fullscreenElement??document.querySelector('dialog.table-mode[open] .table-surface')??document.body);
  const observer=new MutationObserver(updateTarget);observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open'],childList:true});
  document.addEventListener('fullscreenchange',updateTarget);updateTarget();
  const media=window.matchMedia?.('(max-width:600px)'),reduced=window.matchMedia?.('(prefers-reduced-motion:reduce)');
  const limit=()=>echoes.setLimit(reduced?.matches?1:media?.matches?2:3);limit();media?.addEventListener?.('change',limit);reduced?.addEventListener?.('change',limit);
  const hidden=()=>{if(document.hidden)echoes.clear();};document.addEventListener('visibilitychange',hidden);
  const timer=window.setInterval(()=>echoes.tick(),200);
  return ()=>{observer.disconnect();document.removeEventListener('fullscreenchange',updateTarget);document.removeEventListener('visibilitychange',hidden);media?.removeEventListener?.('change',limit);reduced?.removeEventListener?.('change',limit);clearInterval(timer);};
 },[echoes,active]);
 if(!active)return null;
 return createPortal(<div className="comment-echoes" aria-hidden="true">{items.map(({message})=><div key={message.id} className="comment-echo" onAnimationEnd={()=>{echoes.remove(message.id);echoes.tick();}}>
  <span className="comment-echo-trail"><CommentEmoji id={message.emojiId!} decorative/></span><CommentEmoji id={message.emojiId!} decorative/>
  <span className="comment-echo-author"><PlayerJersey name={message.authorName} appearance={message.authorAppearance??undefined} decorative/>{message.authorName}</span>
 </div>)}</div>,target);
}
