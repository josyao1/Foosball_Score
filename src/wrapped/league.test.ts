import { expect,it } from 'vitest';
import { leagueReview } from './league';
import type {Game,Rivalry,Side} from '../lib/types';

const end=Date.parse('2026-12-31T22:00:00Z');
const rivals:Rivalry[]=[['a','b'],['b','c'],['c','a'],['a and b','c and d']].map(([player_a,player_b],i)=>({
  id:String(i),player_a,player_b,created_at:'',
  members:i===3?{a:['a','b'],b:['c','d']}:undefined
})).map(r=>{
 const member=(name:string)=>({name,id:name,created_at:''});
 return {...r,members:r.members?{a:r.members.a.map(member),b:r.members.b.map(member)}:undefined};
});
function match(minutes:number,pair:number,sides='aaaaaaaaaa'):Game{
  const finish=end+minutes*60000;
  return {id:String(minutes),started_at:new Date(finish-60000).toISOString(),ended_at:new Date(finish).toISOString(),
    revision:1,rivalry_id:String(pair),goals:[...sides].map((s,i)=>({id:String(i),actor_side:s as Side,
      rung:'middle',elapsed_ms:1000*(i+1),flags:[],occurred_at:''}))};
}
const recap=(games:Game[])=>leagueReview({games,rivalries:rivals},Date.parse('2027-01-15'));

