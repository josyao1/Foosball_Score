import { gameHighlights } from './records';
import { clock } from './stats';
import { otherSide, playerName } from './types';
import type { Game, Rivalry, Side } from './types';

export interface ClassicFactor { label: string; points: number; max: number; detail: string; routes?: { label: string; points: number; max: number; detail: string }[] }
const clamp = (n: number, max: number) => Math.max(0, Math.min(max, n));
// Full-credit benchmarks are not caps. Beyond them, points grow at half the rate.
const benchmarkPoints = (value: number, benchmark: number, points: number) => {
  const ratio = Math.max(0,value) / benchmark;
  return points * (Math.min(ratio,1) + Math.max(0,ratio-1) / 2);
};
export const ratingLabel = (n: number) => n.toFixed(1);

interface Recovery { side: Side; value: number; start: number; end: number; points: number; won: boolean; late: boolean }
/** Goal indices bracket a deficit and the first subsequent equalizer. */
function biggestRecovery(scores: Record<Side, number>[], winningSide: Side) {
  let best: Recovery | null = null;
  for (const side of ['a', 'b'] as const) {
    let pending: Pick<Recovery, 'side' | 'value' | 'start' | 'end'> | null = null;
    for (let i = 1; i < scores.length; i++) {
      const deficit = scores[i][otherSide(side)] - scores[i][side];
      if (deficit > 0) {
        if (!pending || deficit >= pending.value) pending = { side, value: deficit, start: i - 1, end: i - 1 };
      } else if (pending) {
        const won = side === winningSide;
        const late = scores[pending.start + 1][otherSide(side)] >= 9;
        const recovered: Recovery = { ...pending, end: i - 1, won, late, points: pending.value * (won ? 3 : 2) + (late ? 5 : 0) };
        if ((won || recovered.value >= 4) && (!best || recovered.points > best.points || (recovered.points === best.points && (Number(won) > Number(best.won) || (won === best.won && recovered.start > best.start))))) best = recovered;
        pending = null;
      }
    }
  }
  return best;
}

