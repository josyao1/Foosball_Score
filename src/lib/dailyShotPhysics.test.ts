import { describe, expect, it } from 'vitest';
import {
  R,
  align,
  kickInput,
  canRecover,
  contact,
  cycle,
  dt,
  footReach,
  left,
  maxAngle,
  motion,
  newRun,
  play,
  right,
  rodMax,
  rodMin,
  setRod,
  simulate,
  slideBall,
  type Move,
  type Table,
} from './dailyShotPhysics';

import { daily } from './dailyShotTables';

// Fixed table and inputs captured from the preview. Keep it separate from the
// daily generator so the near-rail regression remains reproducible.
const base: Table = {
  formation: 'Long range',
  start: [260, 425],
  active: 0,
  blue: [
    [467, 156, 260],
    [336, 125, 200, 275],
  ],
  rows: [
    [94, 196],
    [174, 110, 208, 304],
    [238, 152, 274],
  ],
  phase: [0.2649706322699785, 4.130222968757153, 5.275614282116294],
};
const pass: Move = [156, 125, 65, 0.2];
function receive() {
  const run = newRun(base);
  play(run, base, pass);
  return run;
}

describe('Daily Shot possession and control', () => {
  it('keeps the final possession when a roll stops 0.43 behind the back rod at the low rail', () => {
    const run = receive();
    run.used = 4;
    const shot = play(run, base, [156, 106.24232627407824, 39, 6]);
    expect(shot.caught).toBe(0);
    expect(shot.rest?.[0]).toBeCloseTo(359.14);
    expect(shot.rest?.[1]).toBeCloseTo(467.43);
    expect(run).toMatchObject({ used: 4, done: false, kicks: 2 });
    expect(contact(run.table).angle).toBeNull();
    expect(slideBall(run.table, -50)).toBe(0);
    setRod(run.table.blue[0], 250);
    expect(contact(run.table).angle).not.toBeNull();
    play(run, base, [250, 125, 70, 1]);
    expect(run.kicks).toBe(3);
  });

  it('checks full rod travel on either side of both axles, including the corners', () => {
    base.blue.forEach((row, active) => {
      for (const x of [left + R, right - R]) {
        for (const sign of [-1, 1]) {
          expect(canRecover(row, x, row[0] + sign * footReach)).toBe(true);
          expect(canRecover(row, x, row[0] + sign * (footReach + 0.1))).toBe(false);
        }
        const t = structuredClone(base);
        t.active = active;
        t.start = [x, row[0] - 42];
        align(t, 0);
        expect(contact(t).angle).not.toBeNull();
      }
    });
    expect(canRecover([467, 46, 354], 200, 467)).toBe(false);
  });

  it('transfers a pass to a different player on the same rod without moving the ball', () => {
    const run = receive();
    expect(run).toMatchObject({ used: 0, kicks: 1, table: { active: 1, start: [260, 294] } });
    const row = run.table.blue[1];
    setRod(row, 185);
    expect(contact(run.table)).toMatchObject({ i: 2, angle: 0 });
    setRod(row, 110);
    expect(contact(run.table)).toMatchObject({ i: 3, angle: 0 });
    expect(run.table.start).toEqual([260, 294]);
    expect(base.blue[1]).toEqual([336, 125, 200, 275]);
  });

  it('dribbles with the active foot, keeps the angle, and respects both stops', () => {
    const t = receive().table;
    const original = contact(t);
    expect(slideBall(t, 15)).toBe(15);
    expect(t.start).toEqual([275, 294]);
    expect(contact(t)).toEqual(original);
    slideBall(t, 800);
    expect(t.blue[1].at(-1)).toBe(rodMax);
    expect(slideBall(t, 1)).toBe(0);
    slideBall(t, -800);
    expect(t.blue[1][1]).toBe(rodMin);
    expect(contact(t)).toEqual(original);
    expect(t.blue[0]).toEqual(base.blue[0]);
  });

  it('hands the ball to an adjacent foot if the first player cannot reach an angle', () => {
    const t = receive().table;
    setRod(t.blue[1], 204);
    t.start[0] = 204;
    expect(contact(t).i).toBe(1);
    align(t, -20);
    expect(contact(t)).toMatchObject({ i: 2, angle: -20 });
  });

  it('retains a recovered rebound, consumes one possession on a miss, and caps own goals at five used', () => {
    const run = receive();
    const rebound = play(run, base, [156, 84.79332848457555, 80, 6.4]);
    expect(rebound.caught).toBeDefined();
    expect(run.used).toBe(0);
    const lost = receive();
    play(lost, base, [156, 84.79332848457555, 80, 7.6]);
    expect(lost).toMatchObject({ used: 1, passes: 0, table: base, done: false });
    const own = receive();
    const wrongNet: Move = [156, 86.61731409782016, 80, 6.4];
    play(own, base, wrongNet);
    expect(own).toMatchObject({ own: 1, used: 2, done: false });
    play(own, base, pass);
    play(own, base, wrongNet);
    expect(own).toMatchObject({ own: 2, used: 4, passes: 0, done: false });
    play(own, base, pass);
    play(own, base, wrongNet);
    expect(own).toMatchObject({ own: 3, used: 5, done: true, goal: false });
    expect(() => play(own, base, pass)).toThrow();
  });

  it('counts a direct goal and does not let an invalid move mutate the run', () => {
    const run = receive();
    const before = structuredClone(run);
    for (const invalid of [
      [156, 125, NaN, 0],
      [156, 125, 105, 0],
      [156, 125, 30, 8.1],
      [156, 125, 30, 1, 380],
      [156, 74, 30, 1],
    ]) {
      expect(() => play(run, base, invalid)).toThrow();
      expect(run).toEqual(before);
    }
    align(run.table, -11);
    const goal = play(run, base, [156, run.table.blue[1][1], 85, 0.3]);
    expect(goal.goal).toBe(true);
    expect(goal.hits).toHaveLength(0);
    expect(run).toMatchObject({ goal: true, done: true, used: 1, passes: 1, kicks: 2 });
  });
});

