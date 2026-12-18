import { possessionLimit, type Finish } from './dailyShotRules';

// Table coordinates follow the rods: x runs down a rod, y runs from the
// opponent's goal to ours. A rod stores [depth, player1, player2, ...].
export type Point = [x: number, y: number];
export const formations = {
  'Long range': ['Goalie', 'Defender'],
  Midfield: ['Defender', 'Middle'],
  Attacking: ['Middle', 'Attacker'],
  'Full table': ['Goalie', 'Defender', 'Middle', 'Attacker'],
} as const;
export type Formation = keyof typeof formations;
export type Table = {
  formation: Formation;
  start: Point;
  rest?: Point;
  active: number;
  blue: number[][];
  rows: number[][];
  phase: number[];
};
export type Frame = { x: number; y: number; spin: number };
export type Hit = { i: number; x: number; y: number; type: 'rail' | 'post' | 'block' | 'end' };
export type Shot = {
  frames: Frame[];
  hits: Hit[];
  reason: string;
  completedPass?: boolean;
  goal?: boolean;
  own?: boolean;
} & ({ caught: number; start: Point; rest?: Point } | { caught?: undefined; start?: undefined; rest?: undefined });
// The first five fields keep the original two-rod replay format.
export type Move = [number, number, number, number] | [number, number, number, number, number, ...number[]];
// Rod indices start at zero. Players start at one, after the rod depth.
export type PassTarget = { rod: number; player: number };
export function kickInput(table: Table, power: number, time: number, pass?: PassTarget): Move {
  const [back, next, ...rest] = table.blue.map((row) => row[1]);
  return [back, next, power, time, table.start[0], ...rest, ...(pass ? [pass.rod, pass.player] : [])];
}
export type Run = Finish & { table: Table; done: boolean };

export const dt = 1 / 240,
  cycle = 8;
export const R = 11,
  playerRadius = 16,
  kickOffset = 42,
  footReach = 55;
// On denser tables, trap closer to the foot so the ball clears the next rod.
export const releaseOffset = (formation: Formation) => (formation === 'Long range' ? kickOffset : 32);
export const rodMin = 46,
  rodMax = 354,
  maxAngle = 72;
export const left = 26,
  right = 374,
  topLine = 48,
  bottom = 501,
  mouth = 58;
const center = 200,
  postRadius = 4,
  rad = Math.PI / 180;
const minX = left + R,
  maxX = right - R;
const touch = R + playerRadius;
export const contactRadius = 25.8;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

// Each defender row has its own start time, duration and destination per slide.
// Cubic easing brings both the rod and its collision velocity to rest at each stop.
const moves = [
  [
    [0.6, 0.58, -37],
    [1.65, 0.46, 14],
    [2.82, 0.52, 39],
    [3.8, 0.36, 18],
    [4.8, 0.7, -24],
    [6.1, 0.53, 30],
    [7.18, 0.49, 0],
  ],
  [
    [0.26, 0.57, 27],
    [1.8, 0.42, -9],
    [2.76, 0.36, -28],
    [4.1, 0.5, 0],
    [5.1, 0.51, 27],
    [6.69, 0.5, 0],
  ],
  [
    [1.11, 0.61, 41],
    [2.4, 0.55, -12],
    [3.96, 0.35, -32],
    [5.23, 0.7, 30],
    [6.22, 0.41, 11],
    [7.3, 0.38, 0],
  ],
  [
    [0.4, 0.52, 30],
    [1.43, 0.48, -15],
    [2.94, 0.49, 21],
    [4.47, 0.68, -34],
    [5.77, 0.51, 12],
    [7.12, 0.66, 0],
  ],
];
export function motion(j: number, time: number): [shift: number, velocity: number] {
  const t = time % cycle;
  let from = 0;
  for (const [start, duration, to] of moves[j]) {
    if (t < start) break;
    if (t < start + duration) {
      const q = (t - start) / duration;
      return [from + (to - from) * q * q * (3 - 2 * q), (6 * q * (1 - q) * (to - from)) / duration];
    }
    from = to;
  }
  return [from, 0];
}

export function nearest(row: number[], x: number) {
  let best = 1;
  for (let i = 2; i < row.length; i++) {
    if (Math.abs(row[i] - x) < Math.abs(row[best] - x)) best = i;
  }
  return best;
}

// A stopped ball can be scooped up on either side of the axle. Include
// every player's legal travel, even if no one is next to the ball yet.
export function canRecover(row: number[], x: number, y: number) {
  if (Math.abs(row[0] - y) > footReach) return false;
  const minShift = rodMin - row[1],
    maxShift = rodMax - row[row.length - 1];
  return row.some((p, i) => i > 0 && x >= p + minShift - contactRadius && x <= p + maxShift + contactRadius);
}

export function setRod(row: number[], first: number) {
  // Re-anchor the fixed spacing rather than accumulating fractional drag
  // deltas. Replaying only the final handle position must give the same kick.
  const origin = row[1];
  const spacing = (i: number) => Math.round((row[i] - origin) * 1e6) / 1e6;
  const target = clamp(first, rodMin, rodMax - spacing(row.length - 1));
  for (let i = 1; i < row.length; i++) row[i] = target + spacing(i);
  return target - origin;
}

