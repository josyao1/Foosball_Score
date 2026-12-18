import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import {
  contact,
  cycle,
  dt,
  motion,
  nearest,
  setRod,
  slideBall,
  type Frame,
  type PassTarget,
  type Shot,
  type Table,
} from '../../lib/dailyShotPhysics';
import { createRenderer, H, W } from './drawTable';

export type Flight = { before: number; from: Table; shot: Shot; launch: number; at: number };
export type Scene = {
  table: Table;
  flight?: Flight;
  power: number;
  trail: Frame[];
  finished: boolean;
  paused: boolean;
};
type Props = Scene & {
  onMove: (next: Table) => void;
  onAim: (delta: number) => void;
  onKick: (pass?: PassTarget) => void;
};
const point = (event: PointerEvent<HTMLCanvasElement>) => {
  const box = event.currentTarget.getBoundingClientRect();
  return { x: ((event.clientX - box.left) * W) / box.width, y: ((event.clientY - box.top) * H) / box.height };
};
type Drag = ReturnType<typeof point> & {
  rod: number;
  carry: boolean;
  tap: boolean;
  pass?: PassTarget;
  moved: boolean;
  id: number;
  start: Table;
  recovered?: boolean;
  threshold: number;
};
export const clock = () => (performance.now() / 1000) % cycle;

// Motion is local to the canvas. React only handles input and kick outcomes.
export function ShotTable(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag | null>(null);
  const scene = useRef<Scene & { target?: PassTarget }>(props);
  const wake = useRef<() => void>(undefined);
  const { table, flight, paused, finished, onMove, onAim, onKick } = props;
  const locked = !!flight || paused || finished;
  function preview(target?: PassTarget) {
    scene.current = { ...scene.current, target };
    wake.current?.();
  }
  useLayoutEffect(() => {
    const target = !locked && scene.current.table === table ? scene.current.target : undefined;
    scene.current = { ...props, target };
    wake.current?.();
    if (locked) drag.current = null;
  });

  useEffect(() => {
    const element = canvas.current!;
    const draw = createRenderer(element);
    if (!draw) return;
    let frame = 0,
      visible = true,
      last = 0;
    let previous: Scene | undefined,
      shifts: number[] = [];
    // Suspend the loop entirely until a new scene or a visibility change.
    function schedule() {
      if (!frame && visible && !document.hidden && !scene.current.paused) frame = requestAnimationFrame(tick);
    }
    const tick = (now: number) => {
      frame = 0;
      const state = scene.current;
      if (!visible || document.hidden || state.paused) return;
      const { flight, table, trail, power, finished } = state;
      if (flight || !finished) schedule();
      if (flight) {
        const elapsed = (now - flight.launch) / 1000;
        const i = Math.min(flight.shot.frames.length - 1, Math.max(0, Math.floor(elapsed / dt)));
        draw(flight.from, flight.at + i * dt, power, [], false, flight.shot, i, Math.max(0, -elapsed));
      } else {
        if (state === previous && (finished || now - last < 1000 / 40)) return;
        last = now;
        const time = (now / 1000) % cycle;
        const next = table.phase.map((phase, i) => motion(i, time + phase)[0]);
        if (state === previous && next.every((v, i) => v === shifts[i])) return;
        shifts = next;
        draw(table, time, power, trail, !finished, undefined, 0, 0, table.rest ? 0 : 1, state.target);
      }
      previous = state;
    };
    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver((entries) => {
            visible = entries[0].isIntersecting;
            schedule();
          })
        : null;
    observer?.observe(element);
    document.addEventListener('visibilitychange', schedule);
    wake.current = schedule;
    schedule();
    return () => {
      wake.current = undefined;
      document.removeEventListener('visibilitychange', schedule);
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, []);

  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (locked || drag.current || event.button !== 0) return;
    const { x, y } = point(event);
    const { angle, i } = contact(table);
    const [ballY, depth] = table.start;
    const row = table.blue[table.active];
    const units = W / event.currentTarget.getBoundingClientRect().width;
    const rod = table.blue.reduce(
      (closest, candidate, r) =>
        Math.abs(x - (W - candidate[0])) < Math.abs(x - (W - table.blue[closest][0])) ? r : closest,
      0,
    );
    const ballDistance = Math.hypot(x - (W - depth), y - ballY);
    const footDistance = Math.hypot(x - (W - row[0]), y - row[i]);
    const carry =
      angle !== null &&
      !table.rest &&
      ballDistance < footDistance &&
      ballDistance < Math.min(24, Math.max(18, 16 * units));
    const selected = table.blue[rod];
    const player = nearest(selected, y);
    const tap =
      !carry && angle !== null && Math.abs(x - (W - selected[0])) < 29 && Math.abs(y - selected[player]) < 29;
    const pass = tap && (rod !== table.active || player !== i) ? { rod, player } : undefined;
    preview(pass);
    drag.current = {
      x,
      y,
      rod,
      carry,
      tap,
      pass,
      threshold: tap ? 5 * units : 1,
      moved: false,
      id: event.pointerId,
      start: table,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLCanvasElement>) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId || locked) return;
    const { x, y } = point(event);
    if (!d.moved && Math.hypot(x - d.x, y - d.y) < d.threshold) return;
    if (!d.moved) preview();
    d.moved = true;
    const next = structuredClone(d.start);
    if (d.carry) slideBall(next, y - d.y);
    else setRod(next.blue[d.rod], next.blue[d.rod][1] + y - d.y);
    if (next.rest && contact(next).angle !== null) d.recovered = true;
    if (d.recovered) next.rest = undefined;
    onMove(next);
  }
  function release(event: PointerEvent<HTMLCanvasElement>) {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    drag.current = null;
    const { x, y } = point(event);
    preview();
    if (!locked && d.tap && !d.moved && Math.hypot(x - d.x, y - d.y) < d.threshold) onKick(d.pass);
  }
  function keys(event: KeyboardEvent<HTMLCanvasElement>) {
    if (locked || drag.current || event.altKey || event.metaKey || event.ctrlKey) return;
    const target = scene.current.target;
    if (event.key === 'Escape') return preview();
    if (event.key.toLowerCase() === 'p') {
      event.preventDefault();
      const { angle, i } = contact(table);
      if (angle === null) return;
      const options = table.blue
        .flatMap((row, rod) => row.slice(1).map((_, j) => ({ rod, player: j + 1 })))
        .filter(({ rod, player }) => rod !== table.active || player !== i);
      if (event.shiftKey) options.reverse();
      const index = options.findIndex(({ rod, player }) => target?.rod === rod && target.player === player);
      preview(options[(index + 1) % options.length]);
      return;
    }
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) {
        preview();
        onKick(target);
      }
      return;
    }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const delta = event.key === 'ArrowDown' ? 1 : -1;
    if (!event.shiftKey) return onAim(delta);
    const next = structuredClone(table);
    slideBall(next, delta * 5);
    onMove(next);
  }
  return (
    <canvas
      ref={canvas}
      className="shot-pitch"
      tabIndex={0}
      width={W}
      height={H}
      aria-label="Foosball table. Aim for the gold net on the right. Tap another blue player to pass, or press P to select one and Space to pass."
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={release}
      onLostPointerCapture={(event) => {
        if (drag.current?.id === event.pointerId) {
          drag.current = null;
          preview();
        }
      }}
      onBlur={() => preview()}
      onKeyDown={keys}
    />
  );
}
