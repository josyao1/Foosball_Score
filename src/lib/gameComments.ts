import type {Game,Player,PlayerAppearance,Rivalry} from './types';
export type CommentCursor={createdAt:string;id:string};
export type GameComment={
 id:string;gameId:string;ownerId:string;authorPlayerId:string;authorName:string;
 authorAppearance:PlayerAppearance|null;body:string|null;replyToId:string|null;
 kind?:'text'|'emoji';emojiId?:string|null;
 createdAt:string;editedAt:string|null;deletedAt:string|null;revision:number;changeSeq:number;
 context:{phase:'live'|'postgame';scoreA:number;scoreB:number;elapsedMs:number;gameRevision:number;lastGoalId:string|null};
};
export type CommentPage={items:GameComment[];earlier:CommentCursor|null;watermark:number;total:number;serverNow?:string};
export type CommentChanges={items:GameComment[];nextSequence:number;hasMore:boolean;total:number;serverNow?:string};
export type SendComment={id:string;gameId:string;authorPlayerId:string;body:string;replyToId:string|null;kind?:'text'|'emoji';emojiId?:string|null};
export type CommentContext=(gameId:string,playerId?:string)=>{game?:Game;player?:Player;rivalry?:Rivalry};
export interface CommentsRepository {
 local:boolean;ownerId():Promise<string>;
 load(gameId:string,before?:CommentCursor):Promise<CommentPage>;
 changes(gameId:string,afterSequence:number):Promise<CommentChanges>;
 references(gameId:string,ids:string[]):Promise<GameComment[]>;
 send(input:SendComment):Promise<GameComment>;
 edit(id:string,expectedRevision:number,body:string):Promise<GameComment>;
 remove(id:string,expectedRevision:number):Promise<GameComment>;
 subscribe(gameId:string,onInvalidate:()=>void,onStatus:(status:'connected'|'reconnecting')=>void):()=>void;
}
export function validateCommentBody(body:string){
 const text=body.trim();
 if(!text)throw new Error('Write a comment first.');
 if([...text].length>500)throw new Error('Keep comments to 500 characters.');
 return text;
}
export const commentOrder=(a:CommentCursor,b:CommentCursor)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id);
export function mergeCommentRows(existing:GameComment[],incoming:GameComment[]){
 const rows=new Map(existing.map(row=>[row.id,row]));
 for(const row of incoming)if(!rows.has(row.id)||rows.get(row.id)!.revision<row.revision)rows.set(row.id,row);
 return [...rows.values()].sort(commentOrder);
}
const TOKEN_KEY='tabletalk.comments.owner.v1';
export function commentToken(storage:Storage=localStorage){
 const old=storage.getItem(TOKEN_KEY);
 if(old&&/^[a-f0-9]{64}$/.test(old))return old;
 const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
 storage.setItem(TOKEN_KEY,token);
 return token;
}
export async function ownerFingerprint(token:string){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
}
