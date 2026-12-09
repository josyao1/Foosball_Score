import { expect, it } from "vitest";
import { members, pair, team } from "./doubles";
import {
  bracket,
  ticket,
  validateTournament,
  standings,
  type Tournament,
} from "./tournaments";
import { tournamentRecords } from "./tournamentRecords";
import { seedEntries } from "./tournamentSeeding";
import { attachmentOptions } from "./attachGame";
import type { Game } from "./types";

const date = "2026-12-09T12:00:00Z";
const players = Array.from("abcdef", (id, i) => ({
  id,
  name: id,
  created_at: date,
  penalty: 0,
  rating: 1800 - i * 100,
}));
const [a, b, c, d] = players;
const draw = (id = "cup", entries = [team(a, b), team(c, d)]): Tournament => ({
  id,
  name: id,
  created: date,
  revision: 0,
  entries,
  doubles: true,
  double: false,
  best: 1,
  rounds: {},
  forfeits: {},
});
const rivalry = {
  id: "r",
  created_at: date,
  player_a: "dc",
  player_b: "ba",
  members: { a: [d, c], b: [b, a] },
};
function result(t: Tournament, win: string): Game {
  const m = bracket(t, []).matches.find((m) => m.ready)!;
  return {
    id: t.id,
    revision: 1,
    started_at: date,
    ended_at: date,
    rivalry_id: "r",
    tournament: {
      id: t.id,
      a: m.a!,
      b: m.b!,
      number: 1,
      start: { a: 0, b: 0 },
      match: m.id,
    },
    goals: [
      {
        id: "g",
        actor_side: win === m.a ? "a" : "b",
        rung: "attacker",
        flags: [],
        elapsed_ms: 1,
        occurred_at: date,
      },
    ],
  };
}
it("balances strongest with weakest, covers the pool randomly and seeds by combined Elo", () => {
  expect(pair(players, "Balanced").map((e) => e.id)).toEqual([
    "a+f",
    "b+e",
    "c+d",
  ]);
  expect(
    pair(players, "Random")
      .flatMap(members)
      .map((p) => p.id)
      .sort(),
  ).toEqual(Array.from("abcdef"));
  expect(seedEntries([team(c, d), team(a, b)], "Elo")[0].id).toBe("a+b");
});
it("rejects reused players and locks teams after the first game", () => {
  const t = draw(),
    data = { players, games: [], rivalries: [rivalry] };
  validateTournament(t, data);
  expect(() =>
    validateTournament(draw("bad", [team(a, b), team(a, d)]), data),
  ).toThrow();
  expect(() =>
    validateTournament(draw("cup", [team(a, c), team(b, d)]), {
      ...data,
      tournaments: [t],
      games: [result(t, "a+b")],
    }),
  ).toThrow(/locked/);
});
it("matches reversed sides and reversed partners, including attachments and team handicaps", () => {
  const t = draw(),
    m = bracket(t, []).matches[0];
  expect(ticket(t, m, rivalry)).toMatchObject({ a: "c+d", b: "a+b" });
  const game = { ...result(t, "a+b"), tournament: undefined };
  const data = {
    players,
    games: [game],
    rivalries: [rivalry],
    tournaments: [t],
  };
  expect(attachmentOptions(game, data)[0].ticket.a).toBe("c+d");
  t.entries[0].penalty = 2;
  expect(ticket(t, m, rivalry).start).toEqual({ a: 2, b: 0 });
  expect(attachmentOptions(game, data)).toEqual([]);
});
it("credits player streaks across partners and keeps pair records separate", () => {
  const ts = [
    draw("1"),
    draw("2", [team(c, a), team(b, d)]),
    draw("3", [team(b, a), team(d, c)]),
  ];
  const games = ts.map((t) => result(t, t.entries[0].id));
  expect(tournamentRecords(ts, games, true).leaderboard[0]).toMatchObject({
    player: { id: "a" },
    titles: 3,
    titleStreak: 3,
    gameStreak: 3,
  });
  expect(tournamentRecords(ts, games).leaderboard[0]).toMatchObject({
    player: { id: "a+b" },
    titles: 2,
    titleStreak: 1,
  });
});
it.each([false, true])(
  "advances three pairs through byes and finals (double %s)",
  (double) => {
    const t = { ...draw("cup", pair(players, "Balanced")), double };
    const games: Game[] = [];
    for (let i = 0; i < 10; i++) {
      const m = bracket(t, games).matches.find((x) => x.ready);
      if (!m) break;
      const g = result(draw(), "a+b");
      games.push({
        ...g,
        id: String(i),
        tournament: { ...g.tournament!, match: m.id, a: m.b!, b: m.a! },
      });
    }
    const { champion, matches } = bracket(t, games);
    expect(champion).toBeTruthy();
    expect(standings(t, matches, champion!)[0].player.id).toBe(champion);
    if (double)
      expect(matches.some((m) => m.round === "Final reset")).toBe(true);
  },
);

it("excludes Elo-seeded doubles upsets while preserving the title", () => {
  const t: Tournament = { ...draw(), seeding: "Elo" };
  const games = [result(t, t.entries[1].id)];
  const records = tournamentRecords([t], games);
  expect(records.upsets).toEqual([]);
  expect(tournamentRecords([t], games, true).upsets).toEqual([]);
  expect(records.titles[0].player.id).toBe(t.entries[1].id);
});