describe('Daily Shot dynamics', () => {
  it('responds to kick power, rod motion and launch timing', () => {
    const slow = simulate(base, 10, 0.3);
    const fast = simulate(base, 100, 0.3);
    expect(slow.frames.length).toBeGreaterThan(fast.frames.length);
    expect(slow.caught).toBe(fast.caught);
    const t = receive().table;
    align(t, -15);
    expect(simulate(t, 85, 0.4).goal).toBe(true);
    expect(simulate(t, 85, 5.1).caught).toBe(1);
    for (let j = 0; j < 3; j++) {
      expect(motion(j, cycle)).toEqual(motion(j, 0));
      expect(motion(j, 7.99)).toEqual([0, 0]);
    }
  });

  it('replays a dribble identically without allocating animation frames', () => {
    const visible = receive(),
      replay = receive();
    slideBall(visible.table, -35);
    const move: Move = [156, 90, 91, 2.5, 225];
    const actual = play(visible, base, move);
    const check = play(replay, base, move, false);
    expect(check).toEqual({ ...actual, frames: [] });
    expect(visible).toEqual(replay);
  });

  it('keeps a blocked attacker shot caught on the middle rung as a rebound', () => {
    const base: Table = {
      formation: 'Attacking',
      active: 1,
      start: [110, 164],
      blue: [
        [307, 105, 179, 253],
        [196, 110, 194, 278],
      ],
      rows: [
        [81, 212],
        [126, 153, 285],
      ],
      phase: [3, 7],
    };
    const run = newRun(base);
    align(run.table, 38);
    const shot = play(run, base, kickInput(run.table, 70, 3.125));
    expect(shot.reason).toBe('Rebound');
    expect(run.table.active).toBe(0);
    expect(run.used).toBe(0);
    expect(run.passes).toBe(0);
  });

  it('replays changes to every rung and rejects missing handles on full tables', () => {
    const base = daily('2026-12-20');
    const run = newRun(base);
    const replay = newRun(base);
    const rows = run.table.blue;
    setRod(rows[2], rows[2][1] - 20);
    setRod(rows[3], rows[3][1] + 10);
    const input = kickInput(run.table, 70, 0.5);
    expect(() => play(replay, base, input.slice(0, 5))).toThrow();
    expect(play(run, base, input).caught).toBe(1);
    play(replay, base, input, false);
    expect(replay).toEqual(run);
    expect(replay.table.blue.slice(2)).not.toEqual(base.blue.slice(2));
  });

  it('keeps high-power and steep bank shots inside the rails including moving defender pinches', () => {
    const t = receive().table;
    t.rows = [
      [94, 195],
      [174, 75, 200, 325],
      [238, 79, 312],
    ];
    t.start[0] = 304;
    align(t, 55);
    const pinch = simulate(t, 95, 2.125);
    expect(Math.max(...pinch.frames.map((f) => f.x))).toBe(right - R);
    for (const x of [37, 118, 200, 304, 363]) {
      t.start[0] = x;
      for (const angle of [-120, -72, -61, -29, 0, 40, 67, 72, 120]) {
        align(t, angle);
        expect(Math.abs(contact(t).angle!)).toBeLessThanOrEqual(maxAngle);
        for (const power of [10, 100]) {
          const { frames } = simulate(t, power, 2);
          expect(frames.length).toBeLessThanOrEqual(1 + 5 / dt + 40);
          expect(frames.every((f) => f.x >= left + R && f.x <= right - R && Number.isFinite(f.y + f.spin))).toBe(
            true,
          );
        }
      }
    }
  });
});

