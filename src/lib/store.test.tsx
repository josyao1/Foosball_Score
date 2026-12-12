// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { StoreProvider, useStore } from './store';
import type { Data, Game } from './types';

const repository = vi.hoisted(() => ({ load: vi.fn(), saveGame: vi.fn(), saveTournamentGame: vi.fn(), createRivalry: vi.fn(), discardGame: vi.fn(), deleteGame: vi.fn(), deleteRivalry: vi.fn() }));
vi.mock('./supabase', () => ({ cloudConfigured: true, createCloudRepository: () => repository }));
const empty: Data = { rivalries: [], games: [] };
const game: Game = { id: 'game', rivalry_id: 'r', started_at: '2026-01-01T00:00:00Z', ended_at: null, revision: 1, goals: [] };
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; }
const wrapper = ({ children }: { children: ReactNode }) => <StoreProvider>{children}</StoreProvider>;
beforeEach(() => { vi.resetAllMocks(); repository.load.mockResolvedValue(empty); });
afterEach(cleanup);

it('coalesces focus events while the initial request is still in flight', async () => {
  const first = deferred<Data>();repository.load.mockReturnValueOnce(first.promise);
  const {result}=renderHook(useStore,{wrapper});
  await act(async()=>{window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('focus'));});
  expect(repository.load).toHaveBeenCalledTimes(1);
  expect(result.current.loading).toBe(true);
  await act(async()=>first.resolve({rivalries:[],games:[game]}));
  expect(result.current.loading).toBe(false);expect(result.current.games).toEqual([game]);
});

it('does not replace a saved game with an older in-flight refresh', async () => {
  const { result } = renderHook(useStore, { wrapper });
  await act(async () => {});
  const oldRead = deferred<Data>();
  repository.load.mockReturnValueOnce(oldRead.promise);
  let refresh!: Promise<void>;
  act(() => { refresh = result.current.refresh(); });
  repository.saveGame.mockResolvedValue(game);
  await act(async () => { await result.current.saveGame({ ...game, revision: 0 }); });
  await act(async () => { oldRead.resolve(empty); await refresh; });
  expect(result.current.games).toEqual([game]);
});

it('reloads committed state after a lost save response and preserves the error for review', async () => {
  const { result } = renderHook(useStore, { wrapper });
  await act(async () => {});
  repository.saveGame.mockRejectedValue(new Error('Connection interrupted'));
  repository.load.mockResolvedValue({ rivalries: [], games: [game] });
  await act(async () => { await expect(result.current.saveGame({ ...game, revision: 0 })).rejects.toThrow('Connection interrupted'); });
  expect(result.current.games).toEqual([game]);
  expect(result.current.error).toBe('Connection interrupted');
  expect(result.current.busy).toBe(false);
});

it('retains the last known state when both a write and its recovery read fail', async () => {
  repository.load.mockResolvedValueOnce({ rivalries: [], games: [game] });
  const { result } = renderHook(useStore, { wrapper });
  await act(async () => {});
  repository.saveGame.mockRejectedValue(new Error('Offline'));
  repository.load.mockRejectedValue(new Error('Still offline'));
  await act(async () => { await expect(result.current.saveGame(game)).rejects.toThrow('Offline'); });
  expect(result.current.games).toEqual([game]);
  expect(result.current.error).toBe('Offline');
});

it('distinguishes a refresh failure from an unconfirmed save while keeping loaded scores',async()=>{
 repository.load.mockResolvedValueOnce({rivalries:[],games:[game]});
 const {result}=renderHook(useStore,{wrapper});await act(async()=>{});
 repository.load.mockRejectedValue(new Error('statement timeout'));
 await act(async()=>{await result.current.refresh();});
 expect(result.current.errorKind).toBe('refresh');expect(result.current.hasLoaded).toBe(true);expect(result.current.games).toEqual([game]);
 repository.saveGame.mockRejectedValue(new Error('save timeout'));
 await act(async()=>{await expect(result.current.saveGame(game)).rejects.toThrow();});
 expect(result.current.errorKind).toBe('save');
});

