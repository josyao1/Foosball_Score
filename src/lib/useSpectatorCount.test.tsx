// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useGamePresence, useSpectatorCount } from './useSpectatorCount';
const mocks=vi.hoisted(()=>({clients:[] as any[]}));
vi.mock('@supabase/supabase-js',()=>({createClient:()=>{
  const ch={on:vi.fn((_type,_filter,callback)=>{ch.sync=callback;return ch;}),
    subscribe:vi.fn(callback=>{ch.status=callback;return ch;}),
    track:vi.fn().mockResolvedValue('ok'),untrack:vi.fn().mockResolvedValue('ok'),
    presenceState:vi.fn(()=>({})),sync:()=>{},status:(_status:string)=>{}};
  const client={channel:vi.fn(()=>ch),removeChannel:vi.fn().mockResolvedValue('ok'),realtime:{disconnect:vi.fn()},ch};
  mocks.clients.push(client);return client;
}}));
beforeEach(()=>{mocks.clients.length=0;vi.stubEnv('VITE_USE_CLOUD','true');vi.stubEnv('VITE_SUPABASE_URL','https://example.supabase.co');vi.stubEnv('VITE_SUPABASE_ANON_KEY','public-key');});
afterEach(()=>{cleanup();vi.unstubAllEnvs();});
it('listens without counting the scorer, counts spectator keys once, and clears stale counts',()=>{
  const {result}=renderHook(()=>useSpectatorCount('game-a','scorer'));
  const {ch,channel}=mocks.clients[0];
  expect(channel.mock.calls[0][0]).toBe('game-spectators:game-a');
  act(()=>ch.status('SUBSCRIBED'));
  expect(ch.track).toHaveBeenCalledWith({role:'scorer',screenId:expect.any(String)});
  ch.presenceState.mockReturnValue({one:[{role:'spectator'},{role:'spectator'}],two:[{role:'spectator'}],scorer:[{role:'scorer'}]});
  act(()=>ch.sync());expect(result.current).toBe(2);
  act(()=>ch.status('CHANNEL_ERROR'));expect(result.current).toBe(0);
});
it('tracks watchers on subscription and reconnection, and leaves on exit',async()=>{
  const {unmount}=renderHook(()=>useSpectatorCount('game-a','spectator'));
  const client=mocks.clients[0];
  act(()=>client.ch.status('SUBSCRIBED'));
  expect(client.ch.track).toHaveBeenCalledWith({role:'spectator'});
  act(()=>client.ch.status('CHANNEL_ERROR'));
  act(()=>client.ch.status('SUBSCRIBED'));
  expect(client.ch.track).toHaveBeenCalledTimes(2);
  unmount();
  await waitFor(()=>expect(client.realtime.disconnect).toHaveBeenCalled());
  expect(client.removeChannel).toHaveBeenCalledWith(client.ch);
  act(()=>client.ch.status('SUBSCRIBED'));
  expect(client.ch.track).toHaveBeenCalledTimes(2);
});
it('changes rooms and stops tracking when the game ends',()=>{
  const {rerender,result}=renderHook(({id})=>useSpectatorCount(id,'spectator'),{initialProps:{id:'a' as string|undefined}});
  const first=mocks.clients[0];
  rerender({id:'b'});expect(first.removeChannel).toHaveBeenCalled();
  expect(mocks.clients[1].channel.mock.calls[0][0]).toBe('game-spectators:b');
  rerender({id:undefined});expect(mocks.clients[1].removeChannel).toHaveBeenCalled();
  expect(result.current).toBe(0);
});
it('does not connect without a live game or cloud configuration',()=>{
  renderHook(()=>useSpectatorCount(undefined,'spectator'));
  vi.stubEnv('VITE_SUPABASE_URL','');
  renderHook(()=>useSpectatorCount('a','spectator'));
  expect(mocks.clients).toHaveLength(0);
});
it('keeps development presence offline unless cloud testing is explicitly enabled',()=>{
 vi.stubEnv('DEV',true);vi.stubEnv('VITE_USE_CLOUD','false');
 renderHook(()=>useSpectatorCount('game-a','spectator'));
 expect(mocks.clients).toHaveLength(0);
});

it('warns only about other visible scoring screens and clears on disconnect',()=>{
  const {result}=renderHook(()=>useGamePresence('game-a','scorer'));
  const {ch}=mocks.clients[0];
  act(()=>ch.status('SUBSCRIBED'));
  const self=ch.track.mock.calls[0][0];
  ch.presenceState.mockReturnValue({self:[self],viewer:[{role:'spectator'}]});
  act(()=>ch.sync());expect(result.current).toMatchObject({otherScorer:false,count:1});
  ch.presenceState.mockReturnValue({self:[self],other:[{role:'scorer',screenId:'second'}]});
  act(()=>ch.sync());expect(result.current).toMatchObject({otherScorer:true,count:0});
  const hidden=vi.spyOn(document,'hidden','get').mockReturnValue(true);
  act(()=>document.dispatchEvent(new Event('visibilitychange')));
  expect(ch.untrack).toHaveBeenCalledTimes(1);
  hidden.mockRestore();
  act(()=>ch.status('CHANNEL_ERROR'));expect(result.current.otherScorer).toBe(false);
});
