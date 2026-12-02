import { expect, it } from 'vitest';
import { personalTrends } from './personalTrends';
import type { Game, Rivalry } from './types';
const now=Date.parse('2026-12-02T20:00:00Z');
const solo:Rivalry={id:'r',player_a:'Josh',player_b:'Chris',created_at:''};
function game(id:number, seq='aab', minutes=2):Game {
 const ended_at=new Date(now-id*86400000).toISOString();
 return {id:String(id),rivalry_id:'r',revision:1,started_at:ended_at,ended_at,goals:[...seq].map((side,i)=>({id:String(i),actor_side:side as 'a'|'b',rung:'attacker',flags:[],elapsed_ms:(i+1)/seq.length*minutes*60000,occurred_at:ended_at}))};
}
it('compares nonoverlapping five-game windows with weighted pace and goal share',()=>{
 const games=[game(0,'aaaaaaaa',2),...Array.from({length:4},(_,i)=>game(i+1,'aabbbbbbbb',8)),...Array.from({length:5},(_,i)=>game(i+5,'aaab',3)),game(10,'aaaaaaaaaa',1)];
 const t=personalTrends(games,[solo],'josh',now);
 expect(t.entries.map(g=>g.game.id)).toEqual(Array.from({length:10},(_,i)=>String(i)));
 expect(t.current.pace).toBeCloseTo(16/34);
 expect(t.previous.pace).toBe(1);
 expect(t.current.share).toBeCloseTo(16/48*100);
 expect(t.previous.share).toBe(75);
 expect(t.paceDelta).toBeCloseTo(16/34-1);
 expect(t.current.rungs.attacker).toBe(16);
});
it('does not claim a trend from an incomplete baseline',()=>{
 for(const count of [0,1,5,9]) {
  const t=personalTrends(Array.from({length:count},(_,i)=>game(i)),[solo],'josh',now);
  expect(t.comparable).toBe(false);expect(t.paceDelta).toBeNull();expect(t.shareDelta).toBeNull();
 }
});
it('excludes team-side and invalid history but includes the solo side of 1v2',()=>{
 const team={...solo,id:'team',player_a:'Josh and Brooks'};
 const games=[game(0),{...game(1),rivalry_id:'team'},{...game(2),deleted_at:'yes'}, {...game(3),ended_at:null},game(-1),{...game(4),rivalry_id:'missing'},{...game(5),ended_at:'invalid'}];
 expect(personalTrends(games,[solo,team],'josh',now).entries.map(g=>g.game.id)).toEqual(['0']);
 expect(personalTrends(games,[solo,team],'chris',now).entries.map(g=>g.game.id)).toEqual(['0','1']);
 expect(personalTrends(games,[{...solo,deleted_at:'yes'},team],'josh',now).current.count).toBe(0);
});
it('separates personal goals from score share and includes zero-goal time',()=>{
 const own=game(0,'aaaab',2);own.goals[0].flags=['own_goal'];own.goals[1].rung='goalie';own.goals[2].rung='defender';own.goals[3].rung='middle';
 const zero=game(1,'bbb',4);
 const t=personalTrends([own,zero],[solo],'josh',now);
 expect(t.current.pace).toBe(0.5);expect(t.current.share).toBe(3/8*100);
 expect(t.current.rungs).toEqual({attacker:0,middle:1,defender:1,goalie:1});
});
it('keeps untimed games in the window but omits their pace and suppresses a pace comparison',()=>{
 const games=Array.from({length:10},(_,i)=>game(i));games[0]=game(0,'aaaa',0);
 const t=personalTrends(games,[solo],'josh',now);
 expect(t.entries[0].pace).toBeNull();expect(t.current.timedCount).toBe(4);
 expect(t.current.pace).toBe(1);expect(t.paceDelta).toBeNull();expect(t.shareDelta).not.toBeNull();
});

it('builds six rolling windows with endpoints exactly matching the weighted group figures',()=>{
 const games=Array.from({length:10},(_,i)=>game(i,'a'.repeat(i+1)+'bbb',i%2?8:2));
 const t=personalTrends(games,[solo],'josh',now);
 expect(t.rolling).toHaveLength(6);
 expect(t.rolling[0]).toEqual(t.previous);
 expect(t.rolling[5]).toEqual(t.current);
 // Second point replaces oldest game 9 with game 4; weighting uses their minutes.
 expect(t.rolling[1].pace).toBeCloseTo((9+8+7+6+5)/(2+8+2+8+2));
 expect(t.rolling.every(window=>window.count===5)).toBe(true);
 expect(personalTrends(games.slice(0,3),[solo],'josh',now).rolling).toHaveLength(1);
});