export function contact(t: Table) {
  const row = t.blue[t.active],
    i = nearest(row, t.start[0]),
    offset = row[i] - t.start[0];
  if (Math.abs(offset) > contactRadius) return { i, offset, angle: null };
  const angle = clamp(Math.round(-Math.asin(offset / touch) / rad), -maxAngle, maxAngle) || 0;
  return { i, offset, angle };
}

// Pick the closest player who can actually reach the requested angle.
// At a travel limit, handing off to the next player may open the lane.
export function align(t: Table, angle: number) {
  const row = t.blue[t.active];
  const target = t.start[0] - touch * Math.sin(clamp(angle, -maxAngle, maxAngle) * rad);
  const lo = rodMin - row[1],
    hi = rodMax - row[row.length - 1];
  let best = Infinity,
    shift = 0;
  for (let i = 1; i < row.length; i++) {
    const ideal = target - row[i],
      actual = clamp(ideal, lo, hi);
    const error = Math.abs(ideal - actual);
    if (error < best || (error === best && Math.abs(actual) < Math.abs(shift))) {
      shift = actual;
      best = error;
    }
  }
  setRod(row, row[1] + shift);
}

// Dragging a trapped ball carries it with the player, preserving the kick
// angle. Dragging just the rod instead leaves the ball for a handoff.
export function slideBall(t: Table, delta: number) {
  if (t.rest || contact(t).angle === null || !Number.isFinite(delta)) return 0;
  const row = t.blue[t.active],
    x = t.start[0];
  const shift = setRod(row, row[1] + clamp(delta, minX - x, maxX - x));
  t.start[0] = clamp(x + shift, minX, maxX);
  return shift;
}

export function newRun(base: Table): Run {
  return { table: structuredClone(base), used: 0, kicks: 0, passes: 0, own: 0, goal: false, done: false };
}

export function passDestination(t: Table, { rod, player }: PassTarget): Point {
  const row = t.blue[rod];
  if (
    !Number.isInteger(rod) ||
    !row ||
    !Number.isInteger(player) ||
    player < 1 ||
    player >= row.length ||
    (rod === t.active && player === contact(t).i)
  )
    throw Error('Invalid pass');
  // Side passes roll across the toes. Other passes aim at the receiving foot.
  return [row[player], rod === t.active ? t.start[1] : row[0]];
}

