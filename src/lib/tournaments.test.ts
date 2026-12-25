import { nextSeries, seriesLabel, startLabel, waitingOpponents } from "./tournamentView";
import { team } from "./doubles";
import {attachmentOptions,attachGame} from "./attachGame";
import { it, expect } from "vitest";
import {
  bracket,
  standings,
  eligible,
  prepareGame,
  validateTournament,
  ticket,
  type Tournament,
  type Match,
} from "./tournaments";
import type { Game, Side } from "./types";
import { gameScore } from "./stats";
function draw(n: number, double = false): Tournament {
  return {
    id: "cup",
    revision: 1,
    created: "",
    name: "Week",
    entries: Array.from({ length: n }, (_, i) => ({
      id: String(i + 1),
      name: "P" + (i + 1),
      penalty: 0,
      rating: 1500,
    })),
    double,
    best: 1,
    rounds: {},
    forfeits: {},
  };
}
function result(t: Tournament, m: Match, side: Side): Game {
  const now = "2026-12-07T12:00:00Z";
  const player = (id: string) => ({ id, name: id, created_at: now });
  return {
    id: m.id + "-" + m.games.length,
    revision: 1,
    rivalry_id: "r",
    started_at: now,
    ended_at: now,
    tournament: ticket(t, m, {
      id: "r",
      player_a: m.a!,
      player_b: m.b!,
      created_at: now,
      members: { a: [player(m.a!)], b: [player(m.b!)] },
    }),
    goals: [
      {
        id: "g",
        actor_side: side,
        rung: "goalie",
        flags: [],
        elapsed_ms: 0,
        occurred_at: now,
      },
    ],
  };
}
it('blocks a stale seed edit if another device starts a game, forfeits or edits the draw',()=>{
  const cup=draw(4);
  const data={players:cup.entries.map(e=>({...e,created_at:''})),tournaments:[cup],games:[],rivalries:[]};
  const edit={...cup,entries:[...cup.entries].reverse()};
  const played=result(cup,bracket(cup,[]).matches[0],'a');
  expect(()=>validateTournament(edit,data)).not.toThrow();
  for(const g of [played,{...played,ended_at:null,goals:[]},{...played,deleted_at:played.started_at}])
    expect(()=>validateTournament(edit,{...data,games:[g]})).toThrow(/draw is locked/);
  expect(()=>validateTournament(edit,{...data,tournaments:[{...cup,forfeits:{'W1-0':'1'}}]})).toThrow(/draw is locked/);
  expect(()=>validateTournament(edit,{...data,tournaments:[{...cup,revision:2}]})).toThrow(/Tournament changed/);
});

