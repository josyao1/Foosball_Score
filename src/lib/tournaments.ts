import { members, sideId, type Pairing } from './doubles';
import type { Game, Data, Rivalry } from "./types";
import { sidePlayers } from "./participants";
import { PLAYOFF_ID, playoffNotice } from './promotion';
import { SEASON_ONE_START } from './seasonDates';
import { gameScore, clock, duration, isWinningScore } from "./stats";
import { isTournamentScheduled } from './tournamentSchedule';
export type Entry = {
  members?: [Entry, Entry];
  id: string;
  name: string;
  penalty: number;
  rating: number;
};
export type Tournament = {
  doubles?: boolean;
  pairing?: Pairing;
  id: string;
  name: string;
  revision: number;
  created: string;
  starts_at?: string;
  entries: Entry[];
  seeding?: import("./tournamentSeeding").Seeding;
  double: boolean;
  best: number;
  rounds: Record<string, number>;
  forfeits: Record<string, string>;
  cancelled?: boolean;
  deleted_at?: string;
};
export type Ticket = {
  id: string;
  match: string;
  a: string;
  b: string;
  start: { a: number; b: number };
  number: number;
  // a and b remain the seeded entries. Only the game rivalry loses this player.
  out?: string;
  notice?: string;
};
// Keep persisted round keys unchanged; simplify only their visible labels.
export const roundLabel = (round: string) => round.replace(/^Winners · /, "");
export const eligible = (g: Game) =>
  !g.tournament?.start.a && !g.tournament?.start.b;
