import { divisionQualifiers, MIN_DIVISION_SOLOS } from './divisionRecords';
import { playerDivision } from './divisions';
import { sidePlayers } from './participants';
import { SEASON_ONE_START } from './seasonDates';
import type { SeasonFilter } from './seasons';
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
export type Reign = {
  start: Result;
  defenses: Result[];
  firstHold: boolean;
  // A return references the holder’s actual title game, never a fabricated result.
  returned?: boolean;
  vacated?: boolean;
};

function contest(chain: Reign[], holders: Set<string>, result: Result) {
  const current = chain.at(-1);
  if (!current || current.vacated || current.start.winner.id === result.loser.id) {
    chain.push({ start: result, defenses: [], firstHold: !holders.has(result.winner.id) });
    holders.add(result.winner.id);
  } else if (current.start.winner.id === result.winner.id) {
    current.defenses.push(result);
  }
}

const isAndrew = (player: Player) => player.name.trim().toLowerCase() === 'andrew';

function contests(a: Player, b: Player, qualified: Set<string>, asOf: number) {
  const ids: CrownId[] = ['league'];
  if (qualified.has(a.id) && qualified.has(b.id)) {
    const da = playerDivision(a, asOf), db = playerDivision(b, asOf);
    if (da === db) ids.push(da);
  }
  if (!isAndrew(a) && !isAndrew(b)) ids.push('non-andrew');
  return ids;
}

function crownState(games: Game[], rivalries: Rivalry[], now = Date.now()) {
  const results: Result[] = [];
  const seasonZeroCounts = new Map<string, number>();
  const qualified = divisionQualifiers(games, rivalries, now, (game, ended, winner, loser, won, lost) => {
    results.push({ id: game.id, ended, winner, loser, won, lost });
    if (now >= SEASON_ONE_START && ended < SEASON_ONE_START) {
      for (const {id} of [winner, loser]) seasonZeroCounts.set(id, (seasonZeroCounts.get(id) ?? 0) + 1);
    }
  });
  results.sort((a, b) => a.ended - b.ended || a.id.localeCompare(b.id));

  // Newly qualified players can unlock earlier games within the open season only.
  const closingRoster = now < SEASON_ONE_START ? qualified :
    new Set([...qualified].filter(id => (seasonZeroCounts.get(id) ?? 0) >= MIN_DIVISION_SOLOS));
  const chains: Record<CrownId, Reign[]> = { league: [], d1: [], d2: [], 'non-andrew': [] };
  const holders: Record<CrownId, Set<string>> = {
    league: new Set(), d1: new Set(), d2: new Set(), 'non-andrew': new Set(),
  };
  const challenge = (id: CrownId, game: Result) => contest(chains[id], holders[id], game);
  function resetDivisions() {
    for (const id of ['d1', 'd2'] as const) {
      const chain = chains[id];
      const closing = chain.at(-1);
      if (!closing || playerDivision(closing.start.winner, SEASON_ONE_START) === id) continue;
      const prior = [...chain].reverse().find(r => playerDivision(r.start.winner, SEASON_ONE_START) === id);
      if (prior) chain.push({ start: prior.start, firstHold: false, defenses: [], returned: true });
      else closing.vacated = true;
    }
  }
  let pendingReset = now >= SEASON_ONE_START;
  for (const result of results) {
    if (pendingReset && result.ended >= SEASON_ONE_START) {
      resetDivisions();
      pendingReset = false;
    }
    const { winner, loser } = result;
    const roster = result.ended < SEASON_ONE_START ? closingRoster : qualified;
    for (const id of contests(winner, loser, roster, result.ended)) challenge(id, result);
  }
  if (pendingReset) resetDivisions();
  return {chains, qualified};
}

export function crownHistories(games: Game[], rivalries: Rivalry[], now = Date.now()) {
  return crownState(games, rivalries, now).chains;
}

// Split the reign spanning kickoff so its holder can defend or lose immediately.
export function crownSeason(chain: Reign[], season: SeasonFilter): Reign[] {
  if (season === 'all') return chain;
  const index = chain.findIndex(r => r.returned || r.start.ended >= SEASON_ONE_START);
  const split = index < 0 ? chain.length : index;
  if (!split) return season === '0' ? [] : chain;
  const closing = chain[split - 1];
  if (season === '0') {
    const { vacated, ...original } = closing;
    return [...chain.slice(0, split - 1), {
      ...original, defenses: closing.defenses.filter(d => d.ended < SEASON_ONE_START),
    }];
  }
  if (closing.vacated || chain[split]?.returned) return chain.slice(split);
  return [{
    ...closing, firstHold: false,
    defenses: closing.defenses.filter(d => d.ended >= SEASON_ONE_START),
  }, ...chain.slice(split)];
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
  return [...records.values()].sort((a, b) => b.defenses - a.defenses || b.best - a.best || b.reigns - a.reigns);
}
