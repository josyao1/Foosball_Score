import { expect, it } from 'vitest';
import { seedEntries } from './tournamentSeeding';
import { playerDivision } from './divisions';
const players = ['max', 'josh', 'frank', 'brooks', 'chris', 'kevin', 'andrew', 'jeremy']
  .map((name, i) => ({id: name, name, rating: 2000 - i * 20, penalty: 0}));
const ids = (entries: typeof players) => entries.map(p => p.id);

it('keeps Andrew first even when he has a lower Elo, then shuffles D1 and everyone else separately', () => {
  const before = structuredClone(players);
  const result = seedEntries(players, 'Elo', () => 0);
  expect(ids(result)).toEqual(['andrew', 'brooks', 'chris', 'kevin', 'josh', 'frank', 'jeremy', 'max']);
  expect(players).toEqual(before);
});
it('shuffles all selected D1 players when Andrew is absent, without fixing the highest Elo player', () => {
  const result = seedEntries(players.filter(p => p.id !== 'andrew'), 'Elo', () => 0);
  expect(ids(result)).toEqual(['brooks', 'chris', 'kevin', 'josh', 'frank', 'jeremy', 'max']);
});
it('does not fill missing D1 places with high-rated D2 players', () => {
  const result = seedEntries(players.filter(p => ['andrew', 'josh', 'max', 'frank', 'jeremy'].includes(p.id)), 'Elo', () => 0);
  expect(ids(result)).toEqual(['andrew', 'josh', 'frank', 'jeremy', 'max']);
});
it.each([[], ['andrew'], ['josh'], ['max'], ['andrew', 'max'], ['josh', 'brooks'], ['max', 'frank']].map(names => ({ names: names as string[] })))('handles small or single-division fields: $names', ({ names }) => {
  const selected = players.filter(p => names.includes(p.id));
  const result = seedEntries(selected, 'Elo', () => 0);
  expect([...ids(result)].sort()).toEqual([...ids(selected)].sort());
  const divisions = result.map(player => playerDivision(player));
  expect(divisions).toEqual([...divisions].sort());
});
it('shuffles the whole field when no D1 players are selected', () => {
  const selected = players.filter(p => playerDivision(p) === 'd2');
  expect(ids(seedEntries(selected, 'Elo', () => 0))).toEqual(['frank', 'jeremy', 'max']);
});
it('matches Andrew by normalized name and leaves Random and Manual unchanged', () => {
  const selected = players.map(p => p.id === 'andrew' ? {...p, name: ' Andrew '} : p);
  expect(seedEntries(selected, 'Elo', () => 0)[0].id).toBe('andrew');
  expect(seedEntries(selected, 'Manual')).toEqual(selected);
  expect(ids(seedEntries(selected, 'Random', () => 0))).toEqual([...ids(selected).slice(1), selected[0].id]);
});
