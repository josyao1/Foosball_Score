import { expect, it } from 'vitest';
import { alignSoloSeeds, seedEntries } from './tournamentSeeding';
import { SEASON_ONE_START } from './seasonDates';
import { playerDivision } from './divisions';
const players = ['max', 'josh', 'frank', 'brooks', 'chris', 'kevin', 'andrew', 'jeremy']
  .map((name, i) => ({id: name, name, rating: 2000 - i * 20, penalty: 0}));
const ids = (entries: typeof players) => entries.map(p => p.id);

it('moves Aiden and Frank into the D1 shuffle at Pacific midnight and keeps Andrew first',()=>{
  const field=[...players,{id:'aiden',name:'Aiden',rating:1100,penalty:0}];
  const order=(at:number)=>ids(seedEntries(field,'Elo',()=>0,at));
  expect(order(SEASON_ONE_START-1).slice(0,5)).toEqual(['andrew','brooks','chris','kevin','josh']);
  expect(order(SEASON_ONE_START).slice(0,7)).toEqual(['andrew','frank','brooks','chris','kevin','aiden','josh']);
  const saved=['andrew','chris','brooks','josh','kevin','jeremy','frank','aiden','thomas','drew','max']
    .map(id=>({id,name:id,rating:1500,penalty:0}));
  expect(alignSoloSeeds(saved,SEASON_ONE_START-1)).toEqual(saved);
  expect(ids(alignSoloSeeds(saved,SEASON_ONE_START))).toEqual(
    ['andrew','chris','brooks','josh','kevin','frank','aiden','jeremy','thomas','drew','max']);
  expect(saved[5].id).toBe('jeremy');
});

it('keeps Andrew first even when he has a lower Elo, then shuffles D1 and everyone else separately', () => {
  const before = structuredClone(players);
  const result = seedEntries(players, 'Elo', () => 0, SEASON_ONE_START-1);
  expect(ids(result)).toEqual(['andrew', 'brooks', 'chris', 'kevin', 'josh', 'frank', 'jeremy', 'max']);
  expect(players).toEqual(before);
});
it('shuffles all selected D1 players when Andrew is absent, without fixing the highest Elo player', () => {
  const result = seedEntries(players.filter(p => p.id !== 'andrew'), 'Elo', () => 0, SEASON_ONE_START-1);
  expect(ids(result)).toEqual(['brooks', 'chris', 'kevin', 'josh', 'frank', 'jeremy', 'max']);
});
it('does not fill missing D1 places with high-rated D2 players', () => {
  const result = seedEntries(players.filter(p => ['andrew', 'josh', 'max', 'frank', 'jeremy'].includes(p.id)), 'Elo', () => 0, SEASON_ONE_START-1);
  expect(ids(result)).toEqual(['andrew', 'josh', 'frank', 'jeremy', 'max']);
});
it.each([[], ['andrew'], ['josh'], ['max'], ['andrew', 'max'], ['josh', 'brooks'], ['max', 'frank']].map(names => ({ names: names as string[] })))('handles small or single-division fields: $names', ({ names }) => {
  const selected = players.filter(p => names.includes(p.id));
  const result = seedEntries(selected, 'Elo', () => 0, SEASON_ONE_START-1);
  expect([...ids(result)].sort()).toEqual([...ids(selected)].sort());
  const divisions = result.map(player => playerDivision(player, SEASON_ONE_START-1));
  expect(divisions).toEqual([...divisions].sort());
});
it('shuffles the whole field when no D1 players are selected', () => {
  const selected = players.filter(p => playerDivision(p, SEASON_ONE_START-1) === 'd2');
  expect(ids(seedEntries(selected, 'Elo', () => 0, SEASON_ONE_START-1))).toEqual(['frank', 'jeremy', 'max']);
});
it('matches Andrew by normalized name and leaves Random and Manual unchanged', () => {
  const selected = players.map(p => p.id === 'andrew' ? {...p, name: ' Andrew '} : p);
  expect(seedEntries(selected, 'Elo', () => 0, SEASON_ONE_START-1)[0].id).toBe('andrew');
  expect(seedEntries(selected, 'Manual')).toEqual(selected);
  expect(ids(seedEntries(selected, 'Random', () => 0))).toEqual([...ids(selected).slice(1), selected[0].id]);
});
