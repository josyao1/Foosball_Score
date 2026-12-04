import { expect,it } from 'vitest';
import { eloRatings } from './elo';
import { projectSoloElo } from './eloProjection';
import type { Game,Player,Rivalry } from './types';
const p=(id:string):Player=>({id,name:id,created_at:''});
const rivals:Rivalry[]=[{id:'ab',player_a:'a',player_b:'b',members:{a:[p('a')],b:[p('b')]},created_at:''},{id:'bc',player_a:'b',player_b:'c',members:{a:[p('b')],b:[p('c')]},created_at:''}];
const game=(id:string,rid:string,a:number,b:number):Game=>({id,rivalry_id:rid,revision:1,started_at:'2026-12-01T20:00:00Z',ended_at:'2026-12-01T20:10:00Z',goals:[...Array(a).fill('a'),...Array(b).fill('b')].map((side,i)=>({id:String(i),actor_side:side,rung:'attacker',flags:[],elapsed_ms:i*1000,occurred_at:''}))});
const now=Date.parse('2026-12-03T20:00:00Z');
it('matches actually adding the hypothetical result, including opponent-network effects, without mutating data',()=>{
 const games=[game('one','ab',10,1),game('two','bc',10,8)],data=eloRatings(games,rivals,[],'all',now),copy=JSON.stringify(data.fit);
 const preview=projectSoloElo(data.fit,'a','b',5)!;
 for(const [outcome,scores] of [['leftWins',[10,5]],['rightWins',[5,10]]] as const){
  const after=eloRatings([...games,{...game('next','ab',scores[0],scores[1]),ended_at:'2026-12-03T19:00:00Z'}],rivals,[],'all',now);
  for(const [i,id] of ['a','b'].entries())expect(preview[outcome][i].after).toBeCloseTo(after.rows.find(r=>r.player.id===id)!.rating,6);
 }
 expect(preview.expected).toBeGreaterThan(.5);expect(JSON.stringify(data.fit)).toBe(copy);expect(games).toHaveLength(2);
});
it('handles reversed sides, margin caps, equal priors and invalid players',()=>{
 const data=eloRatings([],rivals,[],'all',now),normal=projectSoloElo(data.fit,'a','b',2)!;
 expect(normal.expected).toBe(.5);expect(normal.leftWins[0].delta).toBeCloseTo(-normal.leftWins[1].delta);
 expect(projectSoloElo(data.fit,'a','b',20)!.leftWins).toEqual(projectSoloElo(data.fit,'a','b',10)!.leftWins);
 expect(projectSoloElo(data.fit,'b','a',2)!.rightWins[1].after).toBeCloseTo(normal.leftWins[0].after);
 expect(projectSoloElo(data.fit,'a','a',2)).toBeNull();expect(projectSoloElo(data.fit,'missing','b',2)).toBeNull();
});
