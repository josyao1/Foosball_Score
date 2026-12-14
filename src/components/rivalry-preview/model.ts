import { displayTeams, sidePlayers, hasDistinctSides } from '../../lib/participants';
import { isProfileRivalry, profileFirst } from '../../lib/profile';
import { rivalryStats } from '../../lib/stats';
import type { Game, Player, Rivalry } from '../../lib/types';

export type Entry = ReturnType<typeof buildEntries>[number];
export function buildEntries(rivalries: Rivalry[], games: Game[], profile: string | null = null) {
  const grouped = new Map<string, Game[]>();
  for (const game of games) {
    if (game.deleted_at) continue;
    const list = grouped.get(game.rivalry_id) ?? [];
    list.push(game);
    grouped.set(game.rivalry_id, list);
  }
  return rivalries.filter(r => !r.deleted_at && hasDistinctSides(r)).map(r => {
    const history = grouped.get(r.id) ?? [];
    const stats = rivalryStats(history);
    const members = { a: sidePlayers(r, 'a'), b: sidePlayers(r, 'b') };
    return { rivalry: r, teams: displayTeams(r, profile), members, history, stats,
      solo: members.a.length === 1 && members.b.length === 1,
      last: stats.recent.at(-1)?.ended_at ?? r.created_at };
  });
}
export function rivalryPeople(entries: Entry[]) {
  const people = new Map<string, { player: Player; games: number }>();
  for (const entry of entries) for (const player of [...entry.members.a, ...entry.members.b]) {
    const previous = people.get(player.id);
    people.set(player.id, { player, games: (previous?.games ?? 0) + entry.stats.completed });
  }
  return [...people.values()].sort((a, b) => b.games - a.games || a.player.name.localeCompare(b.player.name)).map(p => p.player);
}
export function sortEntries(entries: Entry[], sort: string, profile: string | null = null) {
  const sorted = [...entries].filter(e => sort !== 'closest' || e.stats.completed >= 5).sort((a, b) => {
    if (sort === 'recent') return Date.parse(b.last) - Date.parse(a.last);
    if (sort === 'closest') {
      const balance = (e: Entry) => Math.abs(e.stats.wins.a - e.stats.wins.b) / e.stats.completed;
      return balance(a) - balance(b) || b.stats.completed - a.stats.completed;
    }
    return b.stats.completed - a.stats.completed || Date.parse(b.last) - Date.parse(a.last);
  });
  return profile ? profileFirst(sorted, entry => isProfileRivalry(entry.rivalry, profile)) : sorted;
}
