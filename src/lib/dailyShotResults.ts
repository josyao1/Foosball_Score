import { availabilityDate } from './playerAvailability';
import { canSelectProfile } from './profile';
import { leagueClient } from './supabase';
import type { Player } from './types';

import { possessionLimit, replacementSeed, type Finish } from './dailyShotRules';
type Score = Finish & { playerId: string };
export type DailyShotResult = Score & { rank: number | null };
export type DailyShotBoard = { local: boolean; rows: DailyShotResult[] };

// Development can use the real player roster without writing preview results to the league.
export function dailyShotBoardKey(day: string, cloud: boolean, roundDay = day) {
  const scope = cloud ? (import.meta.env.DEV ? 'preview' : 'league') : 'local';
  // Replay existing kick logs with the new rules, without locking players out at three misses.
  const version = day === 'round' ? 'v1' : 'v2';
  const suffix = replacementSeed(roundDay) ? '.replacement' : '';
  return 'tabletalk.daily-shot.' + version + '.' + scope + '.' + day + suffix;
}

function read(key: string): Score[] {
  return JSON.parse(localStorage.getItem(key) ?? '[]');
}

function ranked(scores: Score[]): DailyShotResult[] {
  const compare = (a: Score, b: Score) =>
    Number(b.goal) - Number(a.goal) || a.used - b.used || a.passes - b.passes || a.kicks - b.kicks;
  const sorted = [...scores].sort((a, b) => compare(a, b) || a.playerId.localeCompare(b.playerId));
  let rank = 0;
  return sorted.map((score, index) => {
    const previous = sorted[index - 1];
    if (!previous || compare(previous, score) !== 0) rank = index + 1;
    return { ...score, rank: score.goal ? rank : null };
  });
}

async function board(day: string, cloud: boolean, score?: Score): Promise<DailyShotBoard> {
  const key = dailyShotBoardKey(day, cloud);
  if (!cloud || import.meta.env.DEV) {
    const scores = read(key);
    if (score && !scores.some((row) => row.playerId === score.playerId)) {
      scores.push(score);
      localStorage.setItem(key, JSON.stringify(scores));
    }
    return { local: true, rows: ranked(scores) };
  }

  // The write returns the canonical board, including the original score on a retry.
  const { data, error } = await leagueClient().rpc('foos_daily_shot_board', {
    p_day: day,
    ...(replacementSeed(day) && { p_replacement: true }),
    ...(score && {
      p_player: score.playerId,
      p_goal: score.goal,
      p_used: score.used,
      p_kicks: score.kicks,
      p_passes: score.passes,
      p_own: score.own,
    }),
  });
  if (error) throw new Error(error.code === 'P0001' ? error.message : 'Couldn’t refresh today’s finishers.');
  return { local: false, rows: ranked(data) };
}

export function loadDailyShotBoard(day: string, cloud: boolean) {
  return board(day, cloud);
}

export async function saveDailyShotResult(
  day: string,
  cloud: boolean,
  player: Pick<Player, 'id' | 'name'>,
  result: Finish,
) {
  if (!player.id || !player.name.trim() || !canSelectProfile(player)) throw new Error('Choose a player.');
  if (day !== availabilityDate()) throw new Error('A new Daily Shot is available. Refresh to play.');
  const { goal, used, kicks, own, passes } = result;
  if (
    typeof goal !== 'boolean' ||
    ![used, kicks, own, passes].every(Number.isSafeInteger) ||
    used < 1 ||
    used > possessionLimit ||
    own < 0 ||
    own > Math.ceil(possessionLimit / 2) ||
    passes < 0 ||
    kicks - passes < Math.max(own, used - own) ||
    (goal ? used <= 2 * own : used !== possessionLimit || passes !== 0)
  ) {
    throw new Error('Finish today’s game first.');
  }
  return board(day, cloud, { playerId: player.id, goal, used, kicks, own, passes });
}
