import { describe, expect, it } from 'vitest';
import { eloDelta, eloRatings } from './elo';
import type { Game, Player, Rivalry } from './types';
const now=Date.parse('2026-12-02T20:00:00Z');
const p=(id:string):Player=>({id,name:id,created_at:''});
const r=(id:string,a:string[],b:string[]):Rivalry=>({id,player_a:a.join(' and '),player_b:b.join(' and '),created_at:'',members:{a:a.map(p),b:b.map(p)}});
function g(id:string,rivalry_id:string,a:number,b:number,at='2026-12-01T20:00:00Z'):Game {
 return {id,rivalry_id,revision:1,started_at:at,ended_at:new Date(Date.parse(at)+60000).toISOString(),goals:[...Array(a).fill('a'),...Array(b).fill('b')].map((side,i)=>({id:`${id}-${i}`,actor_side:side,rung:'attacker',flags:[],elapsed_ms:(i+1)*1000,occurred_at:at}))};
}
const solo=r('solo',['a'],['b']);
const get=(data:ReturnType<typeof eloRatings>,id:string)=>data.rows.find(row=>row.player.id===id)!;
describe('Schedule-adjusted Elo',()=>{
 it('matches an independent scalar solution for a symmetric first win',()=>{
  const data=eloRatings([g('one','solo',10,8)],[solo],[],'all',now);
  // Gaussian prior + one logistic win has a unique symmetric stationary point.
  const scale=400/Math.log(10),precision=(scale/200)**2;
  let lo=0,hi=10;for(let i=0;i<100;i++){const x=(lo+hi)/2; if(precision*x-1/(1+Math.exp(2*x))>0)hi=x;else lo=x;}
  expect(get(data,'a').rating).toBeCloseTo(1500+(lo+hi)/2*scale,7);
  expect(get(data,'b').rating).toBeCloseTo(3000-get(data,'a').rating,7);
 });
 it('requires a completed 1v1 in every table, without banning a name permanently',()=>{
  const pair=r('pair',['alex','emos'],['c']),single=r('single',['alex'],['c']);
  const team=g('team','pair',10,4);
  expect(eloRatings([team],[pair,single],[],'all',now).rows).toEqual([]);
  const games=[team,g('qualify','single',10,8)];
  for(const mode of ['all','solo','team'] as const){
   expect(eloRatings(games,[pair,single],[],mode,now).rows.map(row=>row.player.id).sort()).toEqual(['alex','c']);
  }
  expect(eloRatings([{...games[1],deleted_at:'yes'},team],[pair,single],[],'all',now).rows).toEqual([]);
 });
 it('keeps team-only opponents in the fit even while they are hidden',()=>{
  const pair=r('pair',['a','emos'],['b']);
  const before=eloRatings([g('1','solo',10,8)],[solo,pair],[],'all',now);
  const after=eloRatings([g('1','solo',10,8),g('2','pair',0,10)],[solo,pair],[],'all',now);
  expect(get(after,'a').rating).toBeLessThan(get(before,'a').rating);
  expect(after.rows.some(row=>row.player.id==='emos')).toBe(false);
  expect(after.impacts.get('2')!.changes.map(c=>c.player.id)).toContain('emos');
 });
 it('fits the same final ratings regardless of result order and propagates opponent strength',()=>{
  const rivals=[solo,r('bc',['b'],['c']),r('cd',['c'],['d'])];
  const games=[g('1','solo',10,1),g('2','bc',10,1),g('3','cd',10,1)];
  const baseline=eloRatings([games[0]],rivals,[],'all',now);
  const data=eloRatings(games,rivals,[],'all',now);
  expect(get(data,'a').rating).toBeGreaterThan(get(baseline,'a').rating);
  expect(data.rows.map(row=>row.player.id)).toEqual(['a','b','c','d']);
  const reordered=games.map((game,i)=>({...game,started_at:`2026-12-01T20:0${3-i}:00Z`,ended_at:`2026-12-01T20:0${3-i}:59Z`}));
  const other=eloRatings(reordered,rivals,[],'all',now);
  for(const row of data.rows)expect(get(other,row.player.id).rating).toBeCloseTo(row.rating,6);
  expect(eloRatings([...games].reverse(),rivals,[],'all',now).rows).toEqual(data.rows);
 });
 it('weights decisive wins more than close wins without uncapped blowout inflation',()=>{
  const close=eloRatings([g('1','solo',10,8)],[solo],[],'all',now);
  const decisive=eloRatings([g('1','solo',10,1)],[solo],[],'all',now);
  expect(get(decisive,'a').rating).toBeGreaterThan(get(close,'a').rating);
  const shutout=eloRatings([g('1','solo',10,0)],[solo],[],'all',now);
  expect(get(eloRatings([g('1','solo',20,0)],[solo],[],'all',now),'a').rating).toBeCloseTo(get(shutout,'a').rating,7);
  expect(shutout.impacts.get('1')!.marginMultiplier).toBe(2);
 });
 it('counts draws correctly and shrinks disconnected small samples without nonfinite ratings',()=>{
  const data=eloRatings([g('draw','solo',8,8)],[solo],[p('new')],'all',now);
  expect(get(data,'a')).toMatchObject({rating:1500,draws:1,wins:0,losses:0,rank:1});
  expect(get(data,'b').rank).toBe(1);expect(data.rows.some(row=>row.player.id==='new')).toBe(false);
  expect(data.risers).toHaveLength(0);expect(eloDelta(-.001)).toBe('0.0');
  const sweep=eloRatings(Array.from({length:60},(_,i)=>g(String(i),'solo',10,0)),[solo],[],'all',now);
  expect(sweep.rows.every(row=>Number.isFinite(row.rating))).toBe(true);
 });
 it('separates strict 1v1, strict 2v2 and uneven records in every rating mode',()=>{
  const rivals=[solo,r('pair',['a','c'],['b','d']),r('uneven',['a'],['b','c'])];
  const games=[g('1','solo',10,8),g('2','pair',8,10),g('3','uneven',10,10)];
  for(const mode of ['all','solo','team'] as const){
   const row=get(eloRatings(games,rivals,[],mode,now),'a');
   expect(row.records.singles).toEqual({played:1,wins:1,losses:0,draws:0});
   expect(row.records.doubles).toEqual({played:1,wins:0,losses:1,draws:0});
   expect(row.records.uneven).toEqual({played:1,wins:0,losses:0,draws:1});
  }
  expect(eloRatings(games,rivals,[],'solo',now).gameCount).toBe(1);
  expect(eloRatings(games,rivals,[],'team',now).gameCount).toBe(2);
 });
 it('dampens team results and gives identical partners identical credit',()=>{
  const pair=r('pair',['a','b'],['c']);
  const data=eloRatings([g('one','pair',10,8)],[pair],[],'all',now);
  const changes=data.impacts.get('one')!.changes;
  expect(changes[0].expected).toBeCloseTo(.6400649998028851);
  expect(changes[0].delta).toBeCloseTo(changes[1].delta,7);
  expect(changes[2].delta).toBeCloseTo(-2*changes[0].delta,7);
  expect(changes[0].delta).toBeLessThan(eloRatings([g('1','solo',10,8)],[solo],[],'all',now).impacts.get('1')!.changes[0].delta);
 });
 it('measures Monday changes including indirect changes for players who did not play',()=>{
  const bc=r('bc',['b'],['c']);
  const sunday=g('sun','solo',10,1,'2026-11-30T07:58:59Z'),monday=g('mon','bc',10,1,'2026-11-30T07:59:00Z');
  const before=eloRatings([sunday],[solo,bc],[],'all',now),after=eloRatings([sunday,monday],[solo,bc],[],'all',now);
  expect(after.weekStart).toBe(Date.parse('2026-11-30T08:00:00Z'));
  expect(get(after,'a').weekGames).toBe(0);
  expect(get(after,'a').weekDelta).toBeCloseTo(get(after,'a').rating-get(before,'a').rating,7);
  expect(get(after,'a').history.at(-1)).toMatchObject({gameId:'mon',participated:false});
  expect(after.risers.some(row=>row.player.id==='a')).toBe(true);
  expect(after.impacts.get('sun')).toEqual(before.impacts.get('sun')); // No look-ahead.
 });
 it('excludes deleted, live, future, malformed, orphaned and overlapping-roster games',()=>{
  const valid=g('ok','solo',10,8);
  const games=[valid,{...valid,id:'deleted',deleted_at:'yes'},{...valid,id:'live',ended_at:null},g('future','solo',10,8,'2027-01-01T00:00:00Z'),{...valid,id:'bad',ended_at:'bad'},{...valid,id:'start',started_at:'bad'},{...valid,id:'backwards',started_at:'2027-01-01T00:00:00Z'},{...valid,id:'orphan',rivalry_id:'missing'},g('duplicate','dup',10,8),g('overlap','overlap',10,8),g('parent','deleted',10,8)];
  const rivals=[solo,r('dup',['a','a'],['b']),r('overlap',['a'],['a']),{...solo,id:'deleted',deleted_at:'yes'}];
  expect([...eloRatings(games,rivals,[],'all',now).impacts.keys()]).toEqual(['ok']);
 });
 it('credits own goals to the other side and recalculates later fits after corrections',()=>{
  const first=g('1','solo',10,8),second=g('2','solo',10,8),original=eloRatings([first,second],[solo],[],'all',now);
  const corrected={...first,goals:first.goals.map(goal=>goal.actor_side==='a'?{...goal,flags:['own_goal' as const]}:goal)};
  const after=eloRatings([corrected,second],[solo],[],'all',now);
  expect(get(after,'a').losses).toBe(1);
  expect(after.impacts.get('2')!.changes[0].before).not.toBe(original.impacts.get('2')!.changes[0].before);
 });
});
it('uses finish-time prefixes for overlapping games and excludes the unfinished future result',()=>{
 const first=g('started-first','solo',10,1,'2026-12-01T19:00:00Z');
 first.ended_at='2026-12-01T21:00:00Z';
 const second=g('finished-first','solo',1,10,'2026-12-01T20:00:00Z');
 const data=eloRatings([first,second],[solo],[],'all',now);
 expect([...data.impacts.keys()]).toEqual(['finished-first','started-first']);
 expect(data.impacts.get('finished-first')!.changes[0].before).toBe(1500);
 const beforeEnd=eloRatings([first,second],[solo],[],'all',Date.parse('2026-12-01T20:30:00Z'));
 expect(beforeEnd.impacts.get('finished-first')).toEqual(data.impacts.get('finished-first'));
 expect(beforeEnd.impacts.has('started-first')).toBe(false);
});

it('ranks weekly impact by individual magnitude, not team totals, and respects the Monday cutoff',async()=>{
 const {weeklyImpactGames}=await import('./elo');
 const base=eloRatings([g('base','solo',10,8)],[solo],[],'all',now).impacts.get('base')!;
 const item=(id:string,deltas:number[],ended_at:string)=>({...base,game:{...base.game,id,ended_at},changes:deltas.map((delta,i)=>({...base.changes[i%2],player:p(`${id}-${i}`),delta}))});
 const cutoff=Date.parse('2026-11-30T08:00:00Z');
 const games=[item('old',[100,-100],'2026-11-30T07:59:59Z'),item('pair',[20,20,-20,-20],'2026-12-01T20:00:00Z'),item('solo',[25,-25],'2026-11-30T08:00:00Z'),item('big',[10,-40],'2026-12-01T20:00:00Z'),item('fourth',[10,-10],'2026-12-01T20:00:00Z'),item('zero',[0,0],'2026-12-01T20:00:00Z')];
 expect(weeklyImpactGames(games,cutoff).map(impact=>impact.game.id)).toEqual(['big','solo','pair']);
 expect(weeklyImpactGames([],cutoff)).toEqual([]);
});
