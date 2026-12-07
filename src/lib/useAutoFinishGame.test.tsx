// @vitest-environment jsdom
import {act,cleanup,renderHook} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import type {Game} from './types';
import {useAutoFinishGame} from './useAutoFinishGame';
const start=Date.parse('2026-12-06T20:00:00Z');
const winning:Game={id:'g',rivalry_id:'r',started_at:new Date(start-300000).toISOString(),ended_at:null,revision:10,goals:Array.from({length:10},(_,i)=>({id:`goal-${i}`,actor_side:'a' as const,rung:'attacker' as const,flags:[],elapsed_ms:1000*(i+1),occurred_at:new Date(start-9000+i*1000).toISOString()}))};
beforeEach(()=>{vi.useFakeTimers();vi.setSystemTime(start);sessionStorage.clear();});
afterEach(()=>{cleanup();vi.useRealTimers();});
const advance=async(ms:number)=>{await act(async()=>{await vi.advanceTimersByTimeAsync(ms);});};
it('finishes once after a full minute, preserves the final goal time and notification choice',async()=>{
 const finish=vi.fn(async()=>{});
 renderHook(()=>useAutoFinishGame(winning,false,false,finish));
 await advance(59000);expect(finish).not.toHaveBeenCalled();
 await advance(1000);expect(finish).toHaveBeenCalledTimes(1);
 expect(finish).toHaveBeenCalledWith(expect.objectContaining({id:'g',revision:10,ended_at:new Date(start).toISOString()}),{notifySlack:false});
 await advance(65000);expect(finish).toHaveBeenCalledTimes(1);
});
it('cancels for a corrected non-winning score and gives a new winning score its own minute',async()=>{
 const finish=vi.fn(async()=>{});
 const {rerender}=renderHook(({game})=>useAutoFinishGame(game,false,true,finish),{initialProps:{game:winning}});
 await advance(50000);rerender({game:{...winning,revision:11,goals:winning.goals.slice(0,9)}});
 await advance(20000);expect(finish).not.toHaveBeenCalled();
 rerender({game:{...winning,revision:12}});await advance(59000);expect(finish).not.toHaveBeenCalled();
 await advance(1000);expect(finish).toHaveBeenCalledTimes(1);
});
it('waits for edits and saves to finish, using the latest revision',async()=>{
 const finish=vi.fn(async()=>{});
 const {rerender}=renderHook(({game,blocked})=>useAutoFinishGame(game,blocked,true,finish),{initialProps:{game:winning,blocked:true}});
 await advance(61000);expect(finish).not.toHaveBeenCalled();
 rerender({game:{...winning,revision:11},blocked:false});await advance(1000);
 expect(finish).toHaveBeenCalledWith(expect.objectContaining({revision:11}),{notifySlack:true});
});
it('preserves the grace period across a scorer reload and ignores finished games',async()=>{
 const finish=vi.fn(async()=>{});
 const first=renderHook(()=>useAutoFinishGame(winning,false,true,finish));
 await advance(45000);first.unmount();
 renderHook(()=>useAutoFinishGame(winning,false,true,finish));
 await advance(15000);expect(finish).toHaveBeenCalledTimes(1);
 cleanup();renderHook(()=>useAutoFinishGame({...winning,ended_at:new Date(start).toISOString()},false,true,finish));
 await advance(61000);expect(finish).toHaveBeenCalledTimes(1);
});
it('backs off after a failed finish rather than retrying every tick',async()=>{
 const finish=vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
 renderHook(()=>useAutoFinishGame(winning,false,true,finish));
 await advance(60000);expect(finish).toHaveBeenCalledTimes(1);
 await advance(9000);expect(finish).toHaveBeenCalledTimes(1);
 await advance(1000);expect(finish).toHaveBeenCalledTimes(2);
});
it.each(['paused','one-goal-lead','deleted'] as const)('does not auto-finish a %s game',async kind=>{
 const finish=vi.fn(async()=>{});
 const game=kind==='paused'?{...winning,paused_at:new Date(start).toISOString()}:kind==='deleted'?{...winning,deleted_at:new Date(start).toISOString()}:{...winning,goals:[...winning.goals,...winning.goals.slice(0,9).map(g=>({...g,id:`b-${g.id}`,actor_side:'b' as const}))]};
 renderHook(()=>useAutoFinishGame(game,false,true,finish));await advance(120000);expect(finish).not.toHaveBeenCalled();
});