it("finishes 2,100 deterministic draws including byes, simultaneous ready rounds and resets", () => {
  let seed = 7123;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let n = 2; n <= 16; n++)
    for (const double of [false, true])
      for (let run = 0; run < 70; run++) {
        const t = draw(n, double),
          games: Game[] = [],
          losses = new Map<string, number>();
        let state = bracket(t, games);
        while (!state.champion) {
          const ready = state.matches.filter((m) => m.ready),
            m = ready[Math.floor(random() * ready.length)];
          if (!m || games.length >= 2 * n) throw Error("Stalled draw " + n);
          const side = random() < 0.5 ? "a" : "b",
            loser = side === "a" ? m.b! : m.a!;
          if (m.a === m.b) throw Error("Self matchup");
          losses.set(loser, (losses.get(loser) ?? 0) + 1);
          games.push(result(t, m, side));
          state = bracket(t, games);
          const resolved = state.matches.find(x => x.id === m.id)!;
          const out = losses.get(loser) === (double ? 2 : 1);
          if (resolved.eliminated !== (out ? loser : undefined))
            throw Error("Incorrect elimination marker in " + m.round);
        }
        expect(games.length).toBe(
          double
            ? 2 * n - 2 + Number(state.matches.at(-1)!.round === "Final reset")
            : n - 1,
        );
        for (const e of t.entries)
          if (e.id !== state.champion && losses.get(e.id) !== (double ? 2 : 1))
            throw Error("Incorrect elimination");
        expect(state.matches.some((m) => m.ready)).toBe(false);
      }
}, 30000);
it("keeps ordinary rivalry games separate and stops BO3 at two wins", () => {
  const t = draw(4);
  t.rounds.Semifinals = 3;
  const m = bracket(t, []).matches[0];
  expect([m.a, m.b]).toEqual(["1", "4"]);
  const g = result(t, m, "a"),
    ordinary = { ...g, tournament: undefined };
  expect(bracket(t, [ordinary]).matches[0].wins).toEqual([0, 0]);
  const next = bracket(t, [g]).matches[0];
  expect(next.ready).toBe(true);
  expect(next.eliminated).toBeUndefined();
  const second = result(t, next, "a");
  expect(bracket(t, [g, second]).matches[0].winner).toBe("1");
  expect(bracket(t, [g, second]).matches[0].eliminated).toBe("4");
  const d = {
    games: [g, { ...second, ended_at: null }],
    rivalries: [],
    tournaments: [t],
  };
  expect(
    prepareGame({ ...second, revision: 0 }, d, true).tournament?.notice,
  ).toContain("P4 is eliminated");
  expect(prepareGame({...second,revision:0},d,true).tournament?.notice).toBe(
    "#1 P1 1–0 #4 P4 · 0:00\n🏆 Week · Semifinals\nP1 wins the series 2–0 and advances to the final. P4 is eliminated."
  );
  expect(
    prepareGame({ ...second, revision: 0 }, d, false).tournament?.notice,
  ).toBeUndefined();
});
function notice(t: Tournament, g: Game, games: Game[] = []) {
  return prepareGame(g, {
    tournaments: [t], rivalries: [], games: [...games, { ...g, ended_at: null }],
  }, true).tournament?.notice;
}
it.each(["Random", "Manual", "Elo"] as const)("shows both seeds winner-first and skips BO1 details in %s", seeding => {
  const t = draw(4, true);
  t.seeding = seeding;
  const game = result(t, bracket(t, []).matches[0], "b");
  expect(notice(t, game)).toBe("#4 P4 1–0 #1 P1 · 0:00\n🏆 Week · Winners Semifinals\nP4 advances to the winners final. P1 enters the losers bracket.");
});
it("shows one bracket seed per team in a random doubles draw", () => {
  const t = draw(4);
  const [a, b, c, d] = t.entries;
  t.entries = [team(c, d), team(a, b)];
  t.doubles = true;
  t.seeding = "Random";
  const game = result(t, bracket(t, []).matches[0], "b");
  expect(notice(t, game)?.split("\n")[0]).toBe("#2 P1 & P2 1–0 #1 P3 & P4 · 0:00");
});
it("announces the championship without an extra series or elimination line", () => {
  const t = draw(2);
  expect(notice(t, result(t, bracket(t, []).matches[0], "b"))).toBe(
    "#2 P2 1–0 #1 P1 · 0:00\n🏆 Week · Final\n👑 P2 wins the tournament."
  );
  t.best = 5;
  const games: Game[] = [];
  const play = (side: Side) => {
    const g = result(t, bracket(t, games).matches[0], side);
    const message = notice(t, g, games);
    games.push(g);
    return message?.split("\n")[2];
  };
  expect(play("a")).toBe("P1 leads 1–0 · Best of 5");
  expect(play("b")).toBe("Series tied 1–1 · Best of 5");
  expect(play("b")).toBe("P2 leads 2–1 · Best of 5");
  expect(play("a")).toBe("Series tied 2–2 · Deciding game next.");
  expect(play("b")).toBe("👑 P2 wins the tournament, taking the series 3–2.");
});
it("follows the losers bracket to the final and saves the crown for the reset winner", () => {
  const t = draw(4, true);
  const games: Game[] = [];
  function play(round: string, side: Side = "a") {
    const match = bracket(t, games).matches.find(m => m.round === round && m.ready)!;
    const g = result(t, match, side);
    const message = notice(t, g, games);
    games.push(g);
    return message;
  }
  play("Winners · Semifinals");
  play("Winners · Semifinals");
  expect(play("Losers · Round 1")).toContain("🏆 Week · Losers R1\nP4 advances to the losers final. P3 is eliminated.");
  play("Winners · Final");
  expect(play("Losers final")).toContain("P4 advances to the grand final.");
  expect(play("Grand final", "b")?.split("\n")[2]).toBe("Bracket reset. One more series decides the title.");
  expect(play("Final reset")).toContain("👑 P1 wins the tournament.");
});
it("applies relative starts without fake goals, excludes only unequal starts and respects forfeits", () => {
  const t = draw(2);
  t.entries[0].penalty = 2;
  const m = bracket(t, []).matches[0],
    g = result(t, m, "a");
  expect(gameScore(g)).toEqual({ a: 1, b: 2 });
  expect(notice(t, g)?.split("\n")[0]).toBe("#2 P2 2–1 #1 P1 · 0:00");
  expect(g.goals).toHaveLength(1);
  expect(eligible(g)).toBe(false);
  expect(bracket(t, [g]).champion).toBe("2");
  t.entries[1].penalty = 2;
  expect(eligible(result(t, m, "a"))).toBe(true);
  t.forfeits[m.id] = "2";
  expect(bracket(t, []).champion).toBe("1");
});
it("blocks corrections invalidating an already played final", () => {
  const t = draw(4),
    [x, y] = bracket(t, []).matches;
  const games = [result(t, x, "a"), result(t, y, "b")];
  const final = result(t, bracket(t, games).matches[2], "a");
  expect(() => bracket(t, [result(t, x, "b"), games[1], final])).toThrow(
    /conflicts/,
  );
});

