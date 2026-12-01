import { expect, it } from 'vitest';
import { divisionRecords } from './divisionRecords';
import type { Game, Rivalry } from './types';

const rivalry:Rivalry={id:'cross',player_a:'josh',player_b:'max',created_at:''};
function game(id:string,sides:string,rivalry_id='cross'):Game {
  return {id,rivalry_id,revision:1,started_at:'2026-11-29T20:00:00Z',ended_at:'2026-11-29T20:10:00Z',
    goals:[...sides].map((side,i)=>({id:`${id}-${i}`,actor_side:side==='a'?'a':'b',rung:'attacker',flags:[],elapsed_ms:i*1000,occurred_at:''}))};
}
const now=Date.parse('2026-11-30T20:00:00Z');
it('tracks own-division wins separately without altering cross-division totals or match histories',()=>{
  const rivals=[rivalry,{...rivalry,id:'own-d1',player_b:'chris'},{...rivalry,id:'own-d2',player_a:'max',player_b:'frank'}];
  const games=[game('cross','aaab'),game('win','aa','own-d1'),game('loss','bb','own-d1'),game('draw','ab','own-d1'),
    game('d2-win','bbb','own-d2'),{...game('live','a','own-d1'),ended_at:null},
    {...game('deleted','a','own-d1'),deleted_at:'2026-11-29T21:00:00Z'}];
  const result=divisionRecords(games,rivals,[],now);
  expect(result.totals).toEqual({d1:1,d2:0,draws:0,games:1});
  expect(result.d1.find(row=>row.player.name==='josh')).toMatchObject({ownWins:1,ownLosses:1,wins:1});
  expect(result.d2.find(row=>row.player.name==='frank')).toMatchObject({ownWins:1,ownLosses:0});
  expect(result.d2.find(row=>row.player.name==='max')).toMatchObject({ownWins:0,ownLosses:1});
  expect(result.d1.find(row=>row.player.name==='josh')!.matches.map(m=>m.game.id)).toEqual(['cross']);
});
it('ranks the three closest D2 losses by margin then higher score, excluding wins and draws',()=>{
  const games=[game('wide','a'.repeat(10)+'b'.repeat(3)),game('close','a'.repeat(10)+'b'.repeat(8)),
    game('overtime','a'.repeat(13)+'b'.repeat(11)),game('closest','a'.repeat(10)+'b'.repeat(9)),
    game('upset','a'.repeat(8)+'b'.repeat(10)),game('draw','ab')];
  const result=divisionRecords(games,[rivalry],[],now);
  expect(result.upsetWatch.map(row=>row.game.id)).toEqual(['closest','overtime','close']);
  expect(result.upsetWatch[0]).toMatchObject({challenger:{name:'max'},opponent:{name:'josh'},challengerScore:9,opponentScore:10,margin:1});
});
it('orders Division 2 by most losses first',()=>{
  const rivals=[rivalry,{...rivalry,id:'other',player_b:'frank'}];
  const result=divisionRecords([game('one','a'),game('two','a'),game('three','b','other')],rivals,[],now);
  expect(result.d2.map(row=>row.player.name)).toEqual(['max','frank']);
});
it('counts each cross-division game once and mirrors wins/losses for both players',()=>{
  const result=divisionRecords([game('one','aab'),game('two','abb'),game('draw','ab')],[rivalry],[],now);
  expect(result.totals).toEqual({d1:1,d2:1,draws:1,games:3});
  for(const row of [...result.d1,...result.d2])expect(row).toMatchObject({wins:1,losses:1,draws:1});
  expect(result.d1[0].matches.find(m=>m.game.id==='one')).toMatchObject({opponent:{name:'max'},playerScore:2,opponentScore:1,result:'Win'});
  expect(result.d2[0].matches.find(m=>m.game.id==='one')).toMatchObject({opponent:{name:'josh'},playerScore:1,opponentScore:2,result:'Loss'});
});
it('excludes team, same-division, deleted, live and future games',()=>{
  const rivals=[rivalry,{...rivalry,id:'same',player_b:'chris'},
    {...rivalry,id:'team',player_a:'josh and brooks'},
    {...rivalry,id:'deleted-rivalry',deleted_at:'2026-11-29T21:00:00Z'}];
  const games=[game('valid','aab'),game('same','aaa','same'),game('team','bbb','team'),game('gone','aaa','deleted-rivalry'),
    {...game('deleted','bbb'),deleted_at:'2026-11-29T21:00:00Z'},
    {...game('live','bbb'),ended_at:null},
    {...game('future','bbb'),ended_at:'2026-12-01T20:00:00Z'}];
  const records=divisionRecords(games,rivals,[],now);
  expect(records.totals).toEqual({d1:1,d2:0,draws:0,games:1});
  expect(records.d2.find(row=>row.player.name==='max')!.matches.map(m=>m.game.id)).toEqual(['valid']);
});
it('handles reversed sides, own goals and registered players without games',()=>{
  const own=game('own','a');own.goals[0].flags=['own_goal'];
  const result=divisionRecords([own],[{...rivalry,player_a:'max',player_b:'josh'}],
    [{id:'frank',name:'frank',created_at:''}],now);
  expect(result.totals.d1).toBe(1);
  expect(result.d1[0]).toMatchObject({player:{name:'josh'},wins:1,losses:0});
  expect(result.d2.find(row=>row.player.id==='frank')).toMatchObject({wins:0,losses:0,draws:0});
});