// null means an empty seed. undefined means a player is still to be decided.
type Slot = string | null | undefined;
export type Match = {
  id: string;
  group: string;
  round: string;
  column: number;
  index: number;
  a: Slot;
  b: Slot;
  winner: Slot;
  loser: Slot;
  eliminated?: string;
  wins: number[];
  games: Game[];
  best: number;
  bye: boolean;
  ready: boolean;
  forfeit?: string;
  sources: string[];
};
export function bracket(t: Tournament, games: Game[]) {
  const matches: Match[] = [];
  const linked = games.filter(
    (g) => !g.deleted_at && g.tournament?.id === t.id,
  );
  function add(
    group: string,
    column: number,
    index: number,
    round: string,
    a: Slot,
    b: Slot,
    sources: string[] = [],
  ) {
    const id = group[0] + column + "-" + index,
      best = t.rounds[round] ?? t.best;
    const series = linked
      .filter((g) => g.tournament!.match === id)
      .sort((x, y) => x.tournament!.number - y.tournament!.number);
    const wins = [0, 0],
      bye = a === null || b === null,
      forfeit = t.forfeits[id];
    let winner: Slot = bye ? (a ?? (a === null ? b : undefined)) : undefined,
      loser: Slot = bye ? null : undefined;
    for (const [i, g] of series.entries()) {
      const k = g.tournament!;
      if (
        !a ||
        !b ||
        winner ||
        k.number !== i + 1 ||
        !((k.a === a && k.b === b) || (k.a === b && k.b === a)) ||
        (!g.ended_at && i !== series.length - 1)
      )
        throw Error(
          "This change conflicts with a game already started in the bracket.",
        );
      if (!g.ended_at) continue;
      const s = gameScore(g);
      if (s.a === s.b) throw Error("Tournament games need a winner.");
      const side = (s.a > s.b ? k.a : k.b) === a ? 0 : 1;
      if (++wins[side] > best / 2) {
        winner = side ? b : a;
        loser = side ? a : b;
      }
    }
    if (forfeit) {
      if (
        !a ||
        !b ||
        winner ||
        series.some((g) => !g.ended_at) ||
        ![a, b].includes(forfeit)
      )
        throw Error("This series cannot be forfeited.");
      loser = forfeit;
      winner = a === forfeit ? b : a;
    }
    const m: Match = {
      id,
      group,
      column,
      index,
      round,
      a,
      b,
      winner,
      loser,
      bye,
      wins,
      games: series,
      best,
      forfeit,
      sources,
      ready: !!(a && b && !winner && !t.cancelled),
    };
    matches.push(m);
    return m;
  }
  let order = [1, 2];
  while (order.length < t.entries.length) {
    const n = order.length * 2;
    order = order.flatMap((x) => [x, n + 1 - x]);
  }
  const n = Math.log2(order.length),
    seed = (i: number) => t.entries[order[i] - 1]?.id ?? null;
  const pair = (count: number, fn: (i: number) => Match) =>
    Array.from({ length: count }, (_, i) => fn(i));
  let upper: Match[] = [],
    lower: Match[] = [];
  for (let r = 1; r <= n; r++) {
    const label =
      ["Final", "Semifinals", "Quarterfinals"][n - r] ??
      "Round of " + 2 ** (n - r + 1);
    upper = pair(order.length / 2 ** r, (i) => {
      const x = upper[2 * i],
        y = upper[2 * i + 1];
      return add(
        "Winners",
        r,
        i,
        (t.double ? "Winners · " : "") + label,
        r === 1 ? seed(2 * i) : x.winner,
        r === 1 ? seed(2 * i + 1) : y.winner,
        r === 1 ? [] : [x.id, y.id],
      );
    });
    if (!t.double || n === 1) continue;
    const low = (c: number, i: number, a: Slot, b: Slot, x: Match, y: Match) =>
      add(
        "Lower",
        c,
        i,
        c === 2 * n - 2 ? "Losers final" : "Losers · Round " + c,
        a,
        b,
        [x.id, y.id],
      );
    if (r === 1)
      lower = pair(upper.length / 2, (i) => {
        const x = upper[i * 2],
          y = upper[i * 2 + 1];
        return low(1, i, x.loser, y.loser, x, y);
      });
    else {
      if (r > 2)
        lower = pair(lower.length / 2, (i) => {
          const x = lower[i * 2],
            y = lower[i * 2 + 1];
          return low(2 * r - 3, i, x.winner, y.winner, x, y);
        });
      lower = pair(upper.length, (i) => {
        const x = lower[i],
          y = upper[upper.length - 1 - i];
        return low(2 * r - 2, i, x.winner, y.loser, x, y);
      });
    }
  }
  let final = upper[0];
  if (t.double) {
    const l = lower[0];
    final = add(
      "Grand",
      1,
      0,
      "Grand final",
      final.winner,
      l ? l.winner : final.loser,
      l ? [final.id, l.id] : [final.id],
    );
    if (final.winner && final.winner === final.b)
      final = add("Grand", 2, 0, "Final reset", final.a, final.b, [final.id]);
  }
  if (
    matches.reduce((v, m) => v + m.games.length, 0) !== linked.length ||
    Object.keys(t.forfeits).some((id) => !matches.some((m) => m.id === id))
  )
    throw Error("A later round depends on this result.");
  // Only the deciding final eliminates a finalist when the bracket resets.
  for (const m of matches) {
    if (m.loser && (!t.double || m.group === "Lower" || m === final))
      m.eliminated = m.loser;
  }
  return { matches, champion: final.winner };
}
export function gameTeams(t: Tournament, m: Match, out?: string) {
  const first = t.entries.find(e => e.id === m.a);
  const second = t.entries.find(e => e.id === m.b);
  if (!m.ready || m.games.some(g => !g.ended_at) || !first || !second || m.a === m.b)
    throw Error("Refresh the bracket before starting this game.");
  const teams = [first, second];
  if (out !== undefined && (!t.doubles || !teams.some(e => e.members?.some(p => p.id === out))))
    throw Error("Choose one player from this doubles matchup.");
  return teams.map(entry => ({
    id: entry.id,
    playing: members(entry).filter(p => p.id !== out),
  }));
}