it("keeps finalists first and shares places after all tiebreakers", () => {
  const t = draw(4),
    [x, y] = bracket(t, []).matches;
  const games = [result(t, x, "a"), result(t, y, "a")];
  const final = result(t, bracket(t, games).matches[2], "a");
  function ranks() {
    const state = bracket(t, [...games, final]);
    return standings(t, state.matches, state.champion!);
  }
  expect(ranks().map((r) => r.rank)).toEqual([1, 2, 3, 3]);
  games[0].goals.push({ ...games[0].goals[0] });
  expect(ranks().map((r) => r.player.id)).toEqual(["1", "2", "3", "4"]);
  games[0].goals.push({ ...games[0].goals[0], actor_side: "b" });
  expect(ranks()[2]).toMatchObject({
    rank: 3,
    goals: 1,
    margin: -1,
    player: { id: "4" },
  });
});
it("uses direct series results before goals and counts no invented goals on forfeits", () => {
  const t = draw(8, true);
  // Two opening opponents can meet the same elimination round in the lower bracket.
  const [x] = bracket(t, []).matches;
  const g = result(t, x, "a");
  const lead = { ...x, winner: x.a, loser: x.b, games: [g] };
  const exit = (id: string) => ({
    ...x,
    group: "Lower",
    column: 2,
    winner: "2",
    loser: id,
    forfeit: id,
  });
  const extra = { ...result(t, x, "b") };
  extra.goals.push({ ...extra.goals[0] });
  const rows = standings(
    t,
    [lead, { ...exit(x.b!), games: [extra] }, exit(x.a!)],
    "2",
  );
  expect(rows.find((r) => r.player.id === x.a)!.rank).toBeLessThan(
    rows.find((r) => r.player.id === x.b)!.rank,
  );
});
it("separates played game totals from series forfeits and free starting goals", () => {
  const t = draw(2);
  t.best = 3;
  t.entries[1].penalty = 2;
  const match = bracket(t, []).matches[0];
  const game = result(t, match, "b");
  t.forfeits[match.id] = match.a!;
  const state = bracket(t, [game]);
  const [winner, runner] = standings(t, state.matches, state.champion!);
  expect(winner).toMatchObject({
    wins: 1,
    gameWins: 0,
    gameLosses: 1,
    goals: 1,
  });
  expect(runner).toMatchObject({
    losses: 1,
    gameWins: 1,
    gameLosses: 0,
    goals: 0,
  });
});

it('only offers a valid next game and rechecks stale selections',()=>{
 const t=draw(2,true);t.best=3;t.created='2026-12-01T00:00:00Z';
 const m=bracket(t,[]).matches[0],first=result(t,m,'a');
 const g={...first,id:'forgotten',tournament:undefined,started_at:'2026-12-07T12:01:00Z',ended_at:'2026-12-07T12:02:00Z'};
 const r={id:'r',created_at:'',player_a:'P1',player_b:'P2',members:{a:[{...t.entries[0],created_at:''}],b:[{...t.entries[1],created_at:''}]}};
 const data={rivalries:[r],games:[first,g],tournaments:[t]};
 const [choice]=attachmentOptions(g,data);
 expect(choice.ticket.number).toBe(2);
 const next=attachGame(data,choice);
 expect(bracket(t,next.games).matches[0].winner).toBe('1');
 expect(()=>attachGame(next,choice)).toThrow();
 expect(()=>attachGame({...data,tournaments:[{...t,revision:2}]},choice)).toThrow();
 for(const invalid of [{...g,goals:[]},{...g,ended_at:null},{...g,started_at:'2026-11-01'},first])
   expect(attachmentOptions(invalid,data)).toEqual([]);
 for(const invalid of [{...t,cancelled:true},{...t,deleted_at:'deleted'},{...t,forfeits:{'W1-0':'2'},double:false},
   {...t,entries:[{...t.entries[0],penalty:2},t.entries[1]]}])
   expect(attachmentOptions(g,{...data,tournaments:[invalid]})).toEqual([]);
 expect(attachmentOptions(g,{...data,games:[{...first,ended_at:null},g]})).toEqual([]);
});

