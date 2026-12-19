import { ACHIEVEMENTS } from './achievements';
import { rankedClassics } from './hallOfFame';
import { gameHighlights } from './records';
import { playerPassports } from './players';
import { playerGameHistory, type PlayerGameEntry } from './playerGameHistory';
import { playerChemistry } from './chemistry';
import { divisionStandings } from './divisionRecords';
import { allPlayers, hasDistinctSides, matchesProfile, sidePlayers } from './participants';
import type { Game, Player, Rivalry } from './types';

export function profileRecord(entries: PlayerGameEntry[]) {
  const wins = entries.filter(entry => entry.result === 'W').length;
  const losses = entries.filter(entry => entry.result === 'L').length;
  return { played: entries.length, wins, losses, draws: entries.length - wins - losses, rate: wins + losses ? Math.round(wins / (wins + losses) * 100) : null };
}
/** Use the same attribution as player passports, with only active, completed history. */
export function fullPlayerProfile(games: Game[], rivalries: Rivalry[], registry: Player[], key: string | null, now: number) {
  const active = rivalries.filter(r => !r.deleted_at && hasDistinctSides(r));
  const completed = games.filter(g => !g.deleted_at && g.ended_at && Date.parse(g.ended_at) <= now);
  const player = allPlayers(active, registry).find(p => matchesProfile(p, key));
  const people = playerPassports(completed, active, registry);
  const passport = people.find(p => p.key === player?.id);
  if (!player || !passport) return null;
  const entries = playerGameHistory(completed, active, player.id);
  const divisions = divisionStandings(completed, active, registry, now, 'career');
  const activePeople = people.filter(p => p.played > 0);
  const rare = ACHIEVEMENTS.filter(award => passport.achievements[award.id]).map(award => ({
    ...award, owners:activePeople.filter(p => p.achievements[award.id]).length,
    game:passport.achievements[award.id]!, times:passport.achievementHistory[award.id]?.length ?? 1,
  })).sort((a,b) => a.owners - b.owners || a.name.localeCompare(b.name));
  const hall = rankedClassics(completed,active).slice(0,20).map((entry,i) => ({...entry,rank:i+1}))
    .filter(entry => (['a','b'] as const).some(side => sidePlayers(entry.rivalry,side).some(p => p.id === player.id)));
  const efficiency = {games:0,ms:0,goals:0,dunks:0,banks:0,ownGoals:0,rungs:{attacker:0,middle:0,defender:0,goalie:0}};
  const parents = new Map(active.map(r => [r.id,r]));
  for (const entry of entries) {
    if (entry.teammates.length) continue;
    const r = parents.get(entry.game.rivalry_id)!;
    const side = (['a','b'] as const).find(side => sidePlayers(r,side).some(p => p.id === player.id))!;
    const h = gameHighlights(entry.game);
    if (!Number.isFinite(h.totalMs) || h.totalMs <= 0) continue;
    efficiency.games++; efficiency.ms += h.totalMs;
    for (const goal of h.goals) if (goal.actor_side === side) {
      if (goal.flags.includes('own_goal')) { efficiency.ownGoals++; continue; }
      efficiency.goals++; efficiency.rungs[goal.rung]++;
      if (goal.flags.includes('dunk')) efficiency.dunks++;
      if (goal.flags.includes('bank')) efficiency.banks++;
    }
  }
  return { player, passport, people, entries, now, rare, hall, efficiency, activePlayers:activePeople.length,
    solo: profileRecord(entries.filter(entry => entry.teammates.length === 0)),
    team: profileRecord(entries.filter(entry => entry.teammates.length > 0)),
    chemistry: playerChemistry(completed, active)[player.id],
    division: [...divisions.d1, ...divisions.d2].find(row => row.player.id === player.id),
  };
}
