import {useState} from 'react';
import {findCommentEmoji} from '../lib/commentEmojis';

export function CommentEmoji({id,size=40,decorative=false}:{id:string;size?:number;decorative?:boolean}){
 const emoji=findCommentEmoji(id);
 const [failure,setFailure]=useState<{id:string;original:boolean}>();
 if(!emoji || (failure?.id===id && failure.original))
   return <span className="comment-emoji-fallback">:{emoji?.shortcode??id}:</span>;
 const original=failure?.id===id;
 return <img className="comment-emoji" src={original?emoji.imagePath:emoji.posterPath}
   alt={decorative?'':`:${emoji.shortcode}:`} width={size} height={size} decoding="async"
   onError={()=>setFailure({id,original})} draggable={false}/>;
}
