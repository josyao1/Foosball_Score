import { hasDistinctSides, matchesProfile, sidePlayers } from './participants';
import { playingTime, score } from './stats';
import { otherSide, type Game, type Rivalry, type Rung } from './types';

export const TREND_RUNGS = ['attacker', 'middle', 'defender', 'goalie'] as const;
export const TREND_RUNG_NAMES: Record<Rung, string> = { attacker: 'Attacker', middle: 'Middle', defender: 'Defender', goalie: 'Goalie' };
export function personalTrends(games: Game[], rivalries: Rivalry[], profile: string | null, now: number) {
  const parents = new Map(rivalries.filter(r => !r.deleted_at && hasDistinctSides(r)).map(r => [r.id, r]));
  const entries = games.flatMap(game => {
    const rivalry = parents.get(game.rivalry_id);
    if (!rivalry || game.deleted_at || !game.ended_at || !Number.isFinite(Date.parse(game.ended_at)) || Date.parse(game.ended_at) > now) return [];
    const side = (['a', 'b'] as const).find(s => {
      const members = sidePlayers(rivalry, s);
      return members.length === 1 && matchesProfile(members[0], profile);
    });
    if (!side) return [];
    const goals = game.goals.filter(g => g.actor_side === side && !g.flags.includes('own_goal'));
    const ms = playingTime([game]), final = score(game.goals), total = final.a + final.b;
    return [{ game, goals, ms, own: final[side], total, opponents: sidePlayers(rivalry, otherSide(side)),
      pace: Number.isFinite(ms) && ms > 0 ? goals.length * 60000 / ms : null,
      share: total > 0 ? final[side] / total * 100 : null }];
  }).sort((a, b) => Date.parse(b.game.ended_at!) - Date.parse(a.game.ended_at!) || b.game.id.localeCompare(a.game.id)).slice(0, 10);
  function aggregate(batch: typeof entries) {
    const timed = batch.filter(g => g.pace !== null);
    const ms = timed.reduce((n, g) => n + g.ms, 0);
    const goals = batch.flatMap(g => g.goals);
    const total = batch.reduce((n, g) => n + g.total, 0);
    const rungs = Object.fromEntries(TREND_RUNGS.map(rung => [rung, goals.filter(g => g.rung === rung).length])) as Record<Rung, number>;
    return { count: batch.length, timedCount: timed.length, goals: goals.length, rungs,
      pace: ms > 0 ? timed.reduce((n, g) => n + g.goals.length, 0) * 60000 / ms : null,
      share: total > 0 ? batch.reduce((n, g) => n + g.own, 0) / total * 100 : null };
  }
  const current = aggregate(entries.slice(0, 5)), previous = aggregate(entries.slice(5));
  const comparable = current.count === 5 && previous.count === 5;
  const chronological = [...entries].reverse();
  // Every point is a full five-game window. The endpoints are the two
  // nonoverlapping groups used in the figures; partial histories get no fake curve.
  const rolling = entries.length < 5 ? (entries.length ? [current] : [])
    : chronological.slice(4).map((_, i) => aggregate(chronological.slice(i, i + 5)));
  return { current, previous, entries, comparable, rolling,
    paceDelta: comparable && current.timedCount === 5 && previous.timedCount === 5 ? current.pace! - previous.pace! : null,
    shareDelta: comparable && current.share !== null && previous.share !== null ? current.share - previous.share : null };
}
