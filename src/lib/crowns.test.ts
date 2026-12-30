import { expect, it } from 'vitest';
import { crownDefenses, crownHistories, crownSeason, crownStats } from './crowns';
import { SEASON_ONE_START } from './seasonDates';
import type { Game, Rivalry, Side } from './types';

function promotedPair(row:Rivalry):Rivalry {
  const player=(name:string)=>({id:name,name,created_at:''});
  return {...row,members:{a:[player(row.player_a)],b:[player(row.player_b)]}};
}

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
    promotedPair({id:'7',player_a:'aiden',player_b:'frank',created_at:''}),
    promotedPair({id:'8',player_a:'aiden',player_b:'josh',created_at:''}),
  ];
  const games = [
    ...Array.from({length:10}, (_,i) => game(i+1,1,'b')),
    ...Array.from({length:10}, (_,i) => game(i+11,7)),
    game(21,7,'b'), game(22,8),
  ];
  const before = crownHistories(games,pairs,SEASON_ONE_START-1);
  expect(before.d2.map(r=>r.start.winner.name)).toEqual(['aiden','frank']);
  expect(before.d1.at(-1)?.start.winner.name).toBe('josh');
  const reset = crownHistories(games,pairs,SEASON_ONE_START);
  expect(crownSeason(reset.d2,'0')).toEqual(before.d2);
  expect(crownSeason(reset.d2,'1')).toEqual([]);
  expect(reset.d1).toEqual(before.d1);
  const stakes = crownDefenses(pairs[8],games,pairs,SEASON_ONE_START);
  expect(stakes.find(s=>s.holder.name==='josh')?.titles).toContain('d1');
  const midnight = {...game(23,8),started_at:new Date(SEASON_ONE_START-60000).toISOString(),
    ended_at:new Date(SEASON_ONE_START).toISOString()};
  const after = crownHistories([...games,midnight],pairs,SEASON_ONE_START);
  expect(after.d1.at(-1)).toMatchObject({start:{id:'23',winner:{name:'aiden'}},firstHold:true});
  expect(after.d2).toEqual(reset.d2);
});

it('skips unfinished, deleted, future, drawn, missing, team and handicapped games', () => {
  const games = [game(1,5),game(2,99),{...game(3,0),ended_at:null},{...game(4,0),deleted_at:'deleted'},
    {...game(5,0),goals:[]},game(12,0), {...game(6,0),tournament:{start:{a:1,b:0}} as Game['tournament']}];
  expect(crownHistories(games,rivalries,10000).league).toEqual([]);
});

it('carries only the last holder across midnight and splits defenses without a new title game', () => {
  const at = (id:number, pair:number, side:Side, offset:number) => ({
    ...game(id,pair,side), ended_at:new Date(SEASON_ONE_START+offset).toISOString(),
  });
  const games = [
    at(1,1,'a',-4000), at(2,1,'b',-2000), at(3,1,'b',-1000),
    at(4,1,'b',0), at(5,2,'a',1000), at(6,1,'a',2000), at(7,2,'b',3000),
  ];
  const full = crownHistories(games, rivalries, SEASON_ONE_START+4000).league;
  const previous = crownSeason(full,'0');
  const current = crownSeason(full,'1');
  expect(previous.map(r => [r.start.id,...r.defenses.map(d=>d.id)])).toEqual([['1'],['2','3']]);
  expect(current.map(r => [r.start.id,...r.defenses.map(d=>d.id)])).toEqual([['2','4'],['6','7']]);
  expect(current.every(r=>!r.firstHold)).toBe(true);
  expect(current[0].start.winner).toEqual(previous.at(-1)?.start.winner);
  expect(crownSeason(full,'all')).toBe(full);
  expect(full[1].defenses).toHaveLength(2);
  expect(crownSeason([], '1')).toEqual([]);
  const fresh = crownHistories(games.slice(3),rivalries,SEASON_ONE_START+4000).league;
  expect(crownSeason(fresh,'0')).toEqual([]);
  expect(crownSeason(fresh,'1')[0].firstHold).toBe(true);
});

