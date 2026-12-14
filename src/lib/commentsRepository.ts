import {canSelectProfile} from './profile';
import {leagueClient} from './supabase';
import {emojiBody} from './commentEmojis';
import {duration,orderedGoals,score} from './stats';
import {commentOrder,commentToken,ownerFingerprint,validateCommentBody,type CommentContext,type CommentsRepository,type GameComment,type SendComment} from './gameComments';

const LOCAL_KEY='tabletalk.comments.preview.v1',LOCAL_EVENT='tabletalk-comments-change';
type LocalData={rows:GameComment[];originals:Record<string,string>};
export function createLocalCommentsRepository(storage:Storage,owner:string,context:CommentContext):CommentsRepository {
 const read=():LocalData=>{try{return JSON.parse(storage.getItem(LOCAL_KEY)??'{"rows":[],"originals":{}}');}catch{return {rows:[],originals:{}};}};
 const write=(data:LocalData)=>{storage.setItem(LOCAL_KEY,JSON.stringify(data));window.dispatchEvent(new Event(LOCAL_EVENT));};
 const active=(id:string,playerId?:string)=>{
  const result=context(id,playerId);
  if(!result.game||!result.rivalry||result.game.deleted_at||result.rivalry.deleted_at)throw new Error('This game is no longer available.');
  return result;
 };
 const rowsFor=(id:string)=>{active(id);return read().rows.filter(row=>row.gameId===id).sort(commentOrder);};
 const update=async(id:string,revision:number,body:string|null)=>{
  const data=read(),row=data.rows.find(r=>r.id===id);
  if(!row)throw new Error('Comment not found.');active(row.gameId);
  if(row.ownerId!==owner)throw new Error('Only the posting browser can change this comment.');
  if(row.revision!==revision||row.deletedAt)throw new Error('This comment changed. Refresh and try again.');
  if(row.kind==='emoji'&&body!==null)throw new Error('Emoji messages can only be removed.');
  row.revision++;row.changeSeq=Math.max(0,...data.rows.filter(r=>r.gameId===row.gameId).map(r=>r.changeSeq))+1;
  row.body=body;if(body===null){row.deletedAt=new Date().toISOString();row.emojiId=null;}else row.editedAt=new Date().toISOString();write(data);return row;
 };
 return {
  local:true,ownerId:async()=>owner,
  async load(id,before){const rows=rowsFor(id),items=rows.filter(r=>!before||commentOrder(r,before)<0).slice(-50);return {serverNow:new Date().toISOString(),items,earlier:items.length&&rows.some(r=>commentOrder(r,items[0])<0)?{id:items[0].id,createdAt:items[0].createdAt}:null,watermark:Math.max(0,...rows.map(r=>r.changeSeq)),total:rows.filter(r=>!r.deletedAt).length};},
  async changes(id,seq){const rows=rowsFor(id),changes=rows.filter(r=>r.changeSeq>seq).sort((a,b)=>a.changeSeq-b.changeSeq);return {serverNow:new Date().toISOString(),items:changes.slice(0,100),nextSequence:changes.slice(0,100).at(-1)?.changeSeq??seq,hasMore:changes.length>100,total:rows.filter(r=>!r.deletedAt).length};},
  async references(id,ids){return rowsFor(id).filter(r=>ids.slice(0,50).includes(r.id));},
  async send(input:SendComment){
   const {game,player}=active(input.gameId,input.authorPlayerId),body=input.kind==='emoji'?emojiBody(input.emojiId??''):validateCommentBody(input.body),data=read();
   const original=JSON.stringify({...input,body}),old=data.rows.find(r=>r.id===input.id);
   if(old){if(old.ownerId===owner&&data.originals[input.id]===original)return old;throw new Error('This message ID is already used.');}
   if(!player||!canSelectProfile(player))throw new Error('Choose a profile to comment.');
   if(input.replyToId&&!data.rows.some(r=>r.id===input.replyToId&&r.gameId===input.gameId))throw new Error('That reply is unavailable.');
   const now=Date.now(),recent=data.rows.filter(r=>r.ownerId===owner&&now-Date.parse(r.createdAt)<60000);
   if(recent.length>=20||recent.some(r=>now-Date.parse(r.createdAt)<3000))throw new Error('Wait a few seconds before sending another comment.');
   const s=score(game!.goals),row:GameComment={...input,body,ownerId:owner,authorName:player.name,authorAppearance:player.appearance??null,createdAt:new Date(now).toISOString(),editedAt:null,deletedAt:null,revision:1,changeSeq:Math.max(0,...data.rows.filter(r=>r.gameId===input.gameId).map(r=>r.changeSeq))+1,context:{phase:game!.ended_at?'postgame':'live',scoreA:s.a,scoreB:s.b,elapsedMs:Math.max(0,...game!.goals.map(g=>g.elapsed_ms),...(game!.ended_at?[]:[duration(game!,now)])),gameRevision:game!.revision,lastGoalId:orderedGoals(game!.goals).at(-1)?.id??null}};
   data.rows.push(row);data.originals[row.id]=original;write(data);return row;
  },
  edit:(id,revision,body)=>update(id,revision,validateCommentBody(body)),remove:(id,revision)=>update(id,revision,null),
  subscribe(_id,changed,status){window.addEventListener(LOCAL_EVENT,changed);const onStorage=(e:StorageEvent)=>{if(e.key===LOCAL_KEY)changed();};window.addEventListener('storage',onStorage);status('connected');return ()=>{window.removeEventListener(LOCAL_EVENT,changed);window.removeEventListener('storage',onStorage);};},
 };
}

// A rapid remount can happen before the previous channel finishes leaving.
// Postgres filters by game_id, so each listener can safely have its own topic.
let listenerId = 0;
export function createCloudCommentsRepository():CommentsRepository {
 const client = leagueClient();
 async function rpc<T>(name:string,args:Record<string,unknown>):Promise<T>{const {data,error}=await client.rpc(name,args);if(error)throw new Error(['PGRST202','42P01'].includes(error.code)?'Comments are not available yet. Scoring still works.':error.message);return data as T;}
 return {
  local:false,ownerId:()=>ownerFingerprint(commentToken()),
  load:(gameId,before)=>rpc('foos_load_comments',{p_game_id:gameId,p_before:before??null}),
  changes:(gameId,sequence)=>rpc('foos_comment_changes',{p_game_id:gameId,p_after:sequence}),
  references:(gameId,ids)=>rpc('foos_get_comment_references',{p_game_id:gameId,p_ids:ids.slice(0,50)}),
  send:input=>rpc('foos_send_comment',{p_token:commentToken(),p_input:{...input,body:input.kind==='emoji'?emojiBody(input.emojiId??''):validateCommentBody(input.body)}}),
  edit:(id,revision,body)=>rpc('foos_change_comment',{p_token:commentToken(),p_id:id,p_revision:revision,p_body:validateCommentBody(body)}),
  remove:(id,revision)=>rpc('foos_change_comment',{p_token:commentToken(),p_id:id,p_revision:revision,p_body:null}),
  subscribe(id,changed,status){const channel=client.channel(`comments:${id}:${++listenerId}`).on('postgres_changes',{event:'*',schema:'public',table:'foos_game_comments',filter:`game_id=eq.${id}`},changed).subscribe(state=>status(state==='SUBSCRIBED'?'connected':'reconnecting'));return ()=>{void client.removeChannel(channel);};},
 };
}
