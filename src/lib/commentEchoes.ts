import type {GameComment} from './gameComments';
export type CommentEcho={message:GameComment;expires:number;received:number};
export function createCommentEchoQueue(now=()=>performance.now()){
 let visible:CommentEcho[]=[],pending:CommentEcho[]=[],limit=3;
 const seen=new Set<string>(),listeners=new Set<()=>void>();
 const publish=()=>{visible=[...visible];listeners.forEach(fn=>fn());};
 return {
  snapshot:()=>visible,
  subscribe:(fn:()=>void)=>{listeners.add(fn);return ()=>{listeners.delete(fn);};},
  setLimit:(value:number)=>{limit=value;if(visible.length>limit){visible=visible.slice(0,limit);publish();}},
  accept(message:GameComment,serverNow:number,eligible:boolean){
   if(seen.has(message.id))return;
   seen.add(message.id);if(seen.size>2000)seen.delete(seen.values().next().value!);
   const age=serverNow-Date.parse(message.createdAt);
   if(!eligible||message.kind!=='emoji'||!message.emojiId||message.deletedAt||message.editedAt||message.revision!==1||message.context.phase!=='live'||age<0||age>8000)return;
   const echo={message,received:now(),expires:now()+3000};
   if(visible.length<limit){visible.push(echo);publish();}else if(pending.length<3)pending.push(echo);
  },
  remove(id:string){const before=visible.length;visible=visible.filter(e=>e.message.id!==id);pending=pending.filter(e=>e.message.id!==id);if(before!==visible.length)publish();},
  clear(){pending=[];if(visible.length){visible=[];publish();}},
  tick(){
   const time=now(),old=visible;visible=visible.filter(e=>e.expires>time);pending=pending.filter(e=>time-e.received<=5000);
   while(visible.length<limit&&pending.length)visible.push({...pending.shift()!,expires:time+3000});
   if(old.length!==visible.length||old.some((e,i)=>e!==visible[i]))publish();else visible=old;
  },
 };
}

export type CommentEchoQueue = ReturnType<typeof createCommentEchoQueue>;