it('does not let a tenth solo in Season 1 change the holder who closed Season 0', () => {
  const games = [
    ...Array.from({length:10},(_,i)=>game(i+1,1)),
    ...Array.from({length:9},(_,i)=>game(i+11,2)),
    {...game(20,2,'b'), ended_at:new Date(SEASON_ONE_START).toISOString()},
  ];
  const old = crownHistories(games,rivalries,SEASON_ONE_START - 1).d1;
  const full = crownHistories(games,rivalries,SEASON_ONE_START).d1;
  expect(crownSeason(full,'0')).toEqual(old);
  const opening = crownSeason(full,'1');
  expect(opening).toHaveLength(1);
  expect(opening[0].start.winner.name).toBe('brooks');
  expect(opening[0].defenses.map(d=>d.id)).toEqual(['20']);
});

it('opens each board with its own Season 0 holder, even before its first challenge', () => {
  const games = [...Array.from({length:10},(_,i)=>game(i+1,1)),
    ...Array.from({length:10},(_,i)=>game(i+11,3,'b')), game(21,1,'b'), game(22,0)];
  const boards = crownHistories(games, rivalries, SEASON_ONE_START);
  for (const [id,board] of Object.entries(boards)) {
    const opening = crownSeason(board,'1');
    expect(opening).toHaveLength(1);
    expect(opening[0].defenses).toEqual([]);
    // Andrew won League but has only one game, so Josh still holds D1.
    expect(opening[0].start.winner.name).toBe(id === 'd2' ? 'drew' : id === 'league' ? 'Andrew' : 'josh');
  }
});

it('skips both promoted holders, then lets the last eligible holder defend immediately', () => {
  const pairs = [...rivalries,
    {id:'7',player_a:'aiden',player_b:'frank',created_at:''},
    {id:'8',player_a:'drew',player_b:'max',created_at:''},
    {id:'9',player_a:'aiden',player_b:'drew',created_at:''},
  ];
  const games = [
    ...Array.from({length:10}, (_,i) => game(i+1,8)),
    ...Array.from({length:10}, (_,i) => game(i+11,7)),
    game(21,9), game(22,7,'b'),
  ];
  const before=crownHistories(games,pairs,SEASON_ONE_START-1);
  expect(before.d2.map(r=>r.start.winner.name)).toEqual(['drew','aiden','frank']);
  const reset=crownHistories(games,pairs,SEASON_ONE_START);
  expect(crownSeason(reset.d2,'0')).toEqual(before.d2);
  expect(crownSeason(reset.d2,'1')).toEqual([{...before.d2[0],returned:true,firstHold:false,defenses:[]}]);
  expect(reset.league).toEqual(before.league);
  expect(reset['non-andrew']).toEqual(before['non-andrew']);
  expect(crownDefenses(pairs[8],games,pairs,SEASON_ONE_START).flatMap(s=>s.titles)).toContain('d2');
  expect(crownDefenses(pairs[3],games,pairs,SEASON_ONE_START).flatMap(s=>s.titles)).not.toContain('d2');
  games.push({...game(23,8),ended_at:new Date(SEASON_ONE_START).toISOString()},
    {...game(24,8,'b'),ended_at:new Date(SEASON_ONE_START+1).toISOString()});
  const {d2}=crownHistories(games.reverse(),pairs,SEASON_ONE_START+1);
  expect(crownSeason(d2,'0')).toEqual(before.d2);
  expect(crownSeason(d2,'1').map(r=>[r.start.winner.name,...r.defenses.map(d=>d.id)]))
    .toEqual([['drew','23'],['max']]);
});

it('leaves a vacated division open for its first qualifying match if nobody can inherit',()=>{
  const pairs=[...rivalries,{id:'7',player_a:'drew',player_b:'max',created_at:''}];
  const games=Array.from({length:10},(_,i)=>game(i+1,3));
  const reset=crownHistories(games,pairs,SEASON_ONE_START);
  expect(reset.d2.at(-1)?.vacated).toBe(true);
  expect(crownSeason(reset.d2,'1')).toEqual([]);
  const next=Array.from({length:10},(_,i)=>({...game(i+11,7),ended_at:new Date(SEASON_ONE_START+i).toISOString()}));
  const full=crownHistories([...games,...next],pairs,SEASON_ONE_START+10);
  expect(crownSeason(full.d2,'1')[0].start.winner.name).toBe('drew');
  expect(crownSeason(full.d2,'1')[0].defenses).toHaveLength(9);
});