it('shows the deciding match after a bye and distinguishes a loser dropping into the lower bracket', () => {
  const odd = draw(3, true);
  const initial = bracket(odd, []);
  const bye = nextSeries(odd, initial.matches, '1');
  expect(bye?.summary).toBe('Plays the winner of P2 vs P3');
  expect(bye?.source?.id).toBe('W1-1');
  const lower = bracket(odd, [result(odd, bye!.source!, 'a')]);
  const waiting = nextSeries(odd, lower.matches, '3');
  expect(waiting?.summary).toBe('Plays the loser of P1 vs P2');
  expect(waiting?.source?.id).toBe('W2-0');
  expect(nextSeries(odd, lower.matches, '1')?.summary).toBe('vs P2');
  expect(nextSeries(odd, lower.matches, 'absent')).toBeUndefined();
});

it('shows a live match from the profile perspective, even with reversed table sides', () => {
  const t = { ...draw(2), best: 3 };
  const first = result(t, bracket(t, []).matches[0], 'b');
  const m = bracket(t, [first]).matches[0];
  const second = result(t, m, 'a');
  const live = { ...second, ended_at: null, tournament: { ...second.tournament!, a: '2', b: '1' } };
  const {matches} = bracket(t, [first,live]);
  expect(startLabel(m)).toBe('Start game 2');
  expect(seriesLabel(matches[0])).toBe('Game 2 · Best of 3 · Series 0–1');
  expect(nextSeries(t,matches,'2')?.summary).toBe('vs P1 · Live 1–0 · Game 2 · Best of 3 · Series 1–0');
});

it('finds both teammates, skips eliminated players and follows a grand final reset', () => {
  const t = draw(4);
  const [a,b,c,d] = t.entries;
  const doubles = {...t, doubles:true, entries:[team(a,b),team(c,d)]};
  const drawMatches = bracket(doubles,[]).matches;
  expect(nextSeries(doubles,drawMatches,b.id)?.summary).toBe('vs P3 & P4');
  expect(nextSeries(doubles,bracket({...doubles,forfeits:{'W1-0':'1+2'}},[]).matches,a.id)).toBeUndefined();
  const reset = {...draw(2,true), forfeits:{'W1-0':'2','G1-0':'1'}};
  expect(nextSeries(reset,bracket(reset,[]).matches,'1')?.round).toBe('Final reset');
});

it('only names a known opponent and distinguishes a lower bracket drop from advancement', () => {
  const t = draw(3, true);
  const first = bracket(t, []).matches;
  expect([...waitingOpponents(t, first)]).toEqual([['W1-1', {winner:'P1'}]]);
  const after = bracket(t, [result(t, first.find(m => m.id==='W1-1')!, 'a')]);
  expect([...waitingOpponents(t, after.matches)]).toEqual([['W2-0', {loser:'P3'}]]);
  for (const drawSize of [2,4,8]) {
    const initial = draw(drawSize, true);
    expect(waitingOpponents(initial, bracket(initial, []).matches).size).toBe(0);
  }
});

it('shows both paths for a doubles series through a lower bracket bye', () => {
  const t = draw(10, true);
  const players = t.entries;
  t.entries = [0,2,4,6,8].map(i=>team(players[i],players[i+1]));
  t.doubles = true;
  t.forfeits = {'W2-1': t.entries[1].id};
  expect(waitingOpponents(t, bracket(t, []).matches).get('W1-1')).toEqual({
    winner:'P1 & P2', loser:'P3 & P4',
  });
});

it('keeps the known opponent during a series and drops the hint for the final', () => {
  const t = {...draw(3), best:3};
  const first = result(t, bracket(t, []).matches.find(m=>m.ready)!, 'a');
  const second = result(t, bracket(t, [first]).matches.find(m=>m.ready)!, 'a');
  const live = bracket(t, [first, {...second, ended_at:null}]);
  expect(waitingOpponents(t, live.matches).get('W1-1')).toEqual({winner:'P1'});
  expect(waitingOpponents(t, bracket(t, [first,second]).matches).size).toBe(0);
});
