import { afterEach, expect, it, vi } from 'vitest';
import { createCloudRepository } from './supabase';
import type { Game } from './types';

const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('@supabase/supabase-js',()=>({createClient:()=>({rpc})}));
const game:Game={id:'game',rivalry_id:'r',revision:2,started_at:'2026-01-01T00:00:00Z',ended_at:'2026-01-01T00:01:00Z',goals:[]};
afterEach(()=>vi.resetAllMocks());

it('includes the per-game opt-out in the same request that saves the final score',async()=>{
 rpc.mockResolvedValue({data:3,error:null});
 const result=await createCloudRepository().saveGame(game,{notifySlack:false});
 expect(result.revision).toBe(3);
 expect(rpc).toHaveBeenCalledExactlyOnceWith('foos_save_game_v3',expect.objectContaining({p_id:'game',p_ended_at:game.ended_at,p_expected_revision:2,p_notify_slack:false}));
});
it('keeps ordinary saves compatible with the existing notification path',async()=>{
 rpc.mockResolvedValue({data:3,error:null});
 await createCloudRepository().saveGame(game);
 expect(rpc).toHaveBeenCalledExactlyOnceWith('foos_save_game_v2',expect.not.objectContaining({p_notify_slack:false}));
});
it('does not retry through the notifying path if the opt-out save fails',async()=>{
 rpc.mockResolvedValue({data:null,error:{message:'Save unavailable'}});
 await expect(createCloudRepository().saveGame(game,{notifySlack:false})).rejects.toThrow('Save unavailable');
 expect(rpc).toHaveBeenCalledTimes(1);
});

it('bounds live writes and keeps the original revision for safe recovery',async()=>{
 const abortSignal=vi.fn();
 rpc.mockReturnValue(Object.assign(Promise.resolve({data:3,error:null}),{abortSignal}));
 const saved=await createCloudRepository().saveGame({...game,ended_at:null});
 expect(saved.revision).toBe(3);
 expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
 expect(rpc).toHaveBeenCalledExactlyOnceWith('foos_save_game_v2',expect.objectContaining({p_expected_revision:2}));
});