export function ticket(t: Tournament, m: Match, r: Rivalry, out?: string): Ticket {
  const teams = gameTeams(t, m, out);
  // Existing 1v2 rivalries can be stored in the opposite order to the bracket.
  const [a, b] = (["a", "b"] as const).map(side =>
    teams.find(team => sideId(team.playing) === sideId(sidePlayers(r, side)))?.id
  );
  if (!a || !b || a === b)
    throw Error("Refresh the bracket before starting this game.");
  const delta =
    t.entries.find((e) => e.id === a)!.penalty -
    t.entries.find((e) => e.id === b)!.penalty;
  return {
    id: t.id,
    match: m.id,
    a,
    b,
    start: { a: Math.max(0, -delta), b: Math.max(0, delta) },
    number: m.games.length + 1,
    ...(out === undefined ? {} : {out}),
  };
}
export function validateTournament(t: Tournament, d: Data) {
  const old = d.tournaments?.find((x) => x.id === t.id);
  if (t.starts_at && !Number.isFinite(Date.parse(t.starts_at)))
    throw Error('Choose a valid tournament start time.');
  if (old?.deleted_at) throw Error('Tournament unavailable.');
  if ((old?.revision ?? 0) !== t.revision)
    throw Error("Tournament changed. Refresh and try again.");
  if (
    new Set(t.entries.flatMap(members).map(p=>p.id)).size !== t.entries.length*(t.doubles?2:1) ||
    !t.name.trim() ||
    t.entries.length < 2 ||
    new Set(t.entries.map((e) => e.id)).size !== t.entries.length ||
    t.entries.some(
      (e) =>
        !Number.isInteger(e.penalty) ||
        e.penalty < 0 ||
        e.penalty > 9 ||
        !!e.members !== !!t.doubles || members(e).length !== (t.doubles?2:1) || sideId(members(e))!==e.id ||
        members(e).some(member=>!d.players?.some(p=>p.id===member.id)),
    ) ||
    [t.best, ...Object.values(t.rounds)].some((n) => ![1, 3, 5, 7].includes(n))
  )
    throw Error("Check the name, players and series settings.");
  const games = d.games.filter((g) => g.tournament?.id === t.id);
  if (
    old &&
    (games.length || Object.keys(old.forfeits).length) &&
    (["entries", "doubles", "pairing", "seeding", "double", "rounds", "best", "starts_at"] as const).some(
      (k) => JSON.stringify(old[k]) !== JSON.stringify(t[k]),
    )
  )
    throw Error("The draw is locked after play begins.");
  if (t.cancelled && games.some((g) => !g.ended_at))
    throw Error("Finish or discard live games before cancelling.");
  bracket(t, games);
}
function tournamentRound(round: string) {
  return round.replace(/^Losers · Round /, "Losers R").replace(/^Winners · /, "Winners ");
}

function tournamentOutcome(t: Tournament, matches: Match[], m: Match, champion: Slot) {
  const name = (id: Slot) => t.entries.find(e => e.id === id)!.name;
  const verb = (base: string) => t.doubles ? base : base + "s";
  const score = `${Math.max(...m.wins)}–${Math.min(...m.wins)}`;
  if (!m.winner) {
    const [a, b] = m.wins;
    const status = a === b ? `Series tied ${score}` : `${name(a > b ? m.a : m.b)} ${verb("lead")} ${score}`;
    return status + (a + b === m.best - 1 ? " · Deciding game next." : ` · Best of ${m.best}`);
  }
  const winner = name(m.winner);
  if (champion) {
    const series = m.best > 1 ? `, taking the series ${score}` : "";
    return `👑 ${winner} ${verb("win")} the tournament${series}.`;
  }
  if (m.group === "Grand") {
    const series = m.best > 1 ? `${winner} ${verb("win")} the series ${score}. ` : "";
    return series + "Bracket reset. One more series decides the title.";
  }
  // Follow the actual open slot so byes and two-entry double draws work too.
  const next = (id: Slot) => matches.find(x => !x.winner && !x.bye && (x.a === id || x.b === id));
  const round = next(m.winner)?.round;
  const destination = round?.startsWith("Losers · Round ")
    ? " to losers round " + round.slice("Losers · Round ".length)
    : round ? " to the " + tournamentRound(round).toLowerCase() : "";
  const series = m.best > 1 ? `${verb("win")} the series ${score} and ` : "";
  const loss = m.eliminated ? (t.doubles ? "are eliminated" : "is eliminated")
    : next(m.loser)?.group === "Grand" ? `${verb("move")} to the grand final`
    : `${verb("enter")} the losers bracket`;
  return `${winner} ${series}${verb("advance")}${destination}. ${name(m.loser)} ${loss}.`;
}

