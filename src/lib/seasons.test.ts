import { expect, it } from 'vitest';
import { seasonDaysLeft, seasonOpenings } from './seasons';
import { availabilityDate } from './playerAvailability';

const standing = (name: string, rating: number) => ({ player: { name, id: name, created_at: '' }, rating });
it('counts Pacific calendar days through the last minute of season zero', () => {
  expect(seasonDaysLeft('2026-12-17')).toBe(25);
  expect(seasonDaysLeft('2027-01-06')).toBe(5);
  expect(seasonDaysLeft(availabilityDate(new Date('2027-01-11T07:59:59Z')))).toBe(1);
  expect(seasonDaysLeft(availabilityDate(new Date('2027-01-11T08:00:00Z')))).toBe(0);
  expect(seasonDaysLeft('2027-02-01')).toBe(0);
});
it('protects low ratings and applies marginal cuts on each band', () => {
  const result = seasonOpenings([
    standing('andrew', 2090),
    standing('josh', 1700),
    standing('drew', 1319),
    standing('chris', 1500),
  ]);
  expect(result.get('andrew')).toEqual({ closing: 2090, opening: 1657.5 });
  expect(result.get('josh')?.opening).toBe(1560);
  expect(result.get('drew')?.opening).toBeCloseTo(1303.05);
  expect(result.get('chris')?.opening).toBe(1440);
  expect(seasonOpenings([standing('drew', 1800)]).get('drew')?.opening).toBe(1730);
});
it('closes a narrow division gap without taking points from D2 to preserve order', () => {
  const result = seasonOpenings([standing('brooks', 1517.5), standing('drew', 1482.7)]);
  const drew = result.get('drew')!.opening;
  expect(drew).toBeCloseTo(1458.565, 3);
  expect(result.get('brooks')!.opening - drew).toBeCloseTo(8.7);
});
it('keeps earned order, even with adjacent divisions and cross-division ties', () => {
  const board = [
    standing('josh', 1700),
    standing('drew', 1699),
    standing('chris', 1900),
    standing('frank', 1900),
    standing('aiden', 1901),
    standing('andrew', 1902),
  ];
  const result = seasonOpenings(board);
  expect(result).toEqual(seasonOpenings([...board].reverse()));
  const start = (id: string) => result.get(id)!.opening;
  expect(start('josh')).toBeGreaterThan(start('drew'));
  expect(start('chris')).toBe(start('frank'));
  expect(start('chris')).toBeLessThan(start('aiden'));
  expect(start('aiden')).toBeLessThan(start('andrew'));
});

it('leaves sub-floor players alone and skips boards without any games', () => {
  const result = seasonOpenings([
    standing('thomas', 975),
    standing('max', 1000),
    { ...standing('josh', 1500), played: 0 },
  ]);
  expect(result.get('thomas')?.opening).toBe(975);
  expect(result.get('max')?.opening).toBe(1000);
  expect(result.has('josh')).toBe(false);
});
