import { expect, it } from 'vitest';
import { seasonDaysLeft, seasonOpenings } from './seasons';
import { availabilityDate } from './playerAvailability';

const standing = (name: string, rating: number) => ({ player: { name, id: name, created_at: '' }, rating });
it('counts Pacific calendar days through the last minute of season zero', () => {
  expect(seasonDaysLeft('2026-12-17')).toBe(15);
  expect(seasonDaysLeft('2026-12-27')).toBe(5);
  expect(seasonDaysLeft(availabilityDate(new Date('2027-01-01T07:59:59Z')))).toBe(1);
  expect(seasonDaysLeft(availabilityDate(new Date('2027-01-01T08:00:00Z')))).toBe(0);
  expect(seasonDaysLeft('2027-02-01')).toBe(0);
});

it('sets fixed division openings and gives only Andrew the exception', () => {
  const board = [
    standing(' Andrew ', 2090),
    standing('josh', 1700),
    standing('brooks', 1400),
    standing('chris', 1500),
    standing('kevin', 1725),
    standing(' AIDEN ', 1250),
    standing(' Frank ', 1340),
    standing('drew', 1600),
    standing('max', 975),
    standing('andrew2', 1800),
  ];
  const result = seasonOpenings(board);
  expect(Array.from(result.values(), r => r.opening)).toEqual([1650,1500,1500,1500,1500,1500,1500,1400,1400,1400]);
  for (const {player, rating} of board) expect(result.get(player.id)?.closing).toBe(rating);
  expect(result).toEqual(seasonOpenings([...board].reverse()));
});

it('resets existing ratings even below the ranking cutoff and skips unplayed boards', () => {
  const result = seasonOpenings([
    { ...standing('drew', 1200), played: 1 },
    { ...standing('josh', 1500), played: 0 },
  ]);
  expect(result.get('drew')).toEqual({closing:1200,opening:1400});
  expect(result.has('josh')).toBe(false);
});
