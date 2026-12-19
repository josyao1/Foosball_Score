import { expect, it } from 'vitest';
import { fullPlayerProfile } from './playerProfile';
import type { Game, Rivalry } from './types';
const now=Date.parse('2026-12-02T12:00:00Z');
const rivalries:Rivalry[]=[
 {id:'solo',player_a:'Josh',player_b:'Andrew',created_at:''},
 {id:'team',player_a:'Josh and Brooks',player_b:'Andrew',created_at:''},
 {id:'pair',player_a:'Andrew',player_b:'Josh',created_at:'',members:{a:[{id:'andrew',name:'Andrew',created_at:''},{id:'max',name:'Max',created_at:''}],b:[{id:'josh',name:'Josh',created_at:''}]}},
];
function game(id:string,rivalry_id:string,sequence:string):Game {
 return {id,rivalry_id,revision:1,started_at:'2026-12-01T12:00:00Z',ended_at:'2026-12-01T12:01:00Z',goals:[...sequence].map((side,i)=>({id:String(i),actor_side:side as 'a'|'b',rung:'attacker',flags:[],elapsed_ms:(i+1)*6000,occurred_at:''}))};
}
it('retains shared legacy credit and separates solo-side games from playing with a teammate',()=>{
 const model=fullPlayerProfile([game('s','solo','aaabb'),game('t','team','aaaab'),game('p','pair','aabbbb')],rivalries,[],'josh',now)!;
 expect(model.passport.goals).toBe(9); // 3 solo + 2 legacy shared + 4 against a pair.
 expect(model.solo).toMatchObject({played:2,wins:2,losses:0});
 expect(model.team).toMatchObject({played:1,wins:1,losses:0});
 expect(model.passport.played).toBe(3);
});
it('excludes live, deleted, orphaned, invalid and future games from every profile section',()=>{
 const valid=game('valid','solo','aabb');
 const games=[valid,{...valid,id:'deleted',deleted_at:'yes'},{...valid,id:'live',ended_at:null},{...valid,id:'future',ended_at:'2027-01-01'},{...valid,id:'invalid',ended_at:'bad'},{...valid,id:'orphan',rivalry_id:'missing'},{...valid,id:'deleted-parent',rivalry_id:'deleted-parent'}];
 const model=fullPlayerProfile(games,[...rivalries,{...rivalries[0],id:'deleted-parent',deleted_at:'yes'}],[],'JOSH'.toLowerCase(),now)!;
 expect(model.entries.map(entry=>entry.game.id)).toEqual(['valid']);
 expect(model.passport.played).toBe(1);
 expect(model.solo).toMatchObject({wins:0,losses:0,draws:1,rate:null});
 expect(model.chemistry.singles[0].played).toBe(1);
});
it('supports registered players without games and unknown profile keys',()=>{
 expect(fullPlayerProfile([],[],[{id:'new',name:'New player',created_at:''}],'new',now)?.passport.played).toBe(0);
 expect(fullPlayerProfile([],rivalries,[],null,now)).toBeNull();
 expect(fullPlayerProfile([],rivalries,[],'missing',now)).toBeNull();
});
it('uses only timed solo-side games for rung and special rates, including zero-goal time',()=>{
 const solo=game('s','solo','aaabb');
 solo.goals[0].flags=['own_goal'];
 solo.goals[1].flags=['dunk','bank'];solo.goals[1].rung='goalie';
 const zero=game('z','solo','bbbbb');
 const team=game('t','team','aaaaaaaaaa');
 const missingTime={...game('m','solo','aaaaaaaaaa'),goals:game('m','solo','aaaaaaaaaa').goals.map(goal=>({...goal,elapsed_ms:0}))};
 const model=fullPlayerProfile([solo,zero,team,missingTime],rivalries,[],'josh',now)!;
 expect(model.efficiency).toMatchObject({games:2,ms:60000,goals:2,dunks:1,banks:1,ownGoals:1,rungs:{goalie:1,attacker:1,middle:0,defender:0}});
});
it('measures rarity by distinct active players and Hall appearances within the global current top twenty',()=>{
 const win=game('win','solo','aaaaaaaaaa');
 const repeated=game('repeat','solo','aaaaaaaaaa');
 const model=fullPlayerProfile([win,repeated],rivalries,[{id:'inactive',name:'Inactive',created_at:''}],'josh',now)!;
 const perfect=model.rare.find(a=>a.id==='perfect')!;
 expect(perfect).toMatchObject({owners:1,times:2});
 expect(model.activePlayers).toBe(2);
 expect(model.hall.map(entry=>entry.rank)).toEqual([1,2]);
 expect(fullPlayerProfile([win,repeated],rivalries,[],'andrew',now)!.hall).toHaveLength(2); // Participation, not just wins.
});

it('keeps career matchups from both seasons on profiles',()=>{
 const games=Array.from({length:10},(_,i)=>game('old'+i,'solo','a'));
 const later={...game('later','solo','b'),started_at:'2027-01-11T08:01:00Z',ended_at:'2027-01-11T08:02:00Z'};
 const model=fullPlayerProfile([...games,later],rivalries,[],'josh',Date.parse('2027-01-12T08:00:00Z'))!;
 expect(model.division).toMatchObject({ownWins:10,ownLosses:1});
 expect(model.solo).toMatchObject({wins:10,losses:1});
});
