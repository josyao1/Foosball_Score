// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import DailyShot from './DailyShot';
import { selectProfile, OPEN_PROFILE_EVENT } from '../lib/profile';
import { daily } from '../lib/dailyShotTables';
import { align, cycle, newRun, play, simulate } from '../lib/dailyShotPhysics';
import { dailyShotBoardKey, loadDailyShotBoard } from '../lib/dailyShotResults';
import { storeRound } from '../components/daily-shot/session';

const day = '2026-12-17';
const fixture = vi.hoisted(() => ({
  cloud: true,
  players: [
    { id: 'p1', name: 'Ada' },
    { id: 'p2', name: 'Bea' },
  ],
  rivalries: [],
}));
vi.mock('../lib/store', () => ({ useStore: () => fixture }));
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const open = (date = day) =>
  act(async () => {
    vi.setSystemTime(new Date(date + 'T18:00:00Z'));
    render(<DailyShot />);
  });
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(day + 'T18:00:00Z'));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  localStorage.clear();
  selectProfile('Ada');
});
afterEach(() => {
  cleanup();
  selectProfile(null);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('requires a player and offers only the daily challenge', async () => {
  selectProfile(null);
  const choose = vi.fn();
  window.addEventListener(OPEN_PROFILE_EVENT, choose, { once: true });
  await open();
  expect(screen.queryByRole('button', { name: 'Kick' })).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
  click('Choose player');
  expect(choose).toHaveBeenCalledOnce();
  expect(screen.queryByText(/practice/i)).toBeNull();
  expect(screen.getByRole('button', { name: 'How to play' })).toBeTruthy();
  expect(localStorage.length).toBe(0);
});

it('restores the right player mid-kick without transferring progress or double counting', async () => {
  await open();
  click('Kick');
  expect((screen.getByRole('button', { name: 'Kick' }) as HTMLButtonElement).disabled).toBe(true);
  act(() => selectProfile('Bea'));
  expect(screen.getByText('0 kicks')).toBeTruthy();
  act(() => selectProfile('Ada'));
  expect(screen.getByText('1 kick')).toBeTruthy();
  expect(screen.getByText('Defender rung')).toBeTruthy();
  expect((await loadDailyShotBoard(day, true)).rows).toEqual([]);
});

it('records a real completed kick log once under its selected player and resets the next day', async () => {
  const base = daily(day);
  const run = newRun(base);
  const move = (at: number) => [run.table.blue[0][1], run.table.blue[1][1], 70, at];
  const moves = [move(0.5)];
  play(run, base, moves[0], false);
  // Find a real finish for this table without mocking the result or renderer clock.
  search: for (let t = 0; t < cycle; t += 0.5) {
    for (let a = -45; a <= 45; a += 1) {
      align(run.table, a);
      if (simulate(run.table, 70, t, false).goal) {
        moves.push(move(t));
        break search;
      }
    }
  }
  expect(moves).toHaveLength(2);
  storeRound(dailyShotBoardKey('round', true) + '.p1', day, moves);
  await open();
  expect(screen.getByText('Goal!')).toBeTruthy();
  expect(screen.getByText('#1')).toBeTruthy();
  expect(screen.getByText('1 pass')).toBeTruthy();
  expect(screen.queryByText(/practice/i)).toBeNull();
  act(() => selectProfile('Bea'));
  expect(screen.getByText('0 kicks')).toBeTruthy();
  act(() => selectProfile('Ada'));
  expect(screen.queryByRole('button', { name: 'Kick' })).toBeNull();
  expect((await loadDailyShotBoard(day, true)).rows).toEqual([
    { playerId: 'p1', goal: true, used: 1, kicks: 2, own: 0, passes: 1, rank: 1 },
  ]);
  await act(async () => {
    vi.setSystemTime(new Date('2026-12-18T18:00:00Z'));
    window.dispatchEvent(new Event('focus'));
  });
  expect(screen.getByText('0 kicks')).toBeTruthy();
  expect(screen.getByText('No finishes yet today.')).toBeTruthy();
});

it('starts the replacement with five possessions and resumes only its own kicks', async () => {
  const today = '2026-12-18';
  const oldKey = dailyShotBoardKey('round', true) + '.p1';
  storeRound(oldKey, today, [[152, 154, 70, 1, 154]]);
  localStorage.setItem('tabletalk.daily-shot.v2.preview.' + today, JSON.stringify([
    { playerId: 'p1', goal: true, used: 1, kicks: 1, passes: 0, own: 0 },
  ]));
  await open(today);
  expect(screen.getByText('5 possessions left')).toBeTruthy();
  expect(screen.getByText('0 kicks')).toBeTruthy();
  expect(screen.getByText('No finishes yet today.')).toBeTruthy();
  click('Kick');
  act(() => selectProfile('Bea'));
  act(() => selectProfile('Ada'));
  expect(screen.getByText('1 kick')).toBeTruthy();
  expect(JSON.parse(localStorage.getItem(oldKey)!).moves[0][0]).toBe(152);
});

it('taps teammates to pass but keeps drags and cancelled gestures free', async () => {
  await open('2026-12-18');
  const table = daily('2026-12-18');
  const canvas = document.querySelector('canvas')!;
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 526, 400);
  canvas.setPointerCapture = vi.fn();
  const point = (rod: number) => ({
    button: 0,
    pointerId: 1,
    clientX: 526 - table.blue[rod][0],
    clientY: table.blue[rod][2],
  });
  fireEvent.pointerDown(canvas, point(0));
  fireEvent.pointerMove(canvas, { ...point(0), clientY: point(0).clientY + 10 });
  fireEvent.pointerUp(canvas, point(0));
  fireEvent.pointerDown(canvas, point(1));
  fireEvent.lostPointerCapture(canvas, point(1));
  fireEvent.pointerUp(canvas, point(1));
  expect(screen.getByText('0 kicks')).toBeTruthy();
  for (const [rod, message] of [
    [1, 'Attacker · Side pass'],
    [0, 'Middle · Back pass'],
  ] as const) {
    fireEvent.pointerDown(canvas, point(rod));
    fireEvent.pointerUp(canvas, point(rod));
    act(() => vi.advanceTimersByTime(6500));
    expect(screen.getByText(message)).toBeTruthy();
  }
  expect(screen.getByText('2 kicks')).toBeTruthy();
  click('Replay');
  act(() => vi.advanceTimersByTime(6500));
  expect(screen.getByText('2 kicks')).toBeTruthy();
  fireEvent.keyDown(canvas, { key: 'p' });
  fireEvent.keyDown(canvas, { key: ' ' });
  act(() => vi.advanceTimersByTime(6500));
  expect(screen.getByText('Middle · Side pass')).toBeTruthy();
  expect(screen.getByText('5 possessions left')).toBeTruthy();
});

it('keeps instructions behind the pill and restores the same daily attempt after closing', async () => {
  const proto = HTMLDialogElement.prototype;
  const original = Object.getOwnPropertyDescriptors(proto);
  const show = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  Object.defineProperty(proto, 'showModal', { configurable: true, value: show });
  Object.defineProperty(proto, 'close', {
    configurable: true,
    value() {
      this.open = false;
    },
  });
  try {
    await open();
    expect(show).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Playing as/ })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Game mode' })).toBeNull();
    click('How to play');
    expect(show).toHaveBeenCalledOnce();
    const dialog = screen.getByRole('dialog') as HTMLDialogElement;
    expect(dialog.querySelectorAll('figure')).toHaveLength(4);
    expect(dialog.textContent).toContain('5 possessions');
    dialog.open = false;
    fireEvent(dialog, new Event('close'));
    expect(screen.getByText('5 possessions left')).toBeTruthy();
    expect(screen.getByText('0 kicks')).toBeTruthy();
  } finally {
    for (const name of ['showModal', 'close'] as const) {
      if (original[name]) Object.defineProperty(proto, name, original[name]);
      else Reflect.deleteProperty(proto, name);
    }
  }
});

it('replaces an in-progress table when a skip is detected on refresh', async () => {
  await open();
  click('Kick');
  localStorage.setItem(dailyShotBoardKey('rotation', true), '1');
  await act(async () => { window.dispatchEvent(new Event('focus')); });
  expect(screen.getByText('0 kicks')).toBeTruthy();
  expect(screen.getByText('5 possessions left')).toBeTruthy();
  expect(screen.getByText('Attacker rung')).toBeTruthy();
  expect(screen.getByText(/table changed/i)).toBeTruthy();
});
