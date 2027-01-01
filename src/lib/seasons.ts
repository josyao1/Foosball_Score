import { playerDivision } from './divisions';
import type { EloRow } from './elo';
import type { Game, Player, Rivalry } from './types';
import { SEASON_ONE_DAY, SEASON_ONE_START } from './seasonDates';

export { SEASON_ONE_DAY, SEASON_ONE_START };
export const WRAPPED_HOME_DAYS = 12;
export const seasonDaysLeft = (pacificDay: string) =>
  Math.max(0, (Date.parse(SEASON_ONE_DAY) - Date.parse(pacificDay)) / 86_400_000);

export type SeasonFilter = 'all' | '0' | '1';

export function inSeason(endedAt: string | null, season: SeasonFilter) {
  if (season === 'all') return true;
  if (!endedAt) return false;
  const end = Date.parse(endedAt);
  return season === '0' ? end < SEASON_ONE_START : end >= SEASON_ONE_START;
}

export function seasonRivalries(rivalries: Rivalry[], games: Game[], season: SeasonFilter) {
  if (season === 'all') return { rivalries, games };
  const played = games.filter(g => !g.deleted_at && inSeason(g.ended_at, season));
  const ids = new Set(played.map(g => g.rivalry_id));
  return { rivalries: rivalries.filter(r => !r.deleted_at && ids.has(r.id)), games: played };
}

export const seasonOneElo = { d1: 1500, d2: 1400, andrew: 1650 } as const;

export type SeasonRating = { closing: number; opening: number };
type Standing = { player: Player; rating: number; played?: number };

// Only reset existing ratings. A first game on a new board still uses its normal starting Elo.
export function seasonOpenings(standings: Standing[]) {
  const openings = new Map<string, SeasonRating>();
  for (const { player, rating: closing, played } of standings) {
    if (played === 0) continue;
    const group = player.name.trim().toLowerCase() === 'andrew' ? 'andrew' : playerDivision(player, SEASON_ONE_START);
    openings.set(player.id, { closing, opening: seasonOneElo[group] });
  }
  return openings;
}

// Apply once per chronological replay. Keep the closing and opening
// ratings for history without counting the reset as a game or Elo move.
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
      row.peak = Math.max(row.peak, row.rating);
    }
  };
}