it('finds the tightest chronological three-way loop, even across rematches',()=>{
  const r=recap([match(9,2),match(1,0),match(4,1),match(7,0),match(8,1)]);
  expect(r.loop?.games.map(g=>g.id)).toEqual(['7','8','9']);
  expect(r.loop?.span).toBe(120000);
  expect(recap([match(1,0),match(2,0,'bbbbbbbbbb'),match(3,0)]).loop).toBeUndefined();
});
it('records each first-to result once, from the real winner’s perspective',()=>{
  const r=recap([match(0,0,'bbbbbaaaaaaaaaa'),match(1,3,'ab'.repeat(9)+'baaa'),match(2,0)]);
  expect(r.flips).toEqual([1,1,1,1,1,0,0,0,0,1]);
  expect(r.comebacks[0]).toMatchObject({game:{score:'10–5'},deficits:[1,2,3,4,5,0,0,0,0,0]});
  expect(r.comebacks[1].deficits[9]).toBe(1);
  expect(r.reached[9]).toBe(3);
});
it('uses finished games before the reset, excludes deleted results and counts each game once',()=>{
  const r=recap([match(0,0),match(59,1),match(60,2),match(600,2),{...match(40,0),deleted_at:'yes'}]);
  expect(r.count).toBe(3);
  expect(r.peak.map(g=>g.id)).toEqual(['0','59','60']);
  expect(r.goals).toBe(30);
  expect(r.rollCall).toEqual([]);
});
it('shows each division scorer once in the shortest run, including intervening goals in the span',()=>{
  const games=Array.from({length:20},(_,i)=>match(i,i<10?0:1));
  // A and B both scored, C qualified but never scored. An own goal and an
  // unassigned doubles goal do not complete the set.
  const own=match(20,2,'bbbbbbbbbb');
  own.goals[0].flags=['own_goal'];
  own.goals[0].actor_side='a';
  const unknown=match(21,3,'bbbbbbbbbb');
  expect(recap([...games,own,unknown]).rollCall).toEqual([]);
  const next=match(40,2,'aabaaaaaaaa');
  for(const game of [games[19],next]){
    for(const goal of game.goals)goal.occurred_at=new Date(Date.parse(game.started_at)+goal.elapsed_ms).toISOString();
  }
  const run=recap([...games,next]).rollCall;
  expect(run.map(({shot,gameNumber})=>[shot.name,shot.number,gameNumber])).toEqual([
    ['b',200,20],['c',201,21],['a',203,21]
  ]);
  expect(run.map(({runGoal,playMs,elapsedMs})=>[runGoal,playMs,elapsedMs])).toEqual([
    [1,0,0],[2,1000,1251000],[4,3000,1253000]
  ]);
});
it('uses the busiest Pacific calendar day across UTC midnight, keeping the first tied day',()=>{
  const r=recap([match(-1440,0),match(-840,0),match(-841,0),match(0,0)]);
  expect(r.days).toBe(2);
  expect(r.peak.map(g=>g.id)).toEqual(['-1440','-841']);
});
it('credits a save on an own goal but never gives the scorer a first goal for it',()=>{
  const game=match(1,0,'bbbbbbbbbaaaaaaaaaaa');
  game.goals[9].actor_side='b';
  game.goals[9].flags=['own_goal'];
  const r=recap([game]);
  expect(r.saveGames[0].winnerSaves).toBe(9);
  expect(r.saveGames[0].game.score).toBe('11–9');
  expect(r.cast.find(p=>p.name==='a')?.first?.number).toBe(11);
});
it('counts own goals for the credited side and skips targets a short game never reached',()=>{
  const game=match(0,3,'b'.repeat(10));
  game.goals[0].flags=['own_goal'];
  const r=recap([game,match(600,0,'abbbbbbbbbb')]);
  expect(r.flips).toEqual([1,0,0,0,0,0,0,0,0,0]);
  expect(r.comebacks[0].game.winners).toEqual(['c','d']);
  expect(r.reached[9]).toBe(0);
});
it('counts both sides at deuce and keeps team saves together',()=>{
  // B saves at 9–8 and 10–9, then A saves at 10–11 and wins.
  const r=recap([match(1,3,'ab'.repeat(9)+'abbaaa')]);
  expect(r.saveGames).toMatchObject([{winnerSaves:1,loserSaves:2}]);
  expect(r.saved).toBe(3);
  expect(r.closeCalls).toBe(1);
  expect(r.rescuers).toMatchObject([{names:['c','d'],wins:0,total:2},{names:['a','b'],wins:1,total:1}]);
});
it('credits only the first two unassigned Josh and Brooks shots in Credits',()=>{
  const game=match(1,0);
  const rivalry={...rivals[0],player_a:'Josh and Brooks'};
  const r=leagueReview({games:[game],rivalries:[rivalry]},end+60000);
  expect(r.cast.map(p=>p.first?.number)).toEqual([1,2,undefined]);
  expect(r.milestones[0].shots[0].name).toBe('Josh & Brooks');
  expect(game).toEqual(match(1,0));
  expect(recap([match(1,3)]).cast.every(p=>!p.first)).toBe(true);
});
it('tracks milestones while counting each physical goal and each minute only once',()=>{
  const g=match(0,0,'ab'.repeat(9)+'aa');
  g.goals[0].flags=['bank','dunk'];
  g.goals[1].flags=['own_goal'];
  g.goals[1].actor_side='a';
  const r=recap([g]);
  expect(r.milestones.map(t=>[t.label,t.total])).toEqual([
    ['Goals',20],['Dunks',1],['Banks',1],['Own goals',1],['Match points saved',1],['Game-winners',1]
  ]);
  expect(r.milestones.at(-1)?.shots[0]).toMatchObject({name:'a',number:1,score:'11–9'});
  expect(r.time).toBe(20000);
  expect(r.playerTime).toBe(40000);
});

it('prefers a longer circle, with one win and one loss per player in order',()=>{
  const games=[match(1,0),match(2,1),match(3,2),match(4,4),match(5,5),match(6,3)];
  const rivalries=[...rivals,{...rivals[0],id:'4',player_a:'c',player_b:'d'},
    {...rivals[0],id:'5',player_a:'d',player_b:'a'}];
  const {loop}=leagueReview({games:games.reverse(),rivalries},end+600000);
  expect(loop?.games.map(g=>g.winners[0])).toEqual(['a','b','c','d']);
  expect(loop?.games.map(g=>g.losers[0])).toEqual(['b','c','d','a']);
  expect(loop?.span).toBe(240000);
});
