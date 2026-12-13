import { expect, it } from 'vitest';
import { leagueHistory } from './leagueHistory';
import type { Game, Player, Rivalry } from './types';
const player=(id:string):Player=>({id,name:id,created_at:'2026-01-01'});
const j=player('josh'),b=player('brooks'),f=player('frank'),a=player('andrew');
const rivalry=(id:string,left=[j],right=[b]):Rivalry=>({id,player_a:left.map(p=>p.name).join(' & '),player_b:right.map(p=>p.name).join(' & '),members:{a:left,b:right},created_at:'2026-01-01'});
const r=rivalry('r');
function game(id:number,sa=10,sb=8,rid='r',ms=60000):Game {
 const start=Date.UTC(2026,0,1)+id*86400000;
 return {id:String(id),rivalry_id:rid,revision:1,started_at:new Date(start).toISOString(),ended_at:new Date(start+ms+1000).toISOString(),goals:Array.from({length:sa+sb},(_,i)=>({id:`${id}-${i}`,actor_side:i<sb?'b':'a',rung:'attacker',flags:[],elapsed_ms:ms*(i+1)/(sa+sb),occurred_at:new Date(start+ms*(i+1)/(sa+sb)).toISOString()}))};
}
const now=Date.UTC(2027,0,1);
const moments=(games:Game[],rs=[r])=>leagueHistory(games,rs,now).flatMap(e=>e.moments);
it('backfills firsts chronologically and never repeats a reversed scoreline',()=>{
 const gs=[game(4,8,10),game(1),game(3),game(2)];
 const all=moments(gs);
 expect(all.filter(m=>m.kind==='debut')).toHaveLength(2);
 expect(all.filter(m=>m.kind==='scoreline')).toHaveLength(1);
 expect(all.filter(m=>m.kind==='first-win')).toHaveLength(1);
 expect(all.find(m=>m.title==='brooks beats josh for the first time')?.detail).toContain('3 previous defeats');
 expect(leagueHistory(gs,[r],now)[0].game.id).toBe('4');
 expect(leagueHistory(gs,[r],now)).toEqual(leagueHistory([...gs].reverse(),[r],now));
});
it('counts each game once, emits all crossed thresholds and identifies the 500th goal',()=>{
 const gs=Array.from({length:50},(_,i)=>game(i+1,10,0,'r',300000));
 const all=moments(gs);
 expect(all.filter(m=>m.kind==='games').map(m=>m.value)).toEqual([50]);
 expect(all.filter(m=>m.kind==='hours').map(m=>m.value)).toEqual([4]);
 const goal=all.find(m=>m.kind==='goals');expect(goal?.value).toBe(500);expect(goal?.goalId).toBe('50-9');
 expect(moments([game(1,10,0,'r',12*3600000)]).filter(m=>m.kind==='hours').map(m=>m.value)).toEqual([4,8,12]);
});
it('canonicalizes rivalries across duplicate records and side flips',()=>{
 const rs=[r,rivalry('flipped',[b],[j])];
 const all=moments(Array.from({length:25},(_,i)=>game(i+1,i%2?8:10,i%2?10:8,i%2?'flipped':'r')),rs);
 expect(all.filter(m=>m.kind==='rivalry').map(m=>m.value)).toEqual([25]);
 expect(all.filter(m=>m.kind==='first-win')).toHaveLength(0);
});
it('only awards the first D2 upset in strict singles and never awards a draw',()=>{
 const rs=[rivalry('team',[f,b],[a]),rivalry('solo',[f],[a])];
 const all=moments([game(1,10,0,'team'),game(2,10,10,'solo'),game(3,10,8,'solo'),game(4,10,8,'solo')],rs);
 expect(all.filter(m=>m.kind==='upset')).toHaveLength(1);
 expect(all.filter(m=>m.kind==='first-win')).toHaveLength(0);
 expect(leagueHistory([game(1,10,0,'team')],rs,now).flatMap(e=>e.moments).some(m=>m.kind==='upset')).toBe(false);
});
it('excludes deleted, live, future, invalid dates and deleted rivalries',()=>{
 const bad=[{...game(1),deleted_at:'2026-01-02'}, {...game(2),ended_at:null},{...game(3),started_at:'bad'}, {...game(4),ended_at:'2028-01-01'},game(5,10,8,'missing')];
 expect(leagueHistory(bad,[r],now)).toEqual([]);
 expect(leagueHistory([game(1)],[{...r,deleted_at:'2026-01-01'}],now)).toEqual([]);
});
it('records improvements, not ties, and recalculates firsts after deletion',()=>{
 expect(moments([game(1,10,5),game(2,10,6)]).find(m=>m.kind==='high-score')?.value).toBe(16);
 const all=moments([game(1,5,4),game(2,10,8),game(3,10,8),game(4,11,9)]);
 expect(all.filter(m=>m.kind==='run').map(m=>m.value)).toEqual([11,10]);
 expect(all.find(m=>m.kind==='run'&&m.value===11)?.detail).toContain('10');
 const entries=leagueHistory([{...game(1),deleted_at:'2026-02-01'},game(2)],[r],now);
 expect(entries).toHaveLength(1);expect(entries[0].moments.filter(m=>m.kind==='debut')).toHaveLength(2);
});
it('does not invent scorers for legacy team goals',()=>{
 const team=rivalry('r',[j,b],[f,a]);
 const all=moments(Array.from({length:50},(_,i)=>game(i+1,10,0)),[team]);
 expect(all.find(m=>m.kind==='goals')?.detail).toContain('Goal 10');
 expect(all.find(m=>m.kind==='goals')?.detail).not.toContain('scored by');
});

it('never promotes a later win when the first one came too easily',()=>{
 const gs=[game(1),game(2),game(3,8,10),game(4),game(5),game(6,8,10)];
 expect(moments(gs).filter(m=>m.kind==='first-win')).toHaveLength(0);
});
it('requires three previous singles losses even across side switches and duplicate rivalries',()=>{
 const rs=[r,rivalry('flip',[b],[j]),rivalry('team',[j,f],[b])];
 const gs=[game(1),game(2,8,10,'flip'),game(3,10,10),game(4,10,8,'team'),game(5),game(6,10,8,'flip')];
 const wins=(games:Game[])=>moments(games,rs).filter(m=>m.kind==='first-win');
 expect(wins(gs)).toMatchObject([{title:'brooks beats josh for the first time',detail:'After 3 previous defeats · 1v1'}]);
 expect(wins([{...gs[0],deleted_at:'2026-02-01'},...gs.slice(1)])).toHaveLength(0);
});
