import { describe, expect, it } from 'vitest';
import { classicScore, rankedClassics } from './hallOfFame';
import type { Game, GoalFlag, Rivalry } from './types';

const rivalry: Rivalry = { id: 'r', player_a: 'Josh', player_b: 'Brooks', created_at: '2026-01-01' };
function game(sequence: string, step = 30000): Game {
  return { id: 'g', rivalry_id: 'r', revision: 1, started_at: '2026-11-01T18:00:00Z', ended_at: '2026-11-01T19:00:00Z', goals: [...sequence].map((side, i) => ({ id: `${i}`, actor_side: side === 'a' ? 'a' : 'b', rung: 'attacker', flags: [] as GoalFlag[], elapsed_ms: (i + 1) * step, occurred_at: '2026-11-01T18:00:01Z' })) };
}
const points = (g: Game, label: string) => classicScore(g)!.factors.find(f => f.label === label)!.points;
describe('classic score', () => {
  it('excludes live, early, tied and continued games', () => {
    expect(classicScore({ ...game('aaaaaaaaaa'), ended_at: null })).toBeNull();
    for (const sequence of ['ab', 'aaaa', 'aaaaaaaaaab', 'aaaaaaaaaaa']) expect(classicScore(game(sequence))).toBeNull();
  });
  it('scores a shutout transparently without counting kickoff as a close score', () => {
    const g = game('aaaaaaaaaa');
    expect(classicScore(g)!.drama.tension).toBe(4);
    expect(points(g, 'Game length')).toBeCloseTo(25/6);
    expect(classicScore(g)!.total).toBeCloseTo(4+25/6);
  });
  it('rewards a late comeback and both sides having match point', () => {
    const g = game('ababababbbbbb' + 'aaaaaaa'); // 4–9 to 11–9
    expect((classicScore(g)!.recovery?.points ?? 0)).toBe(20);
    expect(points(g, 'Match-point drama')).toBe(8); // Both held match point, plus the 9–9 equalizer.
    expect(rankedClassics([g], [rivalry])[0].captions).toContain('Josh recovered from 4–9 to 9–9');
  });
  it('credits a six-goal recovery by the eventual loser without stacking repeated equalizers', () => {
    // Exact 12–14 timeline: 2–8, 8–8, 10–9, then four overtime equalizers.
    const exact = game('bbbbbab' + 'bab' + 'aaaaaa' + 'baabbababb');
    const rating = classicScore(exact)!;
    expect(rating.highlights.scores.at(-1)).toEqual({ a: 12, b: 14 });
    expect(classicScore(exact)!.recovery!.points).toBe(12);
    expect(rating.deficitScore).toEqual({ a: 2, b: 8 });
    expect(rating.highlights.scores[rating.recovery!.end + 1]).toEqual({ a: 8, b: 8 });
    expect(rating.highlights.moments.comeback?.value).toBe(1); // Winning record stays separate.
    expect(rankedClassics([exact], [rivalry])[0].captions).toContain('Josh recovered from 2–8 to 8–8');
    const flipped = { ...exact, goals: exact.goals.map(goal => ({ ...goal, actor_side: goal.actor_side === 'a' ? 'b' as const : 'a' as const })) };
    expect(classicScore(flipped)!.total).toBe(rating.total);
  });
  it('does not credit an unrecovered deficit or credit a later deficit using an earlier tie', () => {
    expect((classicScore(game('bbbaaabbbbbbb'))!.recovery?.points ?? 0)).toBe(0);
    expect((classicScore(game('bbbbbaaaaabbbbb'))!.recovery?.points ?? 0)).toBe(10);
    expect((classicScore(game('bbbbbbbbabb'))!.recovery?.points ?? 0)).toBe(0);
  });
  it.each([1, 2, 3, 4, 5, 6])('requires four goals erased by a losing side: %i-goal recovery', deficit => {
    const g = game('b'.repeat(deficit) + 'a'.repeat(deficit) + 'b'.repeat(10 - deficit));
    expect((classicScore(g)!.recovery?.points ?? 0)).toBe(deficit >= 4 ? deficit * 2 : 0);
  });
  it('preserves a stronger winning recovery instead of replacing it with a weaker losing recovery', () => {
    const g = game('bbbbaaaa' + 'aaaaa' + 'bbbbbbb'); // 0–4 to 4–4, then 9–4 to 9–11.
    expect((classicScore(g)!.recovery?.points ?? 0)).toBe(20);
    expect(classicScore(g)!.recovery?.won).toBe(true);
  });
  it('caps game-length points at six while retaining the six-minute benchmark', () => {
    expect(points(game('aaaaaaaaaa', 36000), 'Game length')).toBe(5);
    expect(points(game('aaaaaaaaaa', 43200), 'Game length')).toBeCloseTo(5.5);
    expect(points(game('aaaaaaaaaa', 50400), 'Game length')).toBe(6);
    expect(points(game('aaaaaaaaaa', 360000), 'Game length')).toBe(6);
  });
  it('awards beyond-benchmark bonuses and counts a dunk-bank combo once, excluding own goals', () => {
    const g = game('abababababababababaa', 120000);
    g.goals.forEach(goal => { goal.flags = ['bank', 'dunk']; });
    expect(points(g, 'Special goals')).toBe(12.5);
    expect(points(g, 'Game length')).toBe(6);
    g.goals.forEach(goal => { goal.flags = []; });
    g.goals[0].flags = ['bank', 'dunk'];
    g.goals[1] = { ...g.goals[1], actor_side: 'a', flags: ['own_goal', 'dunk'] };
    expect(points(g, 'Special goals')).toBe(1);
  });
  it.each([[8,25],[7,20],[6,15],[5,10],[4,5],[3,0],[0,0]])('awards the close-finish bonus for 10–%i', (loser, expected) => {
    expect(points(game('b'.repeat(loser)+'a'.repeat(10)), 'Close finish')).toBe(expected);
  });
  it('puts a close 10–8 ahead of a 10–4 with an early reversal and three special goals', () => {
    const close = game('aaaabbbb' + 'ab'.repeat(4) + 'aa');
    const blowout = game('ababbbbbbbabab');
    blowout.goals.slice(0,3).forEach(goal => { goal.flags = ['dunk']; });
    expect(classicScore(close)!.total).toBeGreaterThan(classicScore(blowout)!.total);
    expect(classicScore(close)!.factors.reduce((sum,f)=>sum+f.max,0)).toBe(100);
    expect(points(game('ab'.repeat(10)+'aa'), 'Total goals')).toBe(10);
    expect(points(game('ab'.repeat(13)+'aa'), 'Total goals')).toBe(12.5);
    expect(points(game('ab'.repeat(13)+'aa'), 'Close finish')).toBe(25);
  });
  it('is invariant to side swaps and ignores time spent waiting to finish', () => {
    const g = game('ababababbbbbb' + 'aaaaaaa');
    const flipped: Game = { ...g, ended_at: '2026-11-03T00:00:00Z', goals: g.goals.map(goal => ({ ...goal, actor_side: goal.actor_side === 'a' ? 'b' : 'a' })) };
    expect(classicScore(g)!.total).toBe(classicScore(flipped)!.total);
  });
  it('ranks across rivalries, skips missing rivalries and breaks ties deterministically', () => {
    const low = game('aaaaaaaaaa'), high = game('ababababbbbbb' + 'aaaaaaa');
    const rows = rankedClassics([{...low,id:'low'}, {...high,id:'b',rivalry_id:'other'}, {...high,id:'a'}, {...high,id:'orphan',rivalry_id:'missing'}], [rivalry,{...rivalry,id:'other'}]);
    expect(rows.map(row => row.game.id)).toEqual(['a','b','low']);
    expect(rows.every(row => Number.isFinite(row.rating.total) && row.rating.total >= 0)).toBe(true);
  });
  it('lets exceptional games exceed 100 while keeping finish and closeness bounded', () => {
    const g=game('a'+'bbaa'.repeat(12)+'a',30000);
    g.goals.forEach(goal=>{goal.flags=['dunk'];});
    const rating=classicScore(g)!;
    expect(rating.total).toBeGreaterThan(100);
    expect(points(g,'Competitive drama')).toBeLessThanOrEqual(40);
    expect(points(g,'Total goals')).toBeGreaterThan(10);
    expect(points(g,'Close finish')).toBe(25);
    expect(classicScore(g)!.drama.tension).toBeLessThanOrEqual(35);
  });
  it('rates the 12–10 late-comeback example including two deuce equalizers', () => {
    const g=game('baababbbaabbbbaaaaabaa',431000/22);
    g.goals[0].flags=['dunk']; g.goals[1].flags=['bank'];
    const rating=classicScore(g)!;
    expect(rating.highlights.leadChanges).toBe(3);
    expect(rating.highlights.moments.comeback?.value).toBe(4);
    expect(rating.drama.turnaround).toBeCloseTo(29.75);
    expect(rating.total).toBeCloseTo(rating.factors.reduce((sum, f) => sum + f.points, 0));
  });
  it.each([[8,0],[9,3],[10,6],[15,21]])('counts only equalizers from 9–9 onward in a %i-all sequence', (ties, expected) => {
    const g=game('ab'.repeat(ties)+'aa');
    expect(points(g,'Match-point drama')).toBe(expected);
    expect(classicScore(g)!.highlights.leadChanges).toBe(0);
  });
  it('credits an overtime equalizer caused by an own goal to the receiving side', () => {
    const g=game('ab'.repeat(10)+'aa');
    g.goals[19]={...g.goals[19],actor_side:'a',flags:['own_goal']};
    expect(points(g,'Match-point drama')).toBe(6);
    expect(classicScore(g)!.highlights.leadChanges).toBe(0);
  });
  it('recognizes seven match-point equalizers in the 15–17 comeback without inventing lead changes', () => {
    const g=game('aaaaabbbbaababbabbabababbabababb',1216175/32);
    g.goals[0].flags=['bank'];
    const rating=classicScore(g)!;
    expect(points(g,'Match-point drama')).toBe(26);
    expect(rating.highlights.leadChanges).toBe(1);
    expect(rating.highlights.moments.comeback?.value).toBe(5);
    expect(rating.drama.turnaround).toBe(26.25);
    expect(rating.total).toBeGreaterThan(80);
  });
  it('gives tight games and big comebacks independent routes to strong drama scores', () => {
    const tight = classicScore(game('a' + 'bbaa'.repeat(4) + 'a'))!;
    const turnaround = classicScore(game('bbbbbbbbb' + 'aaaaaaaaaaa'))!;
    expect(tight.drama.tension).toBe(35);
    expect(turnaround.drama.turnaround).toBe(35);
    expect(points(game('bbbbbbbbb' + 'aaaaaaaaaaa'), 'Competitive drama')).toBeGreaterThanOrEqual(35);
    expect(turnaround.drama.turnaround).toBeGreaterThan(turnaround.drama.tension);
    for (const rating of [tight, turnaround]) {
      const {tension, turnaround: recovery, overlap} = rating.drama;
      expect(overlap).toBeGreaterThanOrEqual(0);
      expect(overlap).toBeLessThanOrEqual(5);
      expect(rating.factors.find(f=>f.label==='Competitive drama')!.points).toBe(Math.max(tension,recovery)+overlap);
      expect(rating.factors.reduce((sum,f)=>sum+f.max,0)).toBe(100);
    }
  });
  it('breaks rating ties by actual time, including mixed offsets and equivalent instants', () => {
    const g = game('aaaaaaaaaa');
    const rows = rankedClassics([
      {...g, id:'later', started_at:'2026-11-02T01:00:00-08:00'},
      {...g, id:'b', started_at:'2026-11-02T08:00:00Z'},
      {...g, id:'a', started_at:'2026-11-02T00:00:00-08:00'},
    ], [rivalry]);
    expect(rows.map(row => row.game.id)).toEqual(['a', 'b', 'later']);
  });
});
