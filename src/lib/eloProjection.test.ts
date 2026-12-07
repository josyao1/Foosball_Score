import { expect,it } from 'vitest';
import { eloRatings } from './elo';
import { projectSoloElo, projectLiveElo } from './eloProjection';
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

it.each([[1,1],[1,2],[2,1],[2,2]])('live %iv%i projections match completed-game ratings for both possible finishes', (aSize,bSize)=>{
 const players=['a','b','c','d'].map(p);
 const rivalry:Rivalry={id:'live-r',player_a:'black',player_b:'white',created_at:'',members:{a:players.slice(0,aSize),b:players.slice(aSize,aSize+bSize)}};
 const rs=[...rivals,rivalry];
 const games=[game('old','ab',10,5),{...game('live','live-r',9,8),ended_at:null}];
 const baseline=eloRatings(games,rs,players,'all',now),copy=JSON.stringify(baseline.fit);
 const preview=projectLiveElo(baseline.fit,rivalry,{a:9,b:8})!;
 expect(preview.aFinal).toEqual({a:10,b:8});expect(preview.bFinal).toEqual({a:9,b:11});
 for(const [changes,finish] of [[preview.leftWins,preview.aFinal],[preview.rightWins,preview.bFinal]] as const){
  const result=eloRatings([games[0],{...game('finished','live-r',finish.a,finish.b),ended_at:'2026-12-03T19:00:00Z'}],rs,players,'all',now);
  const impact=result.impacts.get('finished')!;
  for(const [i,change] of impact.changes.entries())expect(changes[i].after).toBeCloseTo(change.after,6);
 }
 expect(JSON.stringify(baseline.fit)).toBe(copy);
 expect(baseline.gameCount).toBe(1);
 expect(projectLiveElo(baseline.fit,rivalry,{a:12,b:12})!.aFinal).toEqual({a:14,b:12});
});

it('starts with 10–5 and advances each scenario only when that finish becomes impossible',()=>{
 const {fit}=eloRatings([],rivals,[],'all',now);
 for(const n of [0,3,5]){
  const preview=projectLiveElo(fit,rivals[0],{a:n,b:n})!;
  expect(preview.aFinal).toEqual({a:10,b:5});expect(preview.bFinal).toEqual({a:5,b:10});
 }
 const asymmetric=projectLiveElo(fit,rivals[0],{a:6,b:3})!;
 expect(asymmetric.aFinal).toEqual({a:10,b:5});expect(asymmetric.bFinal).toEqual({a:8,b:10});
 const close=projectLiveElo(fit,rivals[0],{a:8,b:8})!;
 expect(close.aFinal).toEqual({a:10,b:8});expect(close.bFinal).toEqual({a:8,b:10});
 const deuce=projectLiveElo(fit,rivals[0],{a:9,b:9})!;
 expect(deuce.aFinal).toEqual({a:11,b:9});expect(deuce.bFinal).toEqual({a:9,b:11});
});
