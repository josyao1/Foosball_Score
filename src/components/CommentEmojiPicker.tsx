import { SearchField } from './SearchField';
import {useState} from 'react';
import {Smile} from 'lucide-react';
import {COMMENT_EMOJIS} from '../lib/commentEmojis';
import {CommentEmoji} from './CommentEmoji';
import {Dialog} from './Dialog';
export function CommentEmojiPicker({onSend,disabled}:{onSend:(id:string)=>void;disabled:boolean}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState('');
 const [recent,setRecent]=useState<string[]>(()=>{try{const value=JSON.parse(localStorage.getItem('tabletalk.emoji-recents')??'[]');return Array.isArray(value)?value.filter(id=>typeof id==='string'):[];}catch{return [];}});
 const choices=COMMENT_EMOJIS.filter(e=>e.enabled);
 const search=query.trim().toLowerCase().replace(/^:|:$/g,'');
 // Keep taps predictable in the composer. Only reorder the expanded picker.
 const recentRank=(id:string)=>recent.includes(id)?recent.indexOf(id):recent.length;
 const matches=choices.filter(e=>`${e.shortcode} ${e.label}`.includes(search))
   .sort((a,b)=>recentRank(a.id)-recentRank(b.id));
 function send(id:string){if(disabled)return;const next=[id,...recent.filter(r=>r!==id)].slice(0,6);setRecent(next);try{localStorage.setItem('tabletalk.emoji-recents',JSON.stringify(next));}catch{}setOpen(false);onSend(id);}
 return <><div className="comment-emoji-toolbar" role="group" aria-label="Quick emojis">
  {choices.map(e=><button type="button" key={e.id} disabled={disabled} title={`:${e.shortcode}:`} aria-label={`Send :${e.shortcode}:`} onClick={()=>send(e.id)}><CommentEmoji id={e.id} size={32} decorative/></button>)}
  <button type="button" aria-label="Search emojis" title="Search emojis" onClick={()=>{setQuery('');setOpen(true);}}><Smile size={20}/></button>
 </div>{open&&<Dialog title="Send an emoji" className="comment-emoji-picker" onClose={()=>setOpen(false)} closeOnBackdrop>
  <SearchField className="comment-emoji-search" label="Find emoji" placeholder="Find emoji…" value={query} onChange={setQuery}/>
  <div className="comment-emoji-grid">{matches.map(e=><button key={e.id} disabled={disabled} type="button" aria-label={`Send :${e.shortcode}:`} onClick={()=>send(e.id)}><CommentEmoji id={e.id} size={64} decorative/><span>{e.shortcode}</span></button>)}</div>
  {!matches.length&&<p className="comments-notice">No matching emojis.</p>}
 </Dialog>}</>;
}
