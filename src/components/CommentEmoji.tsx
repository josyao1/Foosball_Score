import {useState} from 'react';
import {findCommentEmoji} from '../lib/commentEmojis';
export function CommentEmoji({id,size=40,decorative=false}:{id:string;size?:number;decorative?:boolean}){
 const emoji=findCommentEmoji(id),[failed,setFailed]=useState(false);
 if(!emoji||failed)return <span className="comment-emoji-fallback">:{emoji?.shortcode??id}:</span>;
 return <img className="comment-emoji" src={emoji.posterPath} alt={decorative?'':`:${emoji.shortcode}:`} width={size} height={size} onError={()=>setFailed(true)} draggable={false}/>;
}