export function prepareGame(g: Game, d: Data, notify: boolean) {
  const k = g.tournament;
  if (!k) return g;
  const t = d.tournaments?.find((x) => x.id === k.id);
  if (!t || t.cancelled || t.deleted_at) throw Error("Tournament unavailable.");
  const old = d.games.find((x) => x.id === g.id);
  if (t.id === PLAYOFF_ID) {
    if (Date.now() >= SEASON_ONE_START && (!old || old.ended_at) || (g.ended_at && Date.parse(g.ended_at) >= SEASON_ONE_START))
      throw Error('The playoff closed at midnight Pacific on January 1.');
    if (g.ended_at && !isWinningScore(gameScore(g))) throw Error('Play to 10 and win by two.');
  }
  if (old && (old.tournament?.out !== k.out || old.rivalry_id !== g.rivalry_id))
    throw Error("The lineup is fixed for this game.");
  if (!old) {
    if (isTournamentScheduled(t)) throw Error('This tournament has not started yet.');
    const m = bracket(t, d.games).matches.find((x) => x.id === k.match);
    const rivalry = d.rivalries.find(r => r.id === g.rivalry_id && !r.deleted_at);
    // JSON key order can change when a saved ticket is restored.
    const expected = m && rivalry && ticket(t, m, rivalry, k.out);
    if (!expected || k.a !== expected.a || k.b !== expected.b ||
        k.number !== expected.number || k.notice !== undefined ||
        k.start?.a !== expected.start.a || k.start?.b !== expected.start.b)
      throw Error("The bracket changed. Refresh before starting.");
  }
  const state = bracket(t, [...d.games.filter((x) => x.id !== g.id), g]);
  if (!g.ended_at || old?.ended_at || !notify) return g;
  const m = state.matches.find((x) => x.id === k.match)!;
  const name = (id: Slot) => t.entries.find((e) => e.id === id)?.name ?? "";
  if (t.id === PLAYOFF_ID) return { ...g, tournament: { ...k, notice: playoffNotice(t,m,g) } };
  const seededName = (id: Slot) => {
    const index = t.entries.findIndex(e => e.id === id);
    const team = t.entries[index];
    const absent = team.members?.find(p => p.id === k.out);
    const label = absent ? team.members!.find(p => p.id !== k.out)!.name + " (" + absent.name + " out)" : team.name;
    return `#${index + 1} ${label}`;
  };
  const s = gameScore(g),
    first = s.a > s.b ? k.a : k.b,
    last = first === k.a ? k.b : k.a;
  const lines = [
    `${seededName(first)} ${Math.max(s.a, s.b)}–${Math.min(s.a, s.b)} ${seededName(last)} · ${clock(duration(g))}`,
    `🏆 ${t.name.trim()} · ${tournamentRound(m.round)}`,
    tournamentOutcome(t, state.matches, m, state.champion),
  ];
  if (!eligible(g))
    lines.push(
      "Handicap · " +
        name(k.a) +
        " " +
        k.start.a +
        "–" +
        k.start.b +
        " " +
        name(k.b) +
        " at kickoff · Unrated",
    );
  return { ...g, tournament: { ...k, notice: lines.join("\n") } };
}

// The last loss determines placement. In a reset, the first grand final
// eliminates nobody. Compare only players eliminated at the same stage.
export function standings(t: Tournament, matches: Match[], champion: string) {
  const rows = t.entries.map((player) => ({
    player,
    stage: player.id === champion ? Infinity : 0,
    wins: 0,
    losses: 0,
    gameWins: 0,
    gameLosses: 0,
    goals: 0,
    margin: 0,
    h2h: 0,
    rank: 0,
  }));
  const byId = new Map(rows.map((r) => [r.player.id, r]));
  const decided = matches.filter((m) => m.winner && m.loser);
  for (const m of decided) {
    const winner = byId.get(m.winner!)!,
      loser = byId.get(m.loser!)!;
    winner.wins++;
    loser.losses++;
    if (loser.player.id !== champion)
      loser.stage = m.group === "Grand" ? Number.MAX_SAFE_INTEGER : m.column;
    for (const g of m.games) {
      if (!g.ended_at) continue;
      const k = g.tournament!,
        s = gameScore(g);
      const a = s.a - k.start.a,
        b = s.b - k.start.b;
      const x = byId.get(k.a)!,
        y = byId.get(k.b)!;
      const [won, lost] = s.a > s.b ? [x, y] : [y, x];
      won.gameWins++;
      lost.gameLosses++;
      x.goals += a;
      y.goals += b;
      x.margin += a - b;
      y.margin += b - a;
    }
  }
  // Net series wins within the group avoid a non-transitive pairwise sort.
  for (const m of decided) {
    const w = byId.get(m.winner!)!,
      l = byId.get(m.loser!)!;
    if (w.stage === l.stage) {
      w.h2h++;
      l.h2h--;
    }
  }
  const compare = (a: (typeof rows)[number], b: typeof a) =>
    b.stage - a.stage ||
    b.h2h - a.h2h ||
    b.goals - a.goals ||
    b.margin - a.margin;
  rows.sort(compare);
  rows.forEach(
    (row, i) =>
      (row.rank =
        i && compare(row, rows[i - 1]) === 0 ? rows[i - 1].rank : i + 1),
  );
  return rows;
}
