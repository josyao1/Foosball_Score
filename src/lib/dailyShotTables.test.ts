import { describe, expect, it } from 'vitest';
import {
  align,
  contact,
  cycle,
  formations,
  kickInput,
  motion,
  releaseOffset,
  playerRadius,
  R,
  newRun,
  play,
  rodMax,
  rodMin,
  simulate,
  slideBall,
  topLine,
  type Table,
} from './dailyShotPhysics';
import { daily, dayKey } from './dailyShotTables';

function dateAt(i: number) {
  return new Date(Date.UTC(2026, 11, 17 + i)).toISOString().slice(0, 10);
}

const season = Array.from({ length: 366 }, (_, i) => daily(dateAt(i)));

// Sample a 16-degree cone around the goal at half-second intervals. A window
// needs at least two neighboring aim settings, with no posts or deflections.
function scan(table: Table, power: number) {
  const middle = Math.round((Math.atan2(200 - table.start[0], table.start[1] - topLine) * 180) / Math.PI);
  let goals = 0,
    clean = 0,
    windows = 0,
    wideWindows = 0;
  const angles = new Set<number>();
  for (let t = 0; t < cycle; t += 0.5) {
    let adjacent = 0,
      widest = 0;
    for (let angle = middle - 8; angle <= middle + 8; angle += 2) {
      align(table, angle);
      const shot = simulate(table, power, t, false);
      if (shot.goal) goals++;
      if (shot.goal && !shot.hits.length) {
        angles.add(contact(table).angle!);
        clean++;
        widest = Math.max(widest, ++adjacent);
      } else adjacent = 0;
    }
    if (widest >= 2) windows++;
    if (widest >= 3) wideWindows++;
  }
  return { goals, clean, windows, wideWindows, angles: angles.size };
}

// Count rebounds too. A ball banked in by a moving defender still rewards
// tapping Kick without aiming. Include windows crossing the end of the cycle.
function unattended(table: Table, power: number) {
  const samples = 200;
  let hits = 0, clean = 0, streak = 0, first = 0, longest = 0;
  for (let i = 0; i < samples; i++) {
    const shot = simulate(table, power, cycle * i / samples, false);
    if (shot.goal) {
      if (!shot.hits.length) clean++;
      hits++;
      if (i === first) first++;
      longest = Math.max(longest, ++streak);
    } else streak = 0;
  }
  return { clean, rate: hits / samples, window: Math.min(samples, Math.max(longest, streak + first)) * cycle / samples };
}

