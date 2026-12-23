import { divisionQualifiers } from './divisionRecords';
import { playerDivision } from './divisions';
import { sidePlayers } from './participants';
import type { Game, Player, Rivalry, Side } from './types';

export const crownIds = ['league', 'd1', 'd2', 'non-andrew'] as const;
export type CrownId = typeof crownIds[number];
export type Result = {
  id: string;
  ended: number;
  winner: Player;
  loser: Player;
  won: number;
  lost: number;
};
export type Reign = { start: Result; defenses: Result[]; firstHold: boolean };

function contest(chain: Reign[], holders: Set<string>, result: Result) {
  const current = chain.at(-1);
  if (!current || current.start.winner.id === result.loser.id) {
    chain.push({ start: result, defenses: [], firstHold: !holders.has(result.winner.id) });
    holders.add(result.winner.id);
  } else if (current.start.winner.id === result.winner.id) {
    current.defenses.push(result);
  }
}

const isAndrew = (player: Player) => player.name.trim().toLowerCase() === 'andrew';

function contests(a: Player, b: Player, qualified: Set<string>, asOf: number) {
  const ids: CrownId[] = ['league'];
  const division = playerDivision(a, asOf);
  if (qualified.has(a.id) && qualified.has(b.id) && division === playerDivision(b, asOf)) ids.push(division);
  if (!isAndrew(a) && !isAndrew(b)) ids.push('non-andrew');
  return ids;
}

function crownState(games: Game[], rivalries: Rivalry[], now = Date.now()) {
  const results: Result[] = [];
  const qualified = divisionQualifiers(games, rivalries, now, (game, ended, winner, loser, won, lost) => {
    results.push({ id: game.id, ended, winner, loser, won, lost });
  });
  results.sort((a, b) => a.ended - b.ended || a.id.localeCompare(b.id));

  // Replay from day one using the qualified rosters at the requested date. All four histories
  // share result objects, but only a challenge to that title's holder counts.
  const chains: Record<CrownId, Reign[]> = { league: [], d1: [], d2: [], 'non-andrew': [] };
  const holders: Record<CrownId, Set<string>> = {
    league: new Set(), d1: new Set(), d2: new Set(), 'non-andrew': new Set(),
  };
  const challenge = (id: CrownId, game: Result) => contest(chains[id], holders[id], game);
  for (const result of results) {
    const { winner, loser } = result;
    for (const id of contests(winner, loser, qualified, now)) challenge(id, result);
  }
  return {chains, qualified};
}

export function crownHistories(games: Game[], rivalries: Rivalry[], now = Date.now()) {
  return crownState(games, rivalries, now).chains;
}

export function crownDefenses(rivalry: Rivalry, games: Game[], rivalries: Rivalry[], now = Date.now()) {
  const a = sidePlayers(rivalry, 'a'), b = sidePlayers(rivalry, 'b');
  if (rivalry.deleted_at || a.length !== 1 || b.length !== 1 || a[0].id === b[0].id) return [];
  const {chains, qualified} = crownState(games, rivalries, now);
  const titles = contests(a[0], b[0], qualified, now);
  return (['a', 'b'] as Side[]).flatMap(side => {
    const holder = side === 'a' ? a[0] : b[0];
    const defended = titles.filter(id => chains[id].at(-1)?.start.winner.id === holder.id);
    return defended.length ? [{side, holder, titles: defended}] : [];
  });
}

export function crownStats(chain: Reign[]) {
  const records = new Map<string, { player: Player; reigns: number; defenses: number; best: number }>();
  for (const { start: { winner }, defenses } of chain) {
    const row = records.get(winner.id) ?? { player: winner, reigns: 0, defenses: 0, best: 0 };
    row.reigns++;
    row.defenses += defenses.length;
    row.best = Math.max(row.best, defenses.length);
    records.set(winner.id, row);
  }
  return [...records.values()].sort((a, b) => b.best - a.best || b.defenses - a.defenses || b.reigns - a.reigns);
}
