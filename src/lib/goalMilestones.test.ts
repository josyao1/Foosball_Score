import { expect, it } from 'vitest';
import { careerGoalMilestones } from './goalMilestones';
import type { Game, Rivalry } from './types';
const r:Rivalry={id:'r',player_a:'josh',player_b:'brooks',created_at:'2026-01-01'};
const game=(id:string,n:number,day=1):Game=>({id,rivalry_id:'r',revision:1,started_at:`2026-11-${String(day).padStart(2,'0')}T18:00:00Z`,ended_at:`2026-11-${String(day).padStart(2,'0')}T18:10:00Z`,goals:Array.from({length:n},(_,i)=>({id:`${id}-${i}`,actor_side:'a',rung:'middle',flags:[],elapsed_ms:i*1000,occurred_at:'2026-11-01T18:00:00Z'}))});
it('marks the crossing game at each 100 goals, even if it ends above the threshold',()=>{
 const games=[game('before',98),game('cross',5,2),game('later',97,3),game('after',1,4)];
 const result=careerGoalMilestones(games.reverse(),[r]);
 expect(result.get('before')).toBeUndefined();
 expect(result.get('cross')).toEqual([{playerId:'josh',name:'josh',total:100}]);
 expect(result.get('later')?.[0].total).toBe(200);
 expect(result.get('after')).toBeUndefined();
});
it('excludes own goals, unfinished games, and archived games or rivalries',()=>{
 const before=game('before',98),own=game('own',2,2);own.goals.forEach(g=>g.flags=['own_goal']);
 const next=game('next',1,4);
 const result=careerGoalMilestones([before,own,{...game('live',50,2),ended_at:null},{...game('deleted',50,2),deleted_at:'2026-11-01'},next,{...game('other',50,2),rivalry_id:'deleted'}],[r,{...r,id:'deleted',deleted_at:'2026-11-01'}]);
 expect(result.size).toBe(0);
});
it('uses each scorer’s goal-time lineup in doubles and includes solo versus doubles',()=>{
 const member=(id:string)=>({id,name:id,created_at:'2026-01-01'});
 const solo={...r,members:{a:[member('josh')],b:[member('brooks'),member('max')]}};
 const team={...r,id:'team',members:{a:[member('josh'),member('frank')],b:[member('brooks')]}};
 const crossing={...game('cross',3,2),rivalry_id:'team'};
 crossing.goals=crossing.goals.map((g,i)=>({...g,lineup:{a:{attack:i===0?'frank':'josh',defense:i===0?'josh':'frank'},b:{attack:'brooks',defense:'brooks'}}}));
 expect(careerGoalMilestones([game('before',98),crossing],[solo,team]).get('cross')).toEqual([{playerId:'josh',name:'josh',total:100}]);
});
it('matches existing profile totals for older unattributed doubles goals',()=>{
 const team={...r,members:{a:[{id:'josh',name:'josh',created_at:''},{id:'frank',name:'frank',created_at:''}],b:[{id:'brooks',name:'brooks',created_at:''}]}};
 const result=careerGoalMilestones([game('before',199),game('cross',1,2)],[team]);
 expect(result.get('cross')?.map(m=>[m.name,m.total])).toEqual([['josh',100],['frank',100]]);
});
