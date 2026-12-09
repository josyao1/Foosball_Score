import { expect, it } from 'vitest';
import { isTournamentScheduled, localDateTime } from './tournamentSchedule';

it('moves a future tournament to active at its exact start time', () => {
  const t = { starts_at: '2026-12-10T18:30:00Z' };
  const start = Date.parse(t.starts_at);
  expect(isTournamentScheduled(t, start - 1)).toBe(true);
  expect(isTournamentScheduled(t, start)).toBe(false);
  expect(isTournamentScheduled(t, start + 1)).toBe(false);
});
it('keeps existing unscheduled tournaments active', () => {
  expect(isTournamentScheduled({})).toBe(false);
  expect(isTournamentScheduled({ starts_at: 'invalid' })).toBe(false);
});
it('round trips the local date/time field to the saved instant', () => {
  const instant = '2026-12-10T18:30:00.000Z';
  expect(new Date(localDateTime(instant)).toISOString()).toBe(instant);
  expect(localDateTime()).toBe('');
});
