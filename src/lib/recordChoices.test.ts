import { expect, it } from 'vitest';
import { LocalRepository } from './storage';
import type { Data, Game } from './types';
const game=(id:string,dunks=2):Game=>({id,rivalry_id:'r',revision:1,started_at:'2026-11-01T18:00:00Z',ended_at:'2026-11-01T18:10:00Z',goals:Array.from({length:10},(_,i)=>({id:`${id}-${i}`,actor_side:'a',rung:'attacker',flags:i<dunks?['dunk']:[],elapsed_ms:i*1000,occurred_at:'2026-11-01T18:00:00Z'}))});
it('persists a tied choice across reloads, detects stale edits and restores automatic',async()=>{
 const data:Data={rivalries:[{id:'r',player_a:'a',player_b:'b',created_at:'2026-11-01T18:00:00Z'}],games:[game('a'),game('b'),game('less',1)]};
 let saved:string|null=null;
 const storage={getItem:()=>saved,setItem:(_key:string,value:string)=>{saved=value;}};
 const repo=new LocalRepository(storage,data);
 const pick={id:'dunks' as const,game_id:'b',record_value:2,revision:0};
 await repo.updateRecordChoice(pick);
 expect((await new LocalRepository(storage).load()).record_choices).toEqual([{...pick,revision:1}]);
 await expect(repo.updateRecordChoice(pick)).rejects.toThrow('another device');
 await expect(repo.updateRecordChoice({...pick,game_id:'less',revision:1})).rejects.toThrow('currently shares');
 await repo.updateRecordChoice({...pick,game_id:null,record_value:null,revision:1});
 expect((await repo.load()).record_choices?.[0]).toEqual({...pick,game_id:null,record_value:null,revision:2});
});