it('does not refetch for unrelated browser storage events',async()=>{
 renderHook(useStore,{wrapper});await act(async()=>{});
 await act(async()=>{window.dispatchEvent(new StorageEvent('storage',{key:'tabletalk.league-cache.v1:test'}));});
 expect(repository.load).toHaveBeenCalledTimes(1);
});
it('suspends periodic reads while hidden and catches up on return',async()=>{
 vi.useFakeTimers();let hidden=false;vi.spyOn(document,'hidden','get').mockImplementation(()=>hidden);
 try {renderHook(useStore,{wrapper});await act(async()=>{});hidden=true;
 await act(async()=>{await vi.advanceTimersByTimeAsync(120000);});expect(repository.load).toHaveBeenCalledTimes(1);
 hidden=false;await act(async()=>{document.dispatchEvent(new Event('visibilitychange'));});expect(repository.load).toHaveBeenCalledTimes(2);
 }finally{vi.useRealTimers();vi.restoreAllMocks();}
});
it('can retry after a synchronous repository initialization/read failure',async()=>{
 repository.load.mockImplementationOnce(()=>{throw new Error('Initialization failed');});
 const {result}=renderHook(useStore,{wrapper});await act(async()=>{});expect(result.current.error).toBe('Initialization failed');
 repository.load.mockResolvedValue({rivalries:[],games:[game]});
 await act(async()=>{await result.current.refresh();});expect(result.current.games).toEqual([game]);expect(result.current.error).toBe('');
});

it('keeps consumers stable across unchanged background reads',async()=>{
 const consumer=vi.fn(useStore);
 const {result}=renderHook(consumer,{wrapper});
 await act(async()=>{});
 const before=consumer.mock.calls.length;
 await act(async()=>{await result.current.refresh();});
 expect(repository.load).toHaveBeenCalledTimes(2);
 expect(consumer.mock.calls.length).toBe(before);
});

it('merges paired focus and visibility events without delaying reconnect or a new return', async()=>{
  vi.useFakeTimers();
  let hidden=false;
  vi.spyOn(document,'hidden','get').mockImplementation(()=>hidden);
  try {
    renderHook(useStore,{wrapper});await act(async()=>{});
    await act(async()=>{document.dispatchEvent(new Event('visibilitychange'));});
    await act(async()=>{window.dispatchEvent(new Event('focus'));});
    expect(repository.load).toHaveBeenCalledTimes(2);
    await act(async()=>{window.dispatchEvent(new Event('online'));});
    expect(repository.load).toHaveBeenCalledTimes(3);
    hidden=true;document.dispatchEvent(new Event('visibilitychange'));
    hidden=false;await act(async()=>{document.dispatchEvent(new Event('visibilitychange'));});
    expect(repository.load).toHaveBeenCalledTimes(4);
  }finally{vi.useRealTimers();vi.restoreAllMocks();}
});

it('publishes the confirmed tournament snapshot and refreshes only on a failed write',async()=>{
  const live:Game={...game,tournament:{id:'cup',match:'W1-0',a:'a',b:'b',number:1,start:{a:0,b:0}}};
  const current={...empty,games:[live]};
  repository.load.mockResolvedValueOnce(current);
  const {result}=renderHook(useStore,{wrapper});
  await act(async()=>{});
  const saved={...live,revision:2};
  const snapshot={...current,games:[saved]};
  repository.saveTournamentGame.mockResolvedValueOnce({saved,snapshot});
  await act(async()=>{await result.current.saveGame(live);});
  expect(repository.saveTournamentGame).toHaveBeenCalledWith(live,current,undefined);
  expect(result.current.games).toEqual([saved]);
  expect(repository.load).toHaveBeenCalledTimes(1);
  repository.saveTournamentGame.mockRejectedValueOnce(new Error('timeout'));
  const remote={...saved,revision:3};
  repository.load.mockResolvedValueOnce({...current,games:[remote]});
  await act(async()=>{await expect(result.current.saveGame(saved)).rejects.toThrow('timeout');});
  expect(repository.load).toHaveBeenLastCalledWith({fresh:true});
  expect(result.current.games).toEqual([remote]);
});