describe('targeted passes', () => {
  it('rolls across the same rod, back to midfield and forward in one replayable possession', () => {
    const table = daily('2026-12-18');
    const run = newRun(table);
    const restored = newRun(table);
    for (const [rod, player, reason] of [
      [1, 2, 'Side pass'],
      [0, 2, 'Back pass'],
      [1, 2, 'Pass complete'],
    ] as const) {
      const move = kickInput(run.table, 70, 1, { rod, player });
      const shot = play(run, table, move);
      expect(shot.reason).toBe(reason);
      expect(shot.frames.length).toBeGreaterThan(40);
      expect(run.table.active).toBe(rod);
      expect(contact(run.table)).toMatchObject({ i: player, angle: 0 });
      play(restored, table, JSON.parse(JSON.stringify(move)), false);
      expect(restored).toEqual(run);
    }
    expect(run).toMatchObject({ used: 0, kicks: 3, passes: 3, done: false });
  });

  it('uses power and leaves red defenders in play on a back pass', () => {
    const t = daily('2026-12-18');
    const target = { rod: 0, player: 1 };
    expect(simulate(t, 90, 0, true, target).frames.length).toBeLessThan(
      simulate(t, 50, 0, true, target).frames.length,
    );
    t.rows = [[t.blue[1][0] + 44, t.start[0] - motion(0, 0)[0]]];
    t.phase = [0];
    expect(simulate(t, 80, 0, true, target).hits.some((hit) => hit.type === 'block')).toBe(true);
  });

  it('rejects an invalid receiver without spending a kick', () => {
    const t = daily('2026-12-18');
    const run = newRun(t);
    for (const [rod, player] of [
      [-1, 1],
      [1, 0],
      [1, 8],
      [1, 1.5],
      [1, contact(t).i],
    ]) {
      expect(() => play(run, t, kickInput(t, 80, 0, { rod, player }))).toThrow('Invalid pass');
    }
    expect(run).toEqual(newRun(t));
  });
});
