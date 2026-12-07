import { expect,it } from 'vitest';
import { assignGoalPlayer } from './goalAssignment';
import { defaultLineup,goalPlayer,validateLineup } from './participants';
import { creditedSide } from './stats';
import type { Goal,Player,Rivalry } from './types';
const p=(id:string):Player=>({id,name:id,created_at:''});
const rivalry:Rivalry={id:'r',player_a:'a and b',player_b:'c and d',created_at:'',members:{a:[p('a'),p('b')],b:[p('c'),p('d')]}};
const goal:Goal={id:'g',actor_side:'a',rung:'attacker',flags:['bank'],elapsed_ms:5000,occurred_at:'2026-12-06T10:00:05Z',lineup:defaultLineup(rivalry)};
it('reassigns the historical scorer on either team, keeps valid positions and leaves the live lineup alone',()=>{
 const original=JSON.stringify(goal);
 for(const [side,player] of [['a','a'],['b','d']] as const){
  const updated=assignGoalPlayer(goal,rivalry,side,player);
  expect(goalPlayer(updated,rivalry)).toBe(player);
  expect(()=>validateLineup(updated.lineup!,rivalry)).not.toThrow();
  expect(updated.elapsed_ms).toBe(5000);expect(updated.flags).toEqual(['bank']);
 }
 expect(JSON.stringify(goal)).toBe(original);
});
it('preserves a selected player across rung changes and credits own goals to the opposing team',()=>{
 const assigned=assignGoalPlayer({...goal,rung:'goalie',flags:['own_goal']},rivalry,'b','d');
 expect(goalPlayer(assigned,rivalry)).toBe('d');expect(creditedSide(assigned)).toBe('a');
 expect(()=>validateLineup(assigned.lineup!,rivalry)).not.toThrow();
});
it('supports legacy unassigned team goals without silently attributing them',()=>{
 const changed=assignGoalPlayer(goal,rivalry,'b',null);
 expect(goalPlayer(changed,rivalry)).toBeNull();
 expect(()=>assignGoalPlayer(goal,rivalry,'a','d')).toThrow();
});
