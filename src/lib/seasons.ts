import { playerDivision } from './divisions';
import type { EloRow } from './elo';
import type { Player } from './types';

// Only the first boundary has been scheduled. A game belongs to the season
// in which it finishes, including games that straddle midnight Pacific.
export const SEASON_ONE_DAY = '2027-01-15';
export const SEASON_ONE_START = Date.parse(SEASON_ONE_DAY + 'T00:00:00-08:00');
export const seasonDaysLeft = (pacificDay: string) =>
  Math.max(0, (Date.parse(SEASON_ONE_DAY) - Date.parse(pacificDay)) / 86_400_000);

export const seasonBands = {
  floor: 1000,
  middle: 1500,
  upper: 1700,
  d1: [12, 40, 75],
  d2: [5, 10, 25],
} as const;

export type SeasonRating = { closing: number; opening: number };
type Standing = { player: Player; rating: number; played?: number };

// Preview and settlement use the same board, including players below the
// minimum game count. Only points in each band incur that band's rate.
export function seasonOpenings(standings: Standing[]) {
  const { floor, middle, upper, d1 } = seasonBands;
  const openings = new Map<string, SeasonRating>();
  const sorted = standings
    .filter((row) => row.played !== 0)
    .sort((a, b) => a.rating - b.rating || playerDivision(b.player).localeCompare(playerDivision(a.player)));
  let lowerD2: SeasonRating | undefined;
  for (const { player, rating: closing } of sorted) {
    const division = playerDivision(player);
    const [first, second, third] = seasonBands[division];
    const cut =
      (Math.max(0, Math.min(middle, closing) - floor) * first +
        Math.max(0, Math.min(upper, closing) - middle) * second +
        Math.max(0, closing - upper) * third) /
      100;
    let opening = closing - cut;
    // A D1 player keeps at least the steepest band's retained fraction
    // of the gap to the closest lower D2. Ties stay tied across divisions.
    if (division === 'd1' && lowerD2) {
      opening = Math.max(opening, lowerD2.opening + (closing - lowerD2.closing) * (1 - d1[2] / 100));
    }
    const result = { closing, opening };
    if (division === 'd2') lowerD2 = result;
    openings.set(player.id, result);
  }
  return openings;
}

// Created once per chronological replay. Keep games, peaks and weekly
// deltas intact, and keep a receipt independent of subsequent game changes.
export function seasonTransition(rows: EloRow[]) {
  let applied = false;
  return (at: number) => {
    if (applied || at < SEASON_ONE_START) return;
    applied = true;
    const openings = seasonOpenings(rows);
    for (const row of rows) {
      if (!row.played) continue;
      row.season0 = openings.get(row.player.id)!;
      row.rating = row.season0.opening;
    }
  };
}
