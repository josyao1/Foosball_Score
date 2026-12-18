// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useForumUnread, useForumVisit } from './forumUnread';

const rpc = vi.hoisted(()=>vi.fn());
vi.mock('./supabase',()=>({leagueClient:()=>({rpc})}));
afterEach(()=>{
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
  localStorage.clear();
});

it('polls only for the latest root from another player and waits for a successful visit',async()=>{
  vi.useFakeTimers();
  const root = {createdAt:'2026-12-17T17:33:55+00:00',id:'one',authorId:'brooks'};
  rpc.mockResolvedValue({data:root});
  const nav = renderHook((inForum:boolean)=>useForumUnread(true,'josh',inForum),{initialProps:false});
  await act(async()=>{});
  expect(rpc).toHaveBeenCalledWith('foos_forum_latest',{p_exclude:'josh'});
  expect(nav.result.current).toBe(true);
  nav.rerender(true);
  const feed = renderHook((rows:typeof root[]|undefined)=>useForumVisit(true,'josh',rows));
  expect(nav.result.current).toBe(true);
  feed.rerender([root]);
  expect(nav.result.current).toBe(false);
  expect(feed.result.current(root)).toBe(true);
  feed.unmount();
  nav.rerender(false);
  await act(async()=>{});
  expect(nav.result.current).toBe(false);
  rpc.mockResolvedValue({data:{...root,createdAt:'2026-12-17T17:33:55.1+00:00'}});
  await act(()=>vi.advanceTimersByTimeAsync(60000));
  expect(nav.result.current).toBe(true);
  rpc.mockResolvedValue({error:'unavailable'});
  await act(()=>vi.advanceTimersByTimeAsync(60000));
  expect(nav.result.current).toBe(true);
});
