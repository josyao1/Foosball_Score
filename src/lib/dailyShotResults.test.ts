// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { dailyShotBoardKey, loadDailyShotBoard, saveDailyShotResult, skipDailyShot } from './dailyShotResults';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('./supabase', () => ({ leagueClient: () => ({ rpc }) }));

const player = { id: 'a', name: 'Frank' };
const day = '2026-12-17';
const win = { goal: true, used: 1, kicks: 3, own: 0, passes: 1 };
const out = { goal: false, used: 5, kicks: 3, own: 3, passes: 0 };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-18T07:59:59Z'));
  localStorage.clear();
  rpc.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it('keeps real-roster development previews separate from local players and league submissions', async () => {
  const board = await saveDailyShotResult(day, true, player, win);
  expect(board.local).toBe(true);
  expect((await loadDailyShotBoard(day, true)).rows).toHaveLength(1);
  expect(await loadDailyShotBoard(day, false)).toEqual({ local: true, skips: 0, rows: [] });
  expect(rpc).not.toHaveBeenCalled();
  expect(dailyShotBoardKey(day, true)).toContain('preview');
  vi.stubEnv('DEV', false);
  expect(localStorage.getItem(dailyShotBoardKey(day, true))).toBeNull();
});

it('ranks ties together, lists misses below wins and preserves the first posted score', async () => {
  const finish = (id: string, result: typeof win) => saveDailyShotResult(day, false, { id, name: id }, result);
  await finish('a', out);
  await finish('b', { ...win, used: 2, kicks: 2, passes: 0 });
  await finish('c', { ...win, kicks: 5 });
  await finish('e', win);
  await finish('d', win);
  await finish('f', { ...win, kicks: 6, passes: 0 });
  const { rows } = await finish('a', win);
  expect(rows.map((row) => [row.playerId, row.rank])).toEqual([
    ['f', 1],
    ['d', 2],
    ['e', 2],
    ['c', 4],
    ['b', 5],
    ['a', null],
  ]);
  expect(rows.at(-1)).toMatchObject(out);
});

it('rolls over at Pacific midnight, rejects unfinished games and excludes the reserved player', async () => {
  await expect(saveDailyShotResult(day, false, { ...player, name: ' Emos ' }, win)).rejects.toThrow('Choose');
  for (const result of [
    { ...win, kicks: 0 },
    { ...win, own: 1 },
    { ...out, used: 3 },
    { ...win, passes: 3 },
    { ...win, passes: -1 },
    { ...out, passes: 1 },
  ]) {
    await expect(saveDailyShotResult(day, false, player, result)).rejects.toThrow('Finish');
  }
  await saveDailyShotResult(day, false, player, win);
  vi.advanceTimersByTime(1000);
  expect((await loadDailyShotBoard('2026-12-18', false)).rows).toEqual([]);
  await expect(saveDailyShotResult(day, false, player, win)).rejects.toThrow('new Daily Shot');
});

it('posts summary fields only, returns the first shared result without storing the shared board', async () => {
  vi.stubEnv('DEV', false);
  const shared = { playerId: player.id, ...out };
  rpc.mockResolvedValue({ data: { skips: 0, rows: [shared] }, error: null });
  const attempt = { ...win, moves: [[0, 1, 2, 3]], playerId: 'b' };
  const board = await saveDailyShotResult(day, true, player, attempt);
  expect(board).toEqual({ local: false, skips: 0, rows: [{ ...shared, rank: null }] });
  expect(rpc).toHaveBeenCalledExactlyOnceWith('foos_daily_shot_current', {
    p_day: day,
    p_expected: 0,
    p_player: player.id,
    p_goal: true,
    p_used: 1,
    p_kicks: 3,
    p_own: 0,
    p_passes: 1,
  });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw Error('quota');
  });
  expect(await loadDailyShotBoard(day, true)).toEqual(board);
  expect(rpc).toHaveBeenLastCalledWith('foos_daily_shot_current', { p_day: day });
});

it('advances once per confirmation and excludes finishes from superseded tables', async () => {
  const old = await saveDailyShotResult(day, true, player, win);
  expect(old.rows).toHaveLength(1);
  const fresh = await skipDailyShot(day, true, 0);
  expect(fresh).toEqual({ local: true, skips: 1, rows: [] });
  expect(await skipDailyShot(day, true, 0)).toEqual(fresh);
  expect(await saveDailyShotResult(day, true, player, win, 0)).toEqual(fresh);
  const saved = await saveDailyShotResult(day, true, player, out, 1);
  expect(saved.rows[0]).toMatchObject(out);
  expect(await skipDailyShot(day, true, 1)).toEqual({ local: true, skips: 2, rows: [] });
  expect(JSON.parse(localStorage.getItem(dailyShotBoardKey(day, true))!)[0]).toMatchObject(win);
  vi.advanceTimersByTime(1000);
  await expect(skipDailyShot(day, true, 2)).rejects.toThrow('day changed');
  expect((await loadDailyShotBoard('2026-12-18', true)).skips).toBe(2);
  expect(rpc).not.toHaveBeenCalled();
});

it('uses the same Pacific date for a shared skip and subsequent finish', async () => {
  vi.stubEnv('DEV', false);
  rpc.mockResolvedValue({ data: { skips: 2, rows: [] }, error: null });
  const fresh = await skipDailyShot(day, true, 1);
  await saveDailyShotResult(day, true, player, win, fresh.skips);
  expect(rpc.mock.calls.map(([, args]) => args)).toEqual([
    { p_day: day, p_expected: 1, p_skip: true },
    expect.objectContaining({ p_day: day, p_expected: 2, p_player: player.id }),
  ]);
});

it('does not mark a rejected shared result as a local finish', async () => {
  vi.stubEnv('DEV', false);
  rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' } });
  await expect(saveDailyShotResult(day, true, player, win)).rejects.toThrow();
});
