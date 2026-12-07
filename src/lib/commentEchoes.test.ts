import {it,expect} from 'vitest';
import {createCommentEchoQueue} from './commentEchoes';
import type {GameComment} from './gameComments';
const row=(id:string,time=10000):GameComment=>({id,gameId:'g',ownerId:'o',authorPlayerId:'p',authorName:'frank',authorAppearance:null,kind:'emoji',emojiId:'sad-frank',body:':sad-frank:',replyToId:null,createdAt:new Date(time).toISOString(),editedAt:null,deletedAt:null,revision:1,changeSeq:1,context:{phase:'live',scoreA:0,scoreB:0,elapsedMs:0,gameRevision:1,lastGoalId:null}});
it('deduplicates acknowledgements and suppresses history, stale and changed messages',()=>{
 let now=10000;const q=createCommentEchoQueue(()=>now);
 q.accept(row('history'),10000,false);q.accept(row('history'),10000,true);
 q.accept(row('old',1000),10000,true);q.accept({...row('edited'),revision:2},10000,true);
 expect(q.snapshot()).toHaveLength(0);
 q.accept(row('fresh'),10000,true);q.accept(row('fresh'),10000,true);
 expect(q.snapshot()).toHaveLength(1);
 now+=3001;q.tick();expect(q.snapshot()).toHaveLength(0);
});
it('bounds bursts and drops stale queue entries without replay on reenable',()=>{
 let now=10000;const q=createCommentEchoQueue(()=>now);q.setLimit(2);
 for(let i=0;i<10;i++)q.accept(row(String(i)),10000,true);
 expect(q.snapshot()).toHaveLength(2);
 now=14000;q.tick();expect(q.snapshot()).toHaveLength(2);
 now=18000;q.tick();expect(q.snapshot()).toHaveLength(0);
 q.accept(row('new',18000),18000,true);q.clear();q.accept(row('new',18000),18000,true);expect(q.snapshot()).toHaveLength(0);
});
