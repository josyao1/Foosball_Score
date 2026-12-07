// @vitest-environment jsdom
import {beforeEach,it,expect} from 'vitest';
import {createLocalCommentsRepository} from './commentsRepository';
import type {Game,Player,Rivalry} from './types';
const game:Game={id:'g',rivalry_id:'r',started_at:'2026-12-06T00:00:00Z',ended_at:null,revision:1,goals:[]};
const player:Player={id:'p',name:'josh',created_at:game.started_at};
const rivalry:Rivalry={id:'r',player_a:'josh',player_b:'brooks',created_at:game.started_at};
const context=()=>({game,player,rivalry});
beforeEach(()=>localStorage.clear());
it('saves emoji IDs once, validates the catalog, shares throttling and only allows deletion',async()=>{
 const repo=createLocalCommentsRepository(localStorage,'emoji-owner',context);
 const input={id:'emoji-one',gameId:'g',authorPlayerId:'p',kind:'emoji' as const,emojiId:'max-f',body:'',replyToId:null};
 const row=await repo.send(input);
 expect(row.body).toBe(':max-f:');expect(row.emojiId).toBe('max-f');expect(row.kind).toBe('emoji');
 expect((await repo.send(input)).id).toBe(row.id);
 await expect(repo.send({...input,id:'invalid',emojiId:'not-real'})).rejects.toThrow('unavailable');
 await expect(repo.send({...input,id:'text',kind:'text',body:'hello'})).rejects.toThrow('Wait');
 await expect(repo.edit(row.id,1,'new text')).rejects.toThrow('Emoji');
 await repo.remove(row.id,1);
 expect((await repo.references('g',[row.id]))[0].emojiId).toBeNull();
});
it('persists one post across retries, protects ownership, and leaves a tombstone',async()=>{
 const a=createLocalCommentsRepository(localStorage,'a',context),b=createLocalCommentsRepository(localStorage,'b',context);
 const input={id:'one',gameId:'g',authorPlayerId:'p',body:'hello',replyToId:null};
 const row=await a.send(input);expect((await a.send(input)).id).toBe(row.id);
 expect((await b.load('g')).items).toHaveLength(1);
 await expect(b.edit(row.id,1,'mine now')).rejects.toThrow('browser');
 await expect(a.send({...input,body:'different'})).rejects.toThrow();
 const edited=await a.edit(row.id,1,'updated');expect(edited.revision).toBe(2);
 await expect(a.edit(row.id,1,'stale')).rejects.toThrow('changed');
 await a.remove(row.id,2);expect((await a.load('g')).items[0].body).toBeNull();
});
it('rejects cross-game replies and hides archived games without mutating scoring',async()=>{
 let current={...game};const repo=createLocalCommentsRepository(localStorage,'a',()=>({game:current,player,rivalry}));
 await expect(repo.send({id:'x',gameId:'g',authorPlayerId:'p',body:'hi',replyToId:'unknown'})).rejects.toThrow('reply');
 await repo.send({id:'one',gameId:'g',authorPlayerId:'p',body:'hi',replyToId:null});
 expect(current.revision).toBe(1);current={...game,deleted_at:'now'};
 await expect(repo.load('g')).rejects.toThrow('available');
});

it('pages equal-timestamp history without gaps and keeps deleted references content-free',async()=>{
 const repo=createLocalCommentsRepository(localStorage,'a',context);
 // Distinct owners model a busy room without bypassing the per-browser throttle.
 for(let i=0;i<112;i++)await createLocalCommentsRepository(localStorage,`owner-${i}`,context).send({id:String(i).padStart(4,'0'),gameId:'g',authorPlayerId:'p',body:`comment ${i}`,replyToId:null});
 const stored=JSON.parse(localStorage.getItem('tabletalk.comments.preview.v1')!);
 stored.rows.forEach((row:any)=>{row.createdAt='2026-12-06T00:00:00.000Z';});localStorage.setItem('tabletalk.comments.preview.v1',JSON.stringify(stored));
 const page1=await repo.load('g'),page2=await repo.load('g',page1.earlier!),page3=await repo.load('g',page2.earlier!);
 expect(new Set([...page1.items,...page2.items,...page3.items].map(r=>r.id)).size).toBe(112);expect(page3.earlier).toBeNull();
 const author=createLocalCommentsRepository(localStorage,'owner-0',context);await author.remove('0000',1);
 expect((await repo.references('g',['0000']))[0].body).toBeNull();expect((await repo.changes('g',112)).items[0].deletedAt).toBeTruthy();
});