describe('Daily Shot tables', () => {
  it('rolls over at Pacific midnight in winter and summer', () => {
    expect(dayKey(new Date('2026-12-18T07:59:59Z'))).toBe('2026-12-17');
    expect(dayKey(new Date('2026-12-18T08:00:00Z'))).toBe('2026-12-18');
    expect(dayKey(new Date('2027-07-10T06:59:59Z'))).toBe('2027-07-09');
    expect(dayKey(new Date('2027-07-10T07:00:00Z'))).toBe('2027-07-10');
  });

  it('keeps a full year of distinct formations, without sharing mutable state', () => {
    const formations = season.map(({ blue, rows }) => JSON.stringify([blue, rows]));
    expect(new Set(formations).size).toBe(366);
    expect(season.filter((t) => t.start[0] < 200)).toHaveLength(183);
    const copy = daily(dateAt(0));
    align(copy, 25);
    expect(copy).not.toEqual(season[0]);
    expect(daily(dateAt(0))).toEqual(season[0]);
    expect(daily(dateAt(366)).phase).not.toEqual(season[0].phase);
  });

  it('rotates all four formations and starts some games on the attacker', () => {
    for (const [formation, rungs] of Object.entries(formations)) {
      const dailySet = season.filter((table) => table.formation === formation);
      expect(dailySet.length).toBeGreaterThanOrEqual(91);
      for (const table of dailySet) expect(table.blue).toHaveLength(rungs.length);
    }
    expect(season.filter((t) => formations[t.formation][t.active] === 'Attacker')).toHaveLength(46);
  });

  it('keeps moving defenders inside the rails and leaves overlapping travel for adjacent blue players', () => {
    const shifts = [0, 1, 2, 3].map((j) => Array.from({ length: cycle * 20 }, (_, i) => motion(j, i / 20)[0]));
    for (const table of season) {
      table.rows.forEach((row, j) => {
        expect(row[1] + Math.min(...shifts[j])).toBeGreaterThanOrEqual(rodMin);
        expect(row.at(-1)! + Math.max(...shifts[j])).toBeLessThanOrEqual(rodMax);
      });
      for (const row of table.blue) {
        const depth = row[0] - releaseOffset(table.formation);
        for (const other of [...table.blue, ...table.rows]) {
          expect(Math.abs(other[0] - depth)).toBeGreaterThan(playerRadius + R);
        }
        const travel = rodMax - rodMin - (row.at(-1)! - row[1]);
        for (let i = 2; i < row.length; i++) {
          expect(travel).toBeGreaterThan(row[i] - row[i - 1]);
        }
      }
    }
  });

  it('rules out an unblocked goal from just tapping Kick through any clean pass chain', () => {
    for (const base of season) {
      const run = newRun(base);
      // A clean catch is independent of defender timing. Follow it to the next rod.
      for (let r = base.active; r < base.blue.length; r++) {
        if (contact(run.table).angle === null) break;
        let cleanPass;
        for (let time = 0; time < cycle; time += 0.5) {
          const shot = simulate(run.table, 70, time, false);
          if (shot.hits.length) continue;
          if (shot.goal) throw new Error('Unopposed default goal on ' + base.formation + ' rung ' + r);
          if (shot.caught === r + 1) cleanPass = time;
        }
        if (cleanPass === undefined) break;
        play(run, base, kickInput(run.table, 70, cleanPass), false);
      }
    }
  });

  it('limits accidental goals across the whole rotation, even after a pass or a power change', () => {
    // Cover all seeds, including the slot hidden by the one-off Dec 18 substitution.
    for (let i = 2; i < 368; i++) {
      const date = dateAt(i);
      const base = daily(date);
      const run = newRun(base);
      for (let r = base.active; r < base.blue.length; r++) {
        const table = run.table;
        const label = date + ' ' + formations[base.formation][r];
        const easy = unattended(table, 70);
        expect(easy.clean, label).toBe(0);
        expect(easy.rate, label).toBeLessThanOrEqual(r === base.active ? 0.05 : 0.12);
        expect(easy.window, label).toBeLessThanOrEqual(0.8);
        expect(unattended(table, 80).rate, label).toBeLessThanOrEqual(0.20);
        if (r === base.blue.length - 1) {
          expect(unattended(table, 100).rate, label).toBeLessThanOrEqual(0.20);
          align(table, 0);
          expect(unattended(table, 70).rate, label).toBeLessThanOrEqual(0.25);
          break;
        }
        align(table, 0);
        for (let t = 0; t < cycle; t += 0.5) {
          const pass = simulate(table, 70, t, false);
          if (pass.caught !== r + 1 || pass.hits.length) continue;
          play(run, base, kickInput(table, 70, t), false);
          break;
        }
        expect(run.table.active, label).toBe(r + 1);
      }
    }
  }, 60_000);

  it('offers several forgiving but nontrivial routes both from a pass and after a dribble', () => {
    for (const [i, base] of season.entries()) {
      const label = dateAt(i);
      const run = newRun(base);
      const replay = newRun(base);
      for (let r = base.active + 1; r < base.blue.length; r++) {
        align(run.table, 0);
        const windows = [];
        for (let time = 0; time < cycle; time += 0.5) {
          const pass = simulate(run.table, 70, time, false);
          if (pass.caught === r && !pass.hits.length) windows.push(time);
        }
        expect(windows.length, label).toBeGreaterThanOrEqual(4);
        const input = kickInput(run.table, 70, windows[0]);
        expect(play(run, base, input).caught, label).toBe(r);
        play(replay, base, input, false);
        expect(replay).toEqual(run);
        expect(run.used).toBe(0);
      }
      const table = run.table;
      // Timing and aiming should matter. Exclude boards with an unimpeded
      // goal from simply tapping Kick with the receiving rod untouched.
      for (let time = 0; time < cycle; time += 0.5) {
        const untouched = simulate(table, 70, time, false);
        if (untouched.goal) expect(untouched.hits.length, label).toBeGreaterThan(0);
      }
      const straight = scan(table, 70);
      expect(straight.clean, label).toBeGreaterThanOrEqual(12);
      expect(straight.clean, label).toBeLessThanOrEqual(40);
      expect(straight.goals, label).toBeLessThanOrEqual(52);
      expect(straight.windows, label).toBeGreaterThanOrEqual(4);
      expect(straight.wideWindows, label).toBeGreaterThanOrEqual(2);
      expect(straight.angles, label).toBeGreaterThanOrEqual(4);

      align(table, 0);
      const distance = slideBall(table, table.start[0] < 200 ? -36 : 36);
      expect(Math.abs(distance), label).toBe(36);
      const wide = scan(table, 79);
      expect(wide.clean, label).toBeGreaterThanOrEqual(8);
      expect(wide.windows, label).toBeGreaterThanOrEqual(2);
      expect(wide.wideWindows, label).toBeGreaterThanOrEqual(1);
    }
  }, 20_000);
});

it('advances the rotation past the one-off replacement and carries skips across midnight', () => {
  expect(daily('2026-12-18', 1)).toEqual(daily('2026-12-19'));
  expect(daily('2026-12-19', 1)).toEqual(daily('2026-12-20'));
  expect(daily('2026-12-18', 2)).toEqual(daily('2026-12-20'));
});