export function classicScore(game: Game) {
  const highlights = gameHighlights(game);
  if (!highlights.moments.quickest) return null;
  const { scores, goals, leadChanges, totalMs, hadMatchPoint } = highlights;
  const close = scores.slice(1).filter(s => Math.abs(s.a - s.b) <= 2).length;
  const recovery = biggestRecovery(scores, highlights.moments.quickest.side!);
  const deficitScore = recovery ? scores[recovery.start + 1] : null;
  const specials = goals.filter(g => !g.flags.includes('own_goal') && (g.flags.includes('dunk') || g.flags.includes('bank'))).length;
  const bothMatchPoint = hadMatchPoint.a && hadMatchPoint.b;
  // Every tie from 9–9 onward saves match point, even if the same side retakes the lead.
  const deuceEqualizers = scores.filter(s => s.a === s.b && s.a >= 9).length;
  const final = scores.at(-1)!;
  const margin = Math.abs(final.a - final.b);
  // Alternative paths: neither requires the other to earn its full 35 points.
  const tension = clamp(20 * close / goals.length + Math.min(15, leadChanges * 5), 35);
  const turnaround = clamp((recovery?.points ?? 0) / 20 * 35, 35);
  const overlap = clamp((Math.min(tension, turnaround) - 17.5) / 17.5 * 5, 5);
  const drama = { tension, turnaround, overlap, route: tension >= turnaround ? 'Tight throughout' : 'Big turnaround' };
  const factors: ClassicFactor[] = [
    { label: 'Close finish', max: 25, points: clamp(25 - (margin - 2) * 5, 25), detail: `${margin}-goal winning margin. 25 points for a 2-goal finish, minus 5 per extra goal; 0 at 7 or more.` },
    { label: 'Competitive drama', max: 40, points: Math.max(tension, turnaround) + overlap,
      detail: `Use the stronger route, then add a small bonus when both are strong. ${drama.route}: ${ratingLabel(Math.max(tension, turnaround))} + ${ratingLabel(overlap)} shared-strength bonus. The bonus starts when the weaker route exceeds 17.5/35, rising to 5 when both reach 35. Routes are never added together.`,
      routes: [
        { label: 'Tight throughout', points: tension, max: 35, detail: `${close} of ${goals.length} scores within 2 goals × 20 = ${ratingLabel(20 * close / goals.length)}. ${leadChanges} lead changes × 5, capped at 15 = ${ratingLabel(Math.min(15, leadChanges * 5))}.` },
        { label: 'Big turnaround', points: turnaround, max: 35, detail: `${recovery ? `${recovery.value}-goal deficit fully erased by the eventual ${recovery.won ? 'winner' : 'loser'} × ${recovery.won ? 3 : 2}; ${recovery.late ? '+5 late-recovery bonus' : 'no late bonus'}.` : 'No qualifying recovery.'} Winning recoveries earn 3 per goal. Losing recoveries require 4+ goals erased and earn 2 per goal. Either gets +5 if the opponent was at 9+ at the low point. Use the strongest recovery once, then scale its points from 20 to 35, capped at 35.` },
      ] },
    { label: 'Total goals', max: 10, points: benchmarkPoints(goals.length-10,12,10), detail: `${goals.length} goals. Scales from 0 points at 10 goals to 10 at 22. Each goal beyond 22 adds 5/12 of a point.` },
    { label: 'Special goals', max: 5, points: benchmarkPoints(specials,5,5), detail: `${specials} dunk or bank goals. 1 point each up to 5, then 0.5 each. Combos count once; own goals don’t count.` },
    { label: 'Game length', max: 5, points: Math.min(6, benchmarkPoints(totalMs,360000,5)), detail: `${clock(totalMs)} through the final goal. 5 points at 6 minutes, then 5/12 of a point per extra minute, capped at 6 points.` },
    { label: 'Match-point drama', max: 15, points: (bothMatchPoint ? 5 : 0) + deuceEqualizers * 3, detail: `${bothMatchPoint ? 'Both sides held match point: +5.' : 'Both-sides match-point bonus: 0 (5 when both hold it).'} ${deuceEqualizers} ${deuceEqualizers === 1 ? 'equalizer' : 'equalizers'} at 9–9 or later × 3 = +${deuceEqualizers * 3}. Earlier ties don’t count. Can exceed 15.` },
  ];
  return { total: factors.reduce((sum, f) => sum + f.points, 0), factors, highlights, specials, recovery, drama, deficitScore, bothMatchPoint };
}

export function rankedClassics(games: Game[], rivalries: Rivalry[]) {
  const byId = new Map(rivalries.filter(r => !r.deleted_at).map(r => [r.id, r]));
  return games.flatMap(game => {
    const rivalry = byId.get(game.rivalry_id);
    if (!rivalry || game.deleted_at) return [];
    const rating = classicScore(game);
    if (!rating) return [];
    const captions: string[] = [];
    const recovery = rating.recovery;
    if (rating.bothMatchPoint) captions.push('Both held match point');
    if (recovery?.side && rating.deficitScore) {
      const side = recovery.side, s = rating.deficitScore;
      if (recovery.value >= 2) captions.push(`${playerName(rivalry, side)} recovered from ${s[side]}–${s[otherSide(side)]} to ${rating.highlights.scores[recovery.end + 1][side]}–${rating.highlights.scores[recovery.end + 1][otherSide(side)]}`);
    }
    if (rating.highlights.leadChanges >= 2) captions.push(`${rating.highlights.leadChanges} lead changes`);
    if (rating.specials >= 2) captions.push(`${rating.specials} special goals`);
    if (!captions.length) captions.push(`${rating.highlights.goals.length} goals in ${clock(rating.highlights.totalMs)}`);
    return [{ game, rivalry, rating, captions: captions.slice(0, 3) }];
  }).sort((a, b) => b.rating.total - a.rating.total || Date.parse(a.game.started_at) - Date.parse(b.game.started_at) || a.game.id.localeCompare(b.game.id));
}
export type RankedClassic = ReturnType<typeof rankedClassics>[number];
