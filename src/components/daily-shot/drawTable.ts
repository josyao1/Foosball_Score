import {
  R,
  contact,
  motion,
  passDestination,
  playerRadius,
  type Frame,
  type PassTarget,
  type Table,
  type Shot,
} from '../../lib/dailyShotPhysics';

export const W = 526,
  H = 400;
const T = Math.PI * 2;
type Row = [number, boolean, number[]];

// Keep the wood, felt, pitch markings and goal nets off the animation path.
export function createRenderer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const c: CanvasRenderingContext2D = ctx;
  const scale = Math.min(2.5, Math.max(1.5, (canvas.clientWidth / W) * window.devicePixelRatio));
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  c.scale(canvas.width / W, canvas.height / H);
  function rect(x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function circle(x: number, y: number, r: number, fill: string | CanvasGradient) {
    c.fillStyle = fill;
    c.beginPath();
    c.arc(x, y, r, 0, T);
    c.fill();
  }
  function line(x: number, y: number, u: number, v: number, color: string, width = 1) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  }
  function grad(x: number, y: number, u: number, v: number, colors: string[]) {
    const g = c.createLinearGradient(x, y, u, v);
    colors.forEach((f, i) => g.addColorStop(i / (colors.length - 1), f));
    return g;
  }
  function rim(x: number, y: number, w: number, h: number, r: number, color: string, width = 1) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function ring(x: number, y: number, r: number, color: string, width = 1) {
    c.beginPath();
    c.arc(x, y, r, 0, T);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  const timber = grad(0, 0, 0, H, ['#ffdd9e', '#dca360', '#c38347', '#e6aa68', '#b57238']);
  let seed = 7;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function pitch() {
    seed = 7;
    rect(1, 1, 524, 398, 21, '#814120');
    rect(2, 2, 522, 395, 20, timber);
    c.save();
    c.clip();
    for (let i = 0; i < 1100; i++) {
      let x = random() * 540 - 140,
        y = random() * 400;
      line(
        x,
        y,
        x + random() * 220,
        y + random() * 1.6,
        random() < 0.45 ? '#fff1cd42' : '#90532332',
        random() * 0.9,
      );
    }
    c.restore();
    rim(6, 6, 514, 387, 16, '#80502294');
    rim(7, 7, 512, 385, 15, '#fff2c074');
    rect(19, 19, 465, 362, 11, '#87512a');
    rect(22, 22, 459, 356, 9, '#422716');
    rect(25, 26, 453, 348, 7, grad(0, 26, 0, 374, ['#166352', '#27836a', '#1a725e']));
    for (let i = 0; i < 10; i += 2) rect(26 + i * 45.2, 26, 45.2, 348, 0, '#032e2118');
    for (let i = 0; i < 14200; i++)
      circle(26 + random() * 451, 27 + random() * 346, random() * 0.7, random() < 0.5 ? '#fffad720' : '#04221925');
    const chalk = '#fdf7ce87';
    rim(40, 42, 422, 316, 4, chalk, 1.5);
    line(251, 42, 251, 358, chalk, 1.5);
    ring(251, 200, 53, chalk, 1.5);
    circle(251, 200, 3, chalk);
    for (let side = 0; side < 2; side++) {
      c.save();
      if (side) {
        c.translate(502, 0);
        c.scale(-1, 1);
      }
      rim(40, 96, 82, 208, 2, chalk, 1.5);
      rim(40, 134, 35, 132, 1, chalk, 1.5);
      c.beginPath();
      c.arc(97, 200, 45, -0.96, 0.96);
      c.stroke();
      circle(97, 200, 3, chalk);
      c.restore();
    }
    for (let i = 1; i < 11; i++) rim(25 + i / 2, 26 + i / 2, 453 - i, 348 - i, 6, '#04171212');
    rect(3, 137, 23, 126, 5, '#13283d');
    rect(6, 142, 19, 116, 3, '#20334a');
    for (let i = 0; i < 5; i++) line(7 + i * 4, 142, 7 + i * 4, 258, '#ffe4ce66', 0.85);
    for (let i = 0; i < 20; i++) line(6, 143 + i * 6, 25, 143 + i * 6, '#ffe4ce66', 0.85);
    line(25, 145, 25, 255, '#91b6e1', 2.5);
    for (const y of [142, 258]) circle(25, y, 4.5, '#91b6e1');
    rect(469, 136, 47, 129, 6, '#372418');
    rect(473, 141, 39, 118, 3, '#18362c');
    for (let i = 0; i < 8; i++) line(474 + i * 5, 142, 474 + i * 5, 258, '#fff7db66', 0.85);
    for (let i = 0; i < 20; i++) line(473, 143 + i * 6, 512, 143 + i * 6, '#fff7db66', 0.85);
    rect(462, 146, 16, 108, 1, '#205e4e');
    line(478, 147, 478, 253, '#fbe299', 2);
    for (const y of [185, 200, 215]) {
      line(488, y - 5, 495, y, '#fbe299', 2);
      line(488, y + 5, 495, y, '#fbe299', 2);
    }
    for (const y of [142, 258]) {
      rect(472, y - 4, 43, 8, 4, '#e1ae42');
      circle(478, y, 4.5, '#fff4c1');
    }
    for (let x of [14, 512])
      for (let y of [14, 386]) {
        circle(x, y, 5, '#744929');
        circle(x, y - 0.6, 3.8, '#efcc87');
        line(x - 2.2, y - 2.2, x + 2.2, y + 2.2, '#734728', 1.5);
      }
    for (let y of [31, 369]) {
      for (let x of [160, 205, 251, 296, 341]) circle(x, y, 1.8, '#ffe9aa98');
    }
  }
  const blue = ['#092e58', '#174a88', '#327cc1', '#112e5d'],
    red = ['#722018', '#b23525', '#e85b3d', '#842217'];
  function player(x: number, y: number, ours: boolean, kick = 0) {
    const [dark, base, light, end] = ours ? blue : red;
    c.save();
    c.translate(x, y);
    if (!ours) c.scale(-1, 1);
    rect(-13, ours ? -11 : -19, 32, 34, 9, '#04211c52');
    rect(4, -10, 13 + kick, 20, 4, dark);
    rect(9, -9, 8 + kick, 18, 3, grad(9, 0, 18 + kick, 0, [light, base, dark]));
    rect(15 + kick, -9, 3, 18, 1, '#202327');
    rect(-10, -17, 18, 34, 5, dark);
    rect(-9, -16, 16, 32, 4, grad(-9, 0, 8, 0, [base, light, base, end]));
    for (let i of [-12, 10]) rect(-9, i, 16, 2.3, 1, '#fff0c9');
    rect(-13, -10, 21, 20, 6, grad(-12, 0, 5, 0, [end, base, light]));
    circle(-3, 1, 10, '#431d1755');
    circle(-4, 0, 9.6, '#f7e6bd');
    circle(-5, 0, 8.4, grad(-10, -7, -1, 8, ['#524134', '#271d19', '#181716']));
    circle(-8, -3.4, 2.3, '#ffebc943');
    c.restore();
  }
  function axle(x: number, ours: boolean) {
    rect(x - 3, 29, 9, 346, 4, '#06181459');
    rect(x - 4, 19, 8, 362, 2, grad(x - 4, 0, x + 4, 0, ['#475053', '#dce4dd', '#fffceb', '#89948f', '#45484a']));
    for (let y of [17, 366]) {
      rect(x - 10, y, 20, 17, 3, '#242223');
      rect(x - 7, y + 1, 14, 15, 2, grad(x - 7, 0, x + 7, 0, ['#383635', '#625953', '#2c2925']));
    }
    if (ours) {
      rect(x - 8, 2, 16, 19, 3, '#123354');
      for (let i = 4; i < 20; i += 4) rect(x - 7, i, 14, 2, 1, '#3172a5');
    }
  }
  function ball(x: number, y: number, spin: number) {
    c.save();
    c.translate(x, y);
    circle(2, 4, 11.5, '#08221b75');
    circle(0, 0, R, '#fff5da');
    c.save();
    c.clip();
    c.rotate(spin);
    for (let i = 0; i < 6; i++) {
      c.save();
      if (i) {
        c.rotate((i * T) / 5);
        c.translate(0, -10.8);
        c.rotate(Math.PI);
      }
      c.beginPath();
      for (let j = 0; j < 5; j++) c.lineTo(Math.sin((j * T) / 5) * 4.5, -Math.cos((j * T) / 5) * 4.5);
      c.closePath();
      c.fillStyle = '#262522';
      c.fill();
      if (!i)
        for (let j = 0; j < 5; j++) {
          c.rotate(T / 5);
          line(0, -3, 0, -9, '#48393266', 0.8);
        }
      c.restore();
    }
    c.restore();
    const g = c.createRadialGradient(-4, -5, 0, 0, 0, R);
    g.addColorStop(0, '#ffffff7a');
    g.addColorStop(0.66, '#ffffff00');
    g.addColorStop(1, '#210d034d');
    circle(0, 0, R, g);
    ring(0, 0, R, '#36291a', 0.6);
    c.restore();
  }
  function path(points: Pick<Frame, 'x' | 'y'>[], style: string, width: number, dash: number[]) {
    c.save();
    c.setLineDash(dash);
    c.strokeStyle = style;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.beginPath();
    for (let p of points) c.lineTo(W - p.y, p.x);
    c.stroke();
    c.restore();
  }
  const surface = document.createElement('canvas');
  surface.width = canvas.width;
  surface.height = canvas.height;
  pitch();
  surface.getContext('2d')!.drawImage(canvas, 0, 0);

  // Limit the guide to the initial angle. A player must still time the shot and read ricochets.
  function guide(rows: Row[], x: number, y: number, degrees: number, power: number) {
    const a = (degrees * Math.PI) / 180;
    const dx = Math.cos(a),
      dy = Math.sin(a);
    const radius = R + playerRadius;
    let reach = Math.min(42 + power * 0.84, (y - 38) / Math.max(0.01, -dy), (362 - y) / Math.max(0.01, dy));
    for (const [bx, , ys] of rows)
      for (const by of ys) {
        const along = (bx - x) * dx + (by - y) * dy,
          across = (by - y) * dx - (bx - x) * dy;
        if (along > 0 && Math.abs(across) < radius)
          reach = Math.min(reach, along - Math.sqrt(radius * radius - across * across));
      }
    // On a close-range shot the nearest blocker may be right at the ball.
    // Leave the aiming arrow visible even if there is no room for a dotted line.
    reach = Math.max(17, reach);
    const u = x + reach * dx,
      v = y + reach * dy;
    path(
      [
        { x: y, y: W - x },
        { x: v, y: W - u },
      ],
      '#fff7c8',
      3,
      [0.1, 9],
    );
    c.save();
    c.translate(u, v);
    c.rotate(a);
    c.beginPath();
    c.moveTo(6, 0);
    c.lineTo(-6, -6);
    c.lineTo(-4, 0);
    c.lineTo(-6, 6);
    c.closePath();
    c.fillStyle = '#ffdc74';
    c.fill();
    c.restore();
  }
  return function draw(
    table: Table,
    time: number,
    power: number,
    history: Frame[],
    ready: boolean,
    shot?: Shot,
    i = 0,
    wind = 0,
    settling = 1,
    pass?: PassTarget,
  ) {
    c.clearRect(0, 0, W, H);
    c.drawImage(surface, 0, 0, W, H);
    if (history.length) path(history, '#fff8ce82', 2, [5, 6]);
    const rows: Row[] = table.rows.map(([y, ...xs], j) => {
      const shift = motion(j, time + table.phase[j])[0];
      return [W - y, false, xs.map((x) => x + shift)];
    });
    for (const [depth, ...players] of table.blue) rows.push([W - depth, true, players]);
    const [sy, depth] = table.start,
      sx = W - depth;
    const { i: foot, angle } = contact(table);
    const active = table.blue[table.active],
      ax = W - active[0],
      ay = active[foot];
    for (const [x, ours] of rows) axle(x, ours);
    if (ready) {
      const target = angle === null ? sy : ay;
      ring(ax, target, angle === null ? 17 : 23, '#ffdc74', 1.7);
      for (const sign of [-1, 1]) {
        const y = target + sign * 31;
        if (y < 33 || y > 367) continue;
        line(ax - 5, y, ax, y + sign * 5, '#ffdc74', 2.6);
        line(ax, y + sign * 5, ax + 5, y, '#ffdc74', 2.6);
      }
    }
    for (const [x, ours, ys] of rows)
      for (const y of ys) {
        const kick =
          shot && x === ax && y === ay
            ? Math.max(
                0,
                (sx - ax - 19 - 11 * Math.cos(((angle ?? 0) * Math.PI) / 180)) * (1 - wind / 0.1) - i * 0.55,
              )
            : 0;
        player(x, y, ours, kick);
      }
    if (shot) {
      const p = shot.frames[i];
      path(shot.frames.slice(Math.max(i - 26, 0), i + 1), '#ffe39a9a', 4, []);
      for (const hit of shot.hits) {
        const age = i - hit.i;
        if (age >= 0 && age < 50)
          ring(W - hit.y, hit.x, 10 + age * 0.45, 'rgba(255,232,138,' + (0.9 - age * 0.018) + ')', 2);
      }
      ball(W - p.y, p.x, p.spin);
    } else if (ready) {
      const x = table.rest ? W - table.rest[1] + (table.rest[1] - depth) * settling : sx;
      if (angle !== null && settling === 1) {
        if (pass) {
          const [tx, ty] = passDestination(table, pass);
          path(
            [
              { x: sy, y: depth },
              { x: tx, y: ty },
            ],
            '#ffdc74',
            2.5,
            [5, 5],
          );
          ring(W - table.blue[pass.rod][0], tx, 23, '#ffdc74', 2);
          ring(W - ty, tx, 5, '#ffdc74', 2);
        } else guide(rows, sx, sy, angle, power);
      }
      ring(x, sy, 15.5, '#ffdc74', 1.5);
      ball(x, sy, sy / 16);
    }
  };
}
