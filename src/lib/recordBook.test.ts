import {expect,it} from 'vitest';
import {buildRecordBook} from './recordBook';
import type {Game,Rivalry} from './types';
const rivals:Rivalry[]=[{id:'s',player_a:'Josh',player_b:'Brooks',created_at:''},{id:'t',player_a:'Josh and Brooks',player_b:'Andrew',created_at:''}];
const now=Date.parse('2026-12-06T20:00:00Z');
function game(id:string,date:string,a=10,b=8,rivalry='s',ms=180000):Game{
 return {id,rivalry_id:rivalry,revision:1,started_at:new Date(Date.parse(date)-ms).toISOString(),ended_at:date,goals:Array.from({length:a+b},(_,i)=>({id:`${id}-${i}`,actor_side:i<b?'b':'a',rung:'attacker',flags:[],elapsed_ms:ms*(i+1)/(a+b),occurred_at:date}))};
}
const records=(games:Game[],format:'all'|'singles'|'teams'='all')=>buildRecordBook(games,rivals,[],format,now);
it('uses every historical Pacific week, including Sunday/Monday boundaries',()=>{
 const data=[game('a','2026-11-23T07:59:00Z'),game('b','2026-11-23T08:05:00Z'),game('c','2026-11-24T19:00:00Z'),game('d','2026-12-02T19:00:00Z')];
 const r=records(data).find(r=>r.id==='playerWins')!;
 expect(r.featured).toMatchObject({value:2,label:'Josh',context:'Nov 23–Nov 29, 2026',gameIds:['b','c']});
 expect(r.previous).toBe(1);
 expect(records(data).find(r=>r.id==='weekGames')!.holders).toHaveLength(1);
});
it('excludes unknown team scorers and own goals from personal records without losing league goals or duplicating league time',()=>{
 const g=game('team','2026-12-02T19:00:00Z',10,8,'t');
 g.goals[8].lineup={a:{defense:'brooks',attack:'josh'},b:{defense:'andrew',attack:'andrew'}};
 g.goals[9].flags=['own_goal'];g.goals[9].lineup=g.goals[8].lineup;
 const result=records([g]);
 expect(result.find(r=>r.id==='playerGoals')!.candidates.map(c=>[c.label,c.value])).toEqual([['Andrew',8],['Josh',1]]);
 expect(result.find(r=>r.id==='weekGoals')!.featured!.value).toBe(18);
 expect(result.find(r=>r.id==='weekTime')!.featured!.value).toBe(180000);
 expect(result.find(r=>r.id==='playerTime')!.holders).toHaveLength(3);
});
it('rejects deleted, future, malformed, live, orphan and deleted-parent games',()=>{
 const good=game('good','2026-12-02T19:00:00Z');
 const bad=[{...good,id:'deleted',deleted_at:'yes'},{...good,id:'future',ended_at:'2027-01-01'},{...good,id:'live',ended_at:null},{...good,id:'bad-date',ended_at:'bad'},{...good,id:'orphan',rivalry_id:'missing'},{...good,id:'nan',goals:[{...good.goals[0],elapsed_ms:NaN}]}];
 expect(records([good,...bad]).find(r=>r.id==='weekGames')!.featured!.value).toBe(1);
 expect(buildRecordBook([good],[{...rivals[0],deleted_at:'yes'}],[], 'all',now).every(r=>!r.holders.length)).toBe(true);
});
it('requires full-length wins for quickest, preserves ties and manual featured choices, and rebuilds after deletion',()=>{
 const a=game('a','2026-12-01T19:00:00Z'),b=game('b','2026-12-02T19:00:00Z'),early=game('early','2026-12-03T19:00:00Z',2,0,'s',1000);
 a.goals.forEach(g=>g.flags=['dunk']);b.goals.forEach(g=>g.flags=['dunk']);
 const result=buildRecordBook([early,b,a],rivals,[{id:'dunks',game_id:'b',record_value:18,revision:1}],'all',now);
 expect(result.find(r=>r.id==='quickest')!.holders).toHaveLength(2);
 expect(result.find(r=>r.id==='dunks')!.featured!.gameIds).toEqual(['b']);
 const rebuilt=records([a,{...b,deleted_at:'yes'}]);
 expect(rebuilt.find(r=>r.id==='dunks')!.holders).toHaveLength(1);
});
it('counts distinct opponents once, resets streaks on a loss, and filters match formats',()=>{
 const data=[game('a','2026-12-01T19:00:00Z'),game('b','2026-12-02T19:00:00Z'),game('c','2026-12-03T19:00:00Z',8,10),game('d','2026-12-04T19:00:00Z'),game('e','2026-12-05T19:00:00Z',10,8,'t')];
 expect(records(data).find(r=>r.id==='streak')!.featured!.value).toBe(2);
 expect(records(data).find(r=>r.id==='opponents')!.featured!.value).toBe(2);
 expect(records(data,'singles').find(r=>r.id==='weekGames')!.featured!.value).toBe(4);
 expect(records(data,'teams').find(r=>r.id==='weekGames')!.featured!.value).toBe(1);
});
it('retains a zero-second three-goal record and reports no invented holders for empty data',()=>{
 const g=game('g','2026-12-01T19:00:00Z');g.goals.forEach(goal=>goal.elapsed_ms=1000);
 expect(records([g]).find(r=>r.id==='triple')!.featured!.value).toBe(0);
 expect(records([]).every(r=>!r.featured&&!r.setAt)).toBe(true);
});
it('uses the current career percentage and excludes draws and short careers',()=>{
 const games=Array.from({length:10},(_,i)=>game('win'+i,'2026-12-01T19:00:00Z'));
 const rate=(data:Game[])=>records(data).find(r=>r.id==='winRate')!;
 expect(rate([...games.slice(1),game('draw','2026-12-02T19:00:00Z',2,2)]).featured).toBeUndefined();
 expect(rate([...games,game('loss','2026-12-02T19:00:00Z',8,10)]).featured).toMatchObject({value:10/11,context:'10W–1L'});
});
it('keeps exact pairs across side changes, resets on a draw and counts each teammate once',()=>{
 const roster=(name:string)=>name.split(' and ').map(name=>({name,id:name.toLowerCase(),created_at:''}));
 const parents=[...rivals,...['Josh and Brooks','Andrew and Chris','Josh and Chris'].map((name,i)=>({
   id:'pair'+i,player_a:name,player_b:['Andrew and Chris','Brooks and Josh','Andrew and Brooks'][i],created_at:''
 })).map(r=>({...r,members:{a:roster(r.player_a),b:roster(r.player_b)}}))];
 const data=[0,1,2,0,0].map((i,n)=>game(String(n),'2026-12-02T19:00:00Z',i===1?8:10,i===1||n===3?10:8,'pair'+i));
 const result=buildRecordBook(data,parents,[],'teams',now);
 expect(result.find(r=>r.id==='pairStreak')!.featured).toMatchObject({value:2,gameIds:['0','1']});
 expect(result.find(r=>r.id==='partners')!.featured).toMatchObject({label:'Josh',value:2,gameIds:['0','2']});
});

