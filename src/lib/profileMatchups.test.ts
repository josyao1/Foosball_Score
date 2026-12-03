import { expect,it } from 'vitest';
import { matchupDetail,matchupWinRate } from './profileMatchups';
import { playerGameHistory } from './playerGameHistory';
import type { Game,Rivalry } from './types';
const person=(id:string)=>({id,name:'Same name',created_at:''});
const rivalry=(id:string,a:string[],b:string[]):Rivalry=>({id,player_a:'A',player_b:'B',created_at:'',members:{a:a.map(person),b:b.map(person)}});
const rs=[rivalry('solo',['me'],['them']),rivalry('team',['me','pal'],['them','other']),rivalry('uneven',['them','other'],['me']),rivalry('another',['me'],['other'])];
const game=(id:string,rivalry_id:string,a:number,b:number):Game=>({id,rivalry_id,revision:1,started_at:'2026-01-01',ended_at:'2026-01-02',goals:[...('a'.repeat(a)+'b'.repeat(b))].map((side,i)=>({id:String(i),actor_side:side as 'a'|'b',rung:'attacker',flags:[],elapsed_ms:i*1000,occurred_at:''}))});
it('separates exact partners, 1v1 opponents and uneven team opposition by ID',()=>{
 const entries=playerGameHistory([game('1','solo',10,8),game('2','team',5,10),game('3','uneven',10,9),game('4','another',10,0)],rs,'me');
 expect(matchupDetail(entries,rs,'me','them','singles')).toMatchObject({goalsFor:10,goalsAgainst:8,difference:2,closeWins:1,closeLosses:0});
 expect(matchupDetail(entries,rs,'me','them','teams')).toMatchObject({goalsFor:14,goalsAgainst:20,difference:-6,averageFor:7,averageAgainst:10,closeWins:0,closeLosses:1});
 expect(matchupDetail(entries,rs,'me','pal','with').matches.map(e=>e.game.id)).toEqual(['2']);
});
it('uses all matches for totals, excludes draws from close-game records and win rate',()=>{
 const entries=playerGameHistory([...Array.from({length:7},(_,i)=>game(String(i),'solo',10,8)),game('draw','solo',5,5)],rs,'me');
 const result=matchupDetail(entries,rs,'me','them','singles');
 expect(result.matches).toHaveLength(8);expect(result.goalsFor).toBe(75);expect(result.closeWins).toBe(7);
 expect(matchupWinRate({wins:7,losses:0})).toBe(100);expect(matchupWinRate({wins:0,losses:0})).toBeNull();
 expect(matchupDetail([],rs,'me','them','singles').averageFor).toBeNull();
});
