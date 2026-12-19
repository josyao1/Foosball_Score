// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useForumUnread, unreadIds } from './forumUnread';

const rpc = vi.hoisted(()=>vi.fn());
vi.mock('./supabase',()=>({leagueClient:()=>({rpc})}));
afterEach(()=>{
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
  localStorage.clear();
});

const root={createdAt:'2026-12-18T16:12:00.001Z',id:'one',authorId:'brooks',body:'Hello',replies:[]};
const second={...root,id:'two'};
it('acknowledges only opened discussions and highlights later replies, excluding your own',async()=>{
  expect(await unreadIds(false,'josh',[root,second],[root])).toEqual(new Set(['two']));
  const reply={...root,id:'reply',createdAt:'2026-12-18T16:13:00Z'};
  const thread={...root,replies:[reply,{...reply,authorId:'josh',id:'self'}]};
  expect(await unreadIds(false,'josh',[thread,second])).toEqual(new Set(['two','reply']));
  expect(await unreadIds(false,'lee',[root])).toEqual(new Set(['one']));
  expect(await unreadIds(false,undefined,[root])).toEqual(new Set(['one']));
});
it('syncs the last delivered reply by profile, and only fetches a flag outside Forum',async()=>{
  const reads=new Set();
  rpc.mockImplementation(async(_,{p_viewer,p_seen,p_details})=>{
    if(p_seen.includes('reply'))reads.add(p_viewer);
    return {data:p_details?[]:!reads.has(p_viewer)};
  });
  const thread={...root,replies:[{...root,id:'reply'}]};
  await unreadIds(true,'josh',[thread],[thread]);
  expect(rpc).toHaveBeenCalledWith('foos_forum_catchup',{p_viewer:'josh',p_seen:['reply'],p_details:true});
  localStorage.clear();
  const laptop=renderHook((id:string)=>useForumUnread(true,id,false),{initialProps:'josh'});
  await act(async()=>{});
  expect(laptop.result.current).toBe(false);
  await act(async()=>laptop.rerender('chris'));
  expect(laptop.result.current).toBe(true);
  reads.add('chris');
  await act(async()=>{window.dispatchEvent(new Event('focus'));});
  expect(rpc).toHaveBeenLastCalledWith('foos_forum_catchup',{p_viewer:'chris',p_seen:[],p_details:false});
  expect(laptop.result.current).toBe(false);
});
it('pauses polling on hidden tabs and in the forum, preserving the badge through failed checks',async()=>{
  vi.useFakeTimers();
  const hidden=vi.spyOn(document,'hidden','get').mockReturnValue(true);
  rpc.mockResolvedValueOnce({data:true}).mockRejectedValueOnce(Error('offline')).mockResolvedValue({data:false});
  const nav=renderHook((inside:boolean)=>useForumUnread(true,'josh',inside),{initialProps:false});
  await act(()=>vi.advanceTimersByTimeAsync(60000));
  expect(rpc).not.toHaveBeenCalled();
  hidden.mockRestore();
  await act(async()=>{document.dispatchEvent(new Event('visibilitychange'));});
  expect(nav.result.current).toBe(true);
  await act(()=>vi.advanceTimersByTimeAsync(60000));
  expect(nav.result.current).toBe(true);
  await act(async()=>{window.dispatchEvent(new Event('online'));});
  expect(nav.result.current).toBe(false);
  nav.rerender(true);
  await act(()=>vi.advanceTimersByTimeAsync(60000));
  expect(rpc).toHaveBeenCalledTimes(3);
});
