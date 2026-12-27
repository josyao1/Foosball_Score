import { expect, it } from 'vitest';
import { crownDefenses, crownHistories, crownStats } from './crowns';
import { SEASON_ONE_START } from './seasonDates';
import type { Game, Rivalry, Side } from './types';

const rivalries: Rivalry[] = [
  ['Andrew','josh'], ['brooks','josh'], ['chris','brooks'], ['frank','drew'],
  ['frank','josh'], ['josh and brooks','frank'], ['chris','Andrew'],
].map(([player_a,player_b],id) => ({id:String(id), player_a, player_b, created_at:''}));

function game(id: number, pair: number, side: Side = 'a'): Game {
  return {
    id:String(id), rivalry_id:String(pair), revision:1, started_at:new Date(0).toISOString(),
    ended_at:new Date(id*1000).toISOString(),
    goals:Array.from({length:10}, (_,i) => ({
      id:String(i), actor_side:side, rung:'middle', flags:[], elapsed_ms:i, occurred_at:'',
    })),
  };
}

it('replays without Andrew from the first eligible game, including defenses and repeat holds', () => {
  const games = [game(1,0), game(2,1), game(3,6,'b'), game(4,3), game(5,2,'b'),
    game(6,1,'b'), game(7,0,'b'), game(8,1), game(9,2,'b')];
  const histories = crownHistories(games.reverse(),rivalries);
  expect(histories.league.map(r=>r.start.id)).toEqual(['1','7','8']);
  const alt = histories['non-andrew'];
  expect(alt.map(r=>[r.start.id,r.firstHold,...r.defenses.map(d=>d.id)]))
    .toEqual([['2',true,'5'],['6',true],['8',false,'9']]);
  expect(crownStats(alt)[0]).toMatchObject({player:{name:'brooks'},reigns:2,defenses:2,best:1});
});

it('ranks total defenses across reigns ahead of the longest single run', () => {
  const sides: Side[] = ['a','a','a','b','b','b','b','a','a','a'];
  const games = sides.map((side,i) => game(i+1,1,side));
  const stats = crownStats(crownHistories(games,rivalries).league);
  expect(stats.map(r => [r.player.name,r.defenses,r.best])).toEqual([['brooks',4,2],['josh',3,3]]);
});

it('requires both players to qualify, then includes earlier games and separates the titles', () => {
  const games = Array.from({length:9}, (_,i) => game(i+1,1));
  expect(crownHistories(games,rivalries).d1).toEqual([]);
  games.push(game(10,1), ...Array.from({length:10},(_,i)=>game(i+11,3)),game(21,4,'b'));
  const {d1,d2} = crownHistories(games,rivalries);
  expect(d1[0].start.id).toBe('1');
  expect(d1[0].defenses).toHaveLength(9);
  expect(d2).toHaveLength(1);
  expect(d2[0].firstHold).toBe(true);
  expect(d2[0].defenses).toHaveLength(9);
});

it('keeps both crown histories through promotion and uses the finishing division at midnight', () => {
  const pairs = [...rivalries,
    {id:'7',player_a:'aiden',player_b:'frank',created_at:''},
    {id:'8',player_a:'aiden',player_b:'josh',created_at:''},
  ];
  const games = [
    ...Array.from({length:10}, (_,i) => game(i+1,1,'b')),
    ...Array.from({length:10}, (_,i) => game(i+11,7)),
    game(21,7,'b'), game(22,8),
  ];
  const before = crownHistories(games,pairs,SEASON_ONE_START-1);
  expect(before.d2.map(r=>r.start.winner.name)).toEqual(['aiden','frank']);
  expect(before.d1.at(-1)?.start.winner.name).toBe('josh');
  expect(crownHistories(games,pairs,SEASON_ONE_START)).toEqual(before);
  const stakes = crownDefenses(pairs[8],games,pairs,SEASON_ONE_START);
  expect(stakes.find(s=>s.holder.name==='josh')?.titles).toContain('d1');
  const midnight = {...game(23,8),started_at:new Date(SEASON_ONE_START-60000).toISOString(),
    ended_at:new Date(SEASON_ONE_START).toISOString()};
  const after = crownHistories([...games,midnight],pairs,SEASON_ONE_START);
  expect(after.d1.at(-1)).toMatchObject({start:{id:'23',winner:{name:'aiden'}},firstHold:true});
  expect(after.d2).toEqual(before.d2);
});

it('skips unfinished, deleted, future, drawn, missing, team and handicapped games', () => {
  const games = [game(1,5),game(2,99),{...game(3,0),ended_at:null},{...game(4,0),deleted_at:'deleted'},
    {...game(5,0),goals:[]},game(12,0), {...game(6,0),tournament:{start:{a:1,b:0}} as Game['tournament']}];
  expect(crownHistories(games,rivalries,10000).league).toEqual([]);
});