// Resolve one kick with fixed steps, independent of rendering speed. Skip
// frame storage when testing layouts or replaying a saved round.
export function simulate(t: Table, power: number, time: number, animate = true, pass?: PassTarget): Shot {
  const { angle, i: sender } = contact(t);
  if (angle === null) throw Error('No contact');
  const a = angle * rad,
    speed = (205 + power * 7.5) * (1 - 0.18 * Math.abs(Math.sin(a)));
  let [x, y] = t.start,
    vx = Math.sin(a) * speed,
    vy = -Math.cos(a) * speed,
    spin = 0;
  if (pass) {
    const [tx, ty] = passDestination(t, pass);
    const scale = (190 + power * 5) / Math.hypot(tx - x, ty - y);
    vx = (tx - x) * scale;
    vy = (ty - y) * scale;
  }
  const frames: Frame[] = animate ? [{ x, y, spin }] : [],
    hits: Hit[] = [];
  let i = 0;
  function impact(type: Hit['type']) {
    hits.push({ i, x, y, type });
  }
  function trap(r: number, k: number): Shot {
    const row = t.blue[r],
      target = row[0] - releaseOffset(t.formation);
    const complete = pass && r === pass.rod && k === pass.player && !hits.length;
    const tx = complete ? row[k] : clamp(row[k] + clamp(x - row[k], -20, 20), minX + R, maxX - R);
    const completedPass = !!complete || (r > t.active && !hits.some((hit) => hit.type === 'block'));
    let reason = completedPass ? 'Pass complete' : 'Rebound';
    if (complete && r <= t.active) reason = r === t.active ? 'Side pass' : 'Back pass';
    if (animate) {
      for (let step = 1; step <= 40; step++) {
        frames.push({
          x: x + ((tx - x) * step) / 40,
          y: y + ((target - y) * step) / 40,
          spin: spin + step * 0.04,
        });
      }
    }
    return {
      frames,
      hits,
      reason,
      completedPass,
      caught: r,
      start: [tx, target],
    };
  }
  function loose(): Shot {
    // Overlapping recovery zones on the full table belong to the closer rod.
    let j = -1;
    for (let r = 0; r < t.blue.length; r++) {
      if (canRecover(t.blue[r], x, y) && (j < 0 || Math.abs(y - t.blue[r][0]) < Math.abs(y - t.blue[j][0]))) j = r;
    }
    if (j >= 0) {
      const row = t.blue[j];
      const k = nearest(row, x);
      if (Math.abs(row[k] - x) <= contactRadius) return trap(j, k);
      return {
        frames,
        hits,
        reason: 'Still in reach.',
        caught: j,
        start: [x, row[0] - releaseOffset(t.formation)],
        rest: [x, y],
      };
    }
    return { frames, hits, reason: 'Out of reach.' };
  }
  // Only the incoming component normal to a bumper reflects. Resolve it in
  // the moving rod's reference frame, then transfer its velocity back.
  function collide(cx: number, cy: number, radius: number, velocity: number, kind: 'post' | 'block') {
    const dx = x - cx,
      dy = y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= radius * radius || !d2) return;
    const d = Math.sqrt(d2),
      nx = dx / d,
      ny = dy / d;
    const incoming = (vx - velocity) * nx + vy * ny;
    // A sliding defender can pinch the ball against the side wall. Project
    // it along the rail instead of pushing it through the wood.
    const projectedX = cx + nx * radius;
    x = clamp(projectedX, minX, maxX);
    y = cy + ny * radius;
    if (x !== projectedX) {
      y = cy + Math.sign(dy || -vy || 1) * Math.sqrt(radius * radius - (x - cx) ** 2);
    }
    if (incoming < 0) {
      vx -= 1.79 * incoming * nx;
      vy -= 1.79 * incoming * ny;
      impact(kind);
    }
  }
  // At full power the ball travels under 4 units per tick (radius 11).
  for (i = 1; i <= 5 / dt; i++) {
    const mag = Math.hypot(vx, vy);
    if (mag < 18) return loose();
    const friction = 1 - (252 * dt) / mag;
    vx *= friction;
    vy *= friction;
    x += vx * dt;
    y += vy * dt;
    spin += ((mag * dt) / R) * 0.65;
    if (x < minX || x > maxX) {
      x = 2 * (x < center ? minX : maxX) - x;
      vx *= -0.9;
      impact('rail');
    }
    for (let j = 0; j < t.rows.length; j++) {
      const row = t.rows[j];
      if (Math.abs(y - row[0]) >= touch) continue;
      const [shift, velocity] = motion(j, time + t.phase[j] + i * dt);
      const k = nearest(row, x - shift);
      collide(row[k] + shift, row[0], touch, velocity, 'block');
    }
    const line = y < center ? topLine : bottom;
    if (Math.abs(y - line) < R + postRadius) {
      collide(x < center ? center - mouth : center + mouth, line, R + postRadius, 0, 'post');
    }
    if (Math.abs(x - center) >= mouth) {
      if (y < topLine + R && vy < 0) {
        y = topLine + R;
        vy *= -0.78;
        impact('end');
      }
      if (y > bottom - R && vy > 0) {
        y = bottom - R;
        vy *= -0.78;
        impact('end');
      }
    }
    if (animate) frames.push({ x, y, spin });
    if (y <= topLine - R) return { frames, hits, reason: 'Goal!', goal: true };
    if (y >= bottom + R) return { frames, hits, reason: 'Own goal!', own: true };
    if (pass && pass.rod === t.active && !hits.length && (t.blue[pass.rod][pass.player] - x) * vx <= 0) {
      return trap(pass.rod, pass.player);
    }
    for (let j = 0; j < t.blue.length; j++) {
      const row = t.blue[j],
        dy = y - row[0];
      if (Math.abs(dy) >= touch) continue;
      const k = nearest(row, x),
        dx = x - row[k];
      // Lift only the releasing foot for a back pass. A deflection can still come back to it.
      if (pass && j === t.active && k === sender && !hits.length) continue;
      if (dx * dx + dy * dy < touch * touch) return trap(j, k);
    }
  }
  return loose();
}

export function play(run: Run, base: Table, move: readonly number[] | Move, animate = true): Shot {
  const rods = run.table.blue.length;
  if (
    run.done ||
    !Array.isArray(move) ||
    (move.length !== rods + 3 && move.length !== rods + 5 && !(rods === 2 && move.length === 4)) ||
    !move.every(Number.isFinite)
  ) {
    throw Error('Invalid play');
  }
  const [back, forward, power, at, ballX = run.table.start[0]] = move;
  if (power < 10 || power > 100 || at < 0 || at > cycle || ballX < minX || ballX > maxX)
    throw Error('Invalid kick');
  const t = structuredClone(run.table);
  setRod(t.blue[0], back);
  setRod(t.blue[1], forward);
  for (let r = 2; r < rods; r++) setRod(t.blue[r], move[r + 3]);
  t.start[0] = ballX;
  const pass = move.length === rods + 5 ? { rod: move[rods + 3], player: move[rods + 4] } : undefined;
  const shot = simulate(t, power, at, animate, pass);
  run.kicks++;
  if (shot.caught !== undefined) {
    if (shot.completedPass) run.passes++;
    t.active = shot.caught;
    t.start = shot.start;
    t.rest = shot.rest;
    run.table = t;
  } else {
    if (!shot.goal) run.passes = 0;
    run.used = Math.min(possessionLimit, run.used + (shot.own ? 2 : 1));
    if (shot.own) run.own++;
    run.goal = !!shot.goal;
    run.done = run.goal || run.used === possessionLimit;
    run.table = run.done ? t : structuredClone(base);
  }
  return shot;
}
