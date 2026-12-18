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
  rpc.mockResolvedValue({data:{latest:root,seen:null}});
  const nav = renderHook((inForum:boolean)=>useForumUnread(true,'josh',inForum),{initialProps:false});
  await act(async()=>{});
  expect(rpc).toHaveBeenCalledWith('foos_forum_status',{p_viewer:'josh',p_seen:null});
  expect(nav.result.current).toBe(true);
  nav.rerender(true);
  const feed = renderHook((rows:typeof root[]|undefined)=>useForumVisit(true,'josh',rows));
  expect(nav.result.current).toBe(true);
  await act(async()=>feed.rerender([root]));
  expect(rpc).toHaveBeenLastCalledWith('foos_forum_status',{p_viewer:'josh',p_seen:'one'});
  expect(nav.result.current).toBe(false);
  expect(feed.result.current(root)).toBe(true);
  feed.unmount();
  nav.rerender(false);
  await act(async()=>{});
  expect(nav.result.current).toBe(false);
  rpc.mockResolvedValue({data:{latest:{...root,createdAt:'2026-12-17T17:33:55.1+00:00'},seen:root}});
  await act(()=>vi.advanceTimersByTimeAsync(60000));
  expect(nav.result.current).toBe(true);
  rpc.mockResolvedValue({error:'unavailable'});
  await act(()=>vi.advanceTimersByTimeAsync(60000));
  expect(nav.result.current).toBe(true);
});

const post={createdAt:'2026-12-18T16:12:00.001Z',id:'one',authorId:'brooks'};

it('shares a read between devices, isolates profiles and refreshes on focus',async()=>{
  const reads = new Map();
  rpc.mockImplementation(async(_, {p_viewer,p_seen})=>{
    const seen=reads.get(p_viewer);
    if (p_seen===post.id) reads.set(p_viewer,post);
    return {data:{latest:post,seen}};
  });
  const phone=renderHook(()=>useForumVisit(true,'josh',[post]));
  await act(async()=>{});
  expect(phone.result.current(post)).toBe(true);
  phone.unmount();
  localStorage.clear();
  const laptop=renderHook((id:string)=>useForumUnread(true,id,false),{initialProps:'josh'});
  await act(async()=>{});
  expect(laptop.result.current).toBe(false);
  await act(async()=>laptop.rerender('chris'));
  expect(laptop.result.current).toBe(true);
  reads.set('chris',post);
  await act(async()=>{window.dispatchEvent(new Event('focus'));});
  expect(laptop.result.current).toBe(false);
  laptop.unmount();
  localStorage.clear();
  const directFeed=renderHook(()=>useForumVisit(true,'josh',[post]));
  await act(async()=>{});
  expect(directFeed.result.current(post)).toBe(false);
});

it('never marks from a direct link or hidden tab and retries a failed read',async()=>{
  const hidden=vi.spyOn(document,'hidden','get').mockReturnValue(true);
  const feed=renderHook((rows:typeof post[]|undefined)=>useForumVisit(true,'chris',rows));
  feed.rerender([post]);
  expect(rpc).not.toHaveBeenCalled();
  hidden.mockRestore();
  rpc.mockRejectedValueOnce(Error('offline')).mockResolvedValue({data:{latest:post,seen:null}});
  await act(async()=>{document.dispatchEvent(new Event('visibilitychange'));});
  expect(rpc).toHaveBeenCalledTimes(1);
  await act(async()=>{window.dispatchEvent(new Event('online'));});
  expect(rpc).toHaveBeenLastCalledWith('foos_forum_status',{p_viewer:'chris',p_seen:'one'});
  expect(rpc).toHaveBeenCalledTimes(2);
  feed.rerender([{...post}]);
  expect(rpc).toHaveBeenCalledTimes(2);
});