it('ranks wins by total milliseconds ahead, including separate leads, not by percentage',()=>{
 const solo=game('solo','2026-12-01T19:00:00Z',10,8,'s',392136);
 solo.goals.at(-2)!.elapsed_ms=392136-7356;
 const pair=game('pair','2026-12-02T19:00:00Z',10,8,'t',600792);
 pair.goals.at(-2)!.elapsed_ms=600792-7413;
 // First goal is an own goal, putting A ahead for the first interval as well.
 const split=game('split','2026-12-03T19:00:00Z');
 split.goals[0].flags=['own_goal'];
 split.goals[8].actor_side='b';
 split.goals.at(-2)!.elapsed_ms=179000;
 const early=game('early','2026-12-01T19:00:00Z',1,0);
 const data=[early,split,pair,solo];
 const record=records(data).find(r=>r.id==='leastLead')!;
 expect(record.candidates.map(c=>c.value)).toEqual([7356,7413,11000]);
 expect(record.featured).toMatchObject({label:'Josh',gameIds:['solo']});
 expect(records(data,'teams').find(r=>r.id==='leastLead')?.featured?.label).toBe('Josh & Brooks');
 expect(records(data.filter(g=>g!==solo)).find(r=>r.id==='leastLead')?.featured?.value).toBe(7413);
});

it('keeps the short week separate and records a Sunday and Monday together after the switch',()=>{
 const games=[game('sat','2026-12-20T07:59:59Z'),game('sun','2026-12-20T08:00:00Z'),game('mon','2026-12-21T18:30:00Z')];
 const book=buildRecordBook(games,rivals,[],'all',Date.parse('2027-01-03T08:00:00Z'));
 const weeks=book.find(r=>r.id==='weekGames')!;
 expect(weeks.candidates.map(w=>[w.label,w.gameIds])).toEqual([
   ['Dec 20–Dec 26, 2026',['sun','mon']],['Dec 14–Dec 19, 2026',['sat']]
 ]);
});
