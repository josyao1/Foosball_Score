import { expect, it } from 'vitest';
import { comparePlayers, comparisonStats } from './playerComparison';
import type { Game, Player, Rivalry } from './types';
const p=(id:string):Player=>({id,name:id,created_at:''});
const r=(id:string,a:string[],b:string[]):Rivalry=>({id,player_a:a.join(' & '),player_b:b.join(' & '),created_at:'',members:{a:a.map(p),b:b.map(p)}});
const now=Date.parse('2026-12-03T20:00:00Z');
function g(id:string,rid:string,a:number,b:number,at='2026-12-01T20:00:00Z'):Game {
 return {id,rivalry_id:rid,revision:1,started_at:at,ended_at:new Date(Date.parse(at)+600000).toISOString(),goals:[...Array(a).fill('a'),...Array(b).fill('b')].map((side,i,arr)=>({id:`${id}-${i}`,actor_side:side,rung:'attacker',flags:[],elapsed_ms:(i+1)/arr.length*600000,occurred_at:at}))};
}
it('separates overall, direct and common-opponent records, with per-opponent denominators',()=>{
 const rivals=[r('ab',['a'],['b']),r('ac',['a'],['c']),r('bc',['b'],['c'])];
 const games=[g('1','ab',10,1),g('2','ac',10,8),g('3','ac',5,10),g('4','bc',10,2)];
 const m=comparePlayers(games,rivals,'a','b','all','solo',now);
 expect(m.left.played).toBe(3);expect(m.right.played).toBe(2);
 expect(m.h2h.left.wins).toBe(1);expect(m.h2h.right.losses).toBe(1);
 expect(m.common).toHaveLength(1);expect(m.common[0].left.played).toBe(2);
 expect(m.common[0].left.goals/m.common[0].left.played).toBe(7.5);
 expect(m.common[0].right.goals).toBe(10);
 expect(m.left.gpm).toBeCloseTo(25/30);
});
it('filters by Pacific period, excludes live/deleted/future games and same-side teammates',()=>{
 const rivals=[r('ab',['a'],['b']),r('team',['a','b'],['c','d'])];
 const old=g('old','ab',10,8,'2026-11-30T07:30:00Z');
 const games=[old,g('ok','ab',10,8),{...g('live','ab',1,0),ended_at:null},{...g('deleted','ab',10,0),deleted_at:'yes'},g('future','ab',10,8,'2027-01-01T20:00:00Z'),g('team','team',10,8)];
 expect(comparePlayers(games,rivals,'a','b','week','solo',now).left.played).toBe(1);
 expect(comparePlayers(games,rivals,'a','b','all','team',now).h2h.left.played).toBe(0);
});
it('does not turn unknown team goals into personal goals or dilute per-game scoring',()=>{
 const rival=r('team',['a','b'],['c','d']);
 const unknown=g('old','team',10,8);
 const known=g('new','team',10,8);known.goals=known.goals.map(goal=>({...goal,lineup:{a:{attack:'a',defense:'b'},b:{attack:'c',defense:'d'}}}));
 const m=comparePlayers([unknown,known],[rival],'a','c','all','team',now);
 expect(m.left.goals).toBe(10);expect(m.left.scoringGames).toBe(1);expect(m.left.unknownGoals).toBe(10);
 expect(m.left.gpm).toBeNull();expect(m.left.played).toBe(2);
});
it('has no invented percentages for empty samples and counts own goals separately',()=>{
 expect(comparisonStats([]).winRate).toBeNull();
 const rival=r('ab',['a'],['b']),game=g('own','ab',2,1);
 game.goals[0].flags=['own_goal'];
 const m=comparePlayers([game],[rival],'a','b','all','solo',now);
 expect(m.left.goals).toBe(1);expect(m.left.ownGoals).toBe(1);expect(m.left.against).toBe(2);
});
it('weights scoring pace by total timed minutes and omits untimed goals from the rate',()=>{
 const rival=r('ab',['a'],['b']),fast=g('fast','ab',10,0),slow=g('slow','ab',0,10),untimed=g('untimed','ab',10,2);
 fast.goals=fast.goals.map(goal=>({...goal,elapsed_ms:goal.elapsed_ms/5}));
 untimed.goals=untimed.goals.map(goal=>({...goal,elapsed_ms:0}));
 const m=comparePlayers([fast,slow,untimed],[rival],'a','b','all','solo',now);
 expect(m.left.goals).toBe(20);expect(m.left.timedGames).toBe(2);expect(m.left.gpm).toBeCloseTo(10/12);
});
it('uses credited opening goals and real deficits for pressure stats, with exactly two-goal finishes',()=>{
 const rival=r('ab',['a'],['b']);
 function ordered(id:string,sides:('a'|'b')[]){
  const game=g(id,'ab',0,0);
  game.goals=sides.map((side,i)=>({id:`${id}-${i}`,actor_side:side,rung:'middle',flags:[],elapsed_ms:(i+1)*1000,occurred_at:game.started_at}));
  return game;
 }
 const comeback=ordered('comeback',[...Array(3).fill('b'),...Array(10).fill('a'),...Array(5).fill('b')]);
 const closeLoss=ordered('loss',[...Array(8).fill('a'),...Array(10).fill('b')]);
 const oneGoal=ordered('one',[...Array(10).fill('a'),...Array(9).fill('b')]);
 const ownOpener=ordered('own',[...Array(2).fill('b'),...Array(10).fill('a')]);
 ownOpener.goals[0].flags=['own_goal']; // Credits a; a wins 11–1.
 const m=comparePlayers([comeback,closeLoss,oneGoal,ownOpener],[rival],'a','b','all','solo',now);
 expect(m.left.closeGames).toBe(2);expect(m.left.closeWins).toBe(1);
 expect(m.left.comebackWins).toBe(1);expect(m.left.comeback).toBe(3);
 expect(m.left.openingGames).toBe(3);expect(m.left.openingWins).toBe(2);
 expect(m.right.openingGames).toBe(1);expect(m.right.openingWins).toBe(0);
 expect(m.left.biggestRun).toBe(10);
});
