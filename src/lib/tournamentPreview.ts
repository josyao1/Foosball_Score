import { team } from './doubles';
import type { Tournament } from './tournaments';
import type { Data, Game, Rivalry } from "./types";

// A few local practice results give the pairing controls a range of real computed ratings.
export function sampleLeague(): Data {
  const created_at = "2026-01-01T12:00:00Z";
  const players = [
    "Andrew",
    "Josh",
    "Drew",
    "Frank",
    "Chris",
    "Brooks",
    "Joanna",
    "Senara",
  ].map((name) => ({ name, id: crypto.randomUUID(), created_at }));
  const games: Game[] = [],
    rivalries: Rivalry[] = [];
  for (let i = 0; i < players.length; i++)
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i],
        b = players[j],
        id = crypto.randomUUID();
      rivalries.push({
        id,
        created_at,
        player_a: a.name,
        player_b: b.name,
        members: { a: [a], b: [b] },
      });
      // Give the local preview both featured series and short matchups.
      const rounds = i === 0 ? [0, 24, 11, 5][j] ?? 1 : 1;
      for (let round = 0; round < rounds; round++) {
        const interval = 30000 + ((i + j + round) % 6) * 7000;
        const started_at = new Date(
          Date.parse(created_at) + games.length * 1200000,
        ).toISOString();
        games.push({
          id: crypto.randomUUID(),
          rivalry_id: id,
          revision: 1,
          started_at,
          ended_at: new Date(Date.parse(started_at) + 7 * interval + 10000).toISOString(),
          goals: Array.from({ length: 7 }, (_, n) => ({
            id: crypto.randomUUID(),
            actor_side: (n < 2) !== (round % 3 === 1) ? "b" : "a",
            rung: "attacker",
            flags: [],
            elapsed_ms: (n + 1) * interval,
            occurred_at: new Date(
              Date.parse(started_at) + (n + 1) * interval,
            ).toISOString(),
          })),
        });
      }
    }
  const entries = players.map(({id, name}) => ({id, name, rating: 1500, penalty: 0}));
  const pool = {created: created_at, revision: 1, double: false, best: 1, rounds: {}, forfeits: {}};
  const tournaments: Tournament[] = [
    {...pool, id: 'preview-duos', name: 'Inaugural DUOs Tournament', doubles: true,
      entries: [team(entries[1], entries[3]), team(entries[0], entries[2]), team(entries[4], entries[5]), team(entries[6], entries[7])]},
    {...pool, id: 'preview-ranked', name: 'Inaugural RANKED Tournament', entries, double: true},
    {...pool, id: 'preview-winter', name: 'Winter League Championship', entries: entries.slice(0, 4)},
  ];
  return { players, games, rivalries, tournaments };
}
