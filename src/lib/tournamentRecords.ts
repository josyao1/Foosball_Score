import { bracket, type Entry, type Tournament, type Match } from './tournaments';
import { gameScore } from './stats';
import type { Game } from './types';

export function tournamentRecords(tournaments: Tournament[], games: Game[]) {
  const draws = tournaments.filter(t => !t.cancelled && !t.deleted_at).map(t => ({ t, ...bracket(t, games) }));
  const players = new Map<string, { player: Entry; titles: number; gameStreak: number; titleStreak: number }>();
  for (const { t } of draws) for (const player of t.entries) {
    if (!players.has(player.id)) players.set(player.id, { player, titles: 0, gameStreak: 0, titleStreak: 0 });
  }
  const finished = draws.filter(d => d.champion).sort((a,b) => {
    const end = (d: typeof a) => Math.max(Date.parse(d.t.created) || 0, ...d.matches.flatMap(m => m.games.map(g => Date.parse(g.ended_at ?? '') || 0)));
    return end(a) - end(b) || a.t.id.localeCompare(b.t.id);
  });
  let lastChampion = '', titlesInRow = 0;
  const runs: { player: Entry; tournament: Tournament; margin: number; played: number; wins: number }[] = [];
  for (const d of finished) {
    const row = players.get(d.champion!)!;
    row.titles++;
    titlesInRow = lastChampion === d.champion ? titlesInRow + 1 : 1;
    lastChampion = d.champion!;
    row.titleStreak = Math.max(row.titleStreak, titlesInRow);
    let margin = 0, played = 0, wins = 0;
    for (const m of d.matches) for (const g of m.games) {
      const k = g.tournament!;
      if (!g.ended_at || ![k.a,k.b].includes(d.champion!)) continue;
      const s = gameScore(g), side = k.a === d.champion ? 'a' : 'b', other = side === 'a' ? 'b' : 'a';
      margin += (s[side] - k.start[side]) - (s[other] - k.start[other]);
      played++;
      if (s[side] > s[other]) wins++;
    }
    if (played) runs.push({ player: row.player, tournament: d.t, margin, played, wins });
  }
  const streaks = new Map<string, number>();
  const played = draws.flatMap(d => d.matches.flatMap(m => m.games)).filter(g => g.ended_at)
    .sort((a,b) => Date.parse(a.ended_at!) - Date.parse(b.ended_at!) || a.id.localeCompare(b.id));
  for (const g of played) {
    const k = g.tournament!, score = gameScore(g);
    for (const side of ['a','b'] as const) {
      const id = k[side], other = side === 'a' ? 'b' : 'a';
      const current = score[side] > score[other] ? (streaks.get(id) ?? 0) + 1 : 0;
      streaks.set(id, current);
      const row = players.get(id)!;
      row.gameStreak = Math.max(row.gameStreak, current);
    }
  }
  const upsetResults: { tournament: Tournament; match: Match; winner: Entry; loser: Entry; winnerSeed: number; loserSeed: number; gap: number }[] = [];
  for (const { t, matches } of draws) {
    if (t.seeding !== 'Elo') continue;
    for (const match of matches) {
      if (!match.winner || !match.loser || match.bye || match.forfeit) continue;
      const winnerIndex = t.entries.findIndex(e => e.id === match.winner);
      const loserIndex = t.entries.findIndex(e => e.id === match.loser);
      if (winnerIndex <= loserIndex || loserIndex < 0) continue;
      upsetResults.push({ tournament: t, match, winner: t.entries[winnerIndex], loser: t.entries[loserIndex], winnerSeed: winnerIndex + 1, loserSeed: loserIndex + 1, gap: winnerIndex - loserIndex });
    }
  }
  const biggestGap = Math.max(0, ...upsetResults.map(r => r.gap));
  const upsets = upsetResults.filter(r => r.gap === biggestGap).sort((a,b) => a.tournament.created.localeCompare(b.tournament.created) || a.tournament.id.localeCompare(b.tournament.id) || a.match.id.localeCompare(b.match.id));
  const all = [...players.values()];
  const bestGames = Math.max(0, ...all.map(p => p.gameStreak));
  const bestTitles = Math.max(0, ...all.map(p => p.titleStreak));
  runs.sort((a,b) => b.margin / b.played - a.margin / a.played);
  const dominant = runs.filter(r => r.margin * runs[0].played === runs[0].margin * r.played);
  return {
    leaderboard: all.sort((a,b) => b.titles-a.titles || a.player.name.localeCompare(b.player.name)),
    titles: all.filter(p => p.titles).sort((a,b) => b.titles-a.titles || a.player.name.localeCompare(b.player.name)),
    gameStreak: { value: bestGames, players: all.filter(p => bestGames > 0 && p.gameStreak === bestGames).map(p => p.player) },
    titleStreak: { value: bestTitles, players: all.filter(p => bestTitles > 0 && p.titleStreak === bestTitles).map(p => p.player) },
    dominant,
    upsets,
  };
}
