import { afterEach, expect, it, vi } from 'vitest';
import { createCloudRepository } from './supabase';
import type { Game } from './types';

const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('@supabase/supabase-js',()=>({createClient:()=>({
  rpc:(...args:unknown[])=>withSignal(rpc(...args)),
})}));
function withSignal(request:Promise<unknown> & {abortSignal?:unknown}) {
  request.abortSignal ??= vi.fn();
  return request;
}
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

function tournamentState(version = 5, revision = 2) {
 const entries = ['a','b'].map(id=>({id,name:id,rating:1500,penalty:0}));
 const cup = {id:'cup',name:'Winter',revision:version,created:game.started_at,entries,double:false,best:1,rounds:{},forfeits:{}};
 const live:Game={...game,revision,ended_at:null,tournament:{id:cup.id,match:'W1-0',number:1,a:'a',b:'b',start:{a:0,b:0}}};
 const catalog={rivalries:[{id:'r',player_a:'a',player_b:'b',created_at:game.started_at}],tournaments:[cup]};
 const manifest={catalog:String(version),games:{game:String(revision)}};
 const refreshed={data:{catalog,manifest,cursor:String(version),games:[live]},error:null};
 return {live,current:{...catalog,games:[live]},refreshed};
}
const calls = () => rpc.mock.calls.map(([endpoint])=>endpoint);
const rejected = {data:null,error:{code:'P0001',message:'Bracket changed. Refresh and try again.'}};
it('confirms live tournament goals with one call each and reconciles the next poll from the last real cursor',async()=>{
 const repo=createCloudRepository();
 const {live,refreshed}=tournamentState();
 rpc.mockResolvedValueOnce(refreshed).mockResolvedValueOnce({data:3,error:null})
   .mockResolvedValueOnce({data:4,error:null}).mockResolvedValueOnce(tournamentState(8,5).refreshed);
 const initial=await repo.load();
 const scored:Game={...live,goals:[{id:'goal',actor_side:'a',elapsed_ms:1,occurred_at:game.started_at,flags:[],rung:'middle'}]};
 const first=await repo.saveTournamentGame!(scored,initial);
 const second=await repo.saveTournamentGame!({...first.saved,goals:[]},first.snapshot);
 expect(first.snapshot.games[0].goals).toHaveLength(1);
 expect(second.snapshot.games[0]).toEqual({...live,revision:4});
 expect(second.snapshot.tournaments![0].revision).toBe(7);
 expect(initial.tournaments![0].revision).toBe(5);
 expect(calls()).toEqual(['foos_sync_training','foos_tournament_game','foos_tournament_game']);
 expect(rpc.mock.calls[2][1].p_version).toBe(6);
 expect((await repo.load()).games[0].revision).toBe(5);
 expect(rpc.mock.calls[3][1].p_cursor).toBe('5');
});
it('rechecks the bracket once after a concurrent result in a different series',async()=>{
 const {live,current}=tournamentState();
 rpc.mockResolvedValueOnce(rejected).mockResolvedValueOnce(tournamentState(6).refreshed)
   .mockResolvedValueOnce({data:3,error:null}).mockResolvedValueOnce(tournamentState(7,3).refreshed);
 const {snapshot}=await createCloudRepository().saveTournamentGame!(live,current);
 expect(calls()).toEqual(['foos_tournament_game','foos_sync_training','foos_tournament_game','foos_sync_training']);
 expect(rpc.mock.calls[2][1].p_version).toBe(6);
 expect(snapshot.games[0].revision).toBe(3);
});
it('does not replay a goal after another scorer updated the same game',async()=>{
 const {live,current}=tournamentState();
 rpc.mockResolvedValueOnce(rejected).mockResolvedValueOnce(tournamentState(6,3).refreshed);
 await expect(createCloudRepository().saveTournamentGame!(live,current)).rejects.toThrow(/Game changed/);
 expect(calls()).toEqual(['foos_tournament_game','foos_sync_training']);
});
it('does not replay an ambiguous timeout or assume the next revision',async()=>{
 const {live,current}=tournamentState();
 rpc.mockRejectedValueOnce(new Error('timeout'));
 await expect(createCloudRepository().saveTournamentGame!(live,current)).rejects.toThrow('timeout');
 expect(calls()).toEqual(['foos_tournament_game']);
 expect(current.tournaments[0].revision).toBe(5);
});
it('still validates and reconciles the bracket around a finish with a series notice',async()=>{
 const {live,current,refreshed}=tournamentState();
 const final:Game={...live,ended_at:game.ended_at,goals:[{id:'goal',actor_side:'a',elapsed_ms:1,occurred_at:game.started_at,flags:[],rung:'middle'}]};
 const after=tournamentState(6,3).refreshed;
 after.data.games=[{...final,revision:3}];
 rpc.mockResolvedValueOnce(refreshed).mockResolvedValueOnce({data:3,error:null}).mockResolvedValueOnce(after);
 const result=await createCloudRepository().saveTournamentGame!(final,current,{notifySlack:true});
 expect(result.snapshot.games[0].ended_at).toBe(game.ended_at);
 expect(calls()).toEqual(['foos_sync_training','foos_tournament_game','foos_sync_training']);
 expect(rpc.mock.calls[1][1].p_game.tournament.notice).toContain('wins the tournament');
});

it('revalidates a new game before kickoff and loads the created series afterwards',async()=>{
 const {live,current}=tournamentState(6,1);
 const before={data:{cursor:'new',manifest:{catalog:'5',games:{}},catalog:{rivalries:current.rivalries,tournaments:current.tournaments},games:[]},error:null};
 rpc.mockResolvedValueOnce(before).mockResolvedValueOnce({data:1,error:null}).mockResolvedValueOnce(tournamentState(7,1).refreshed);
 const result=await createCloudRepository().saveTournamentGame!({...live,revision:0},{...current,games:[]});
 expect(calls()).toEqual(['foos_sync_training','foos_tournament_game','foos_sync_training']);
 expect(result.saved.revision).toBe(1);
 expect(result.snapshot.tournaments![0].revision).toBe(7);
});
it('never retries a second rejection, even if another series changes again',async()=>{
 const {live,current}=tournamentState();
 rpc.mockResolvedValueOnce(rejected).mockResolvedValueOnce(tournamentState(6).refreshed).mockResolvedValueOnce(rejected);
 await expect(createCloudRepository().saveTournamentGame!(live,current)).rejects.toThrow('Bracket changed');
 expect(calls()).toEqual(['foos_tournament_game','foos_sync_training','foos_tournament_game']);
});
it('rejects a changed starting score even if a ticket was restored with reordered keys',async()=>{
 const {live,current}=tournamentState();
 const catalog={rivalries:current.rivalries,tournaments:current.tournaments};
 rpc.mockResolvedValueOnce({data:{cursor:'new',manifest:{catalog:'5',games:{}},catalog,games:[]},error:null});
 const altered={...live,revision:0,tournament:{...live.tournament!,start:{b:0,a:1}}};
 await expect(createCloudRepository().saveTournamentGame!(altered,{...catalog,games:[]})).rejects.toThrow(/bracket changed/);
 expect(calls()).toEqual(['foos_sync_training']);
});
it('falls back once on deployments without the delta endpoint',async()=>{
 rpc.mockResolvedValueOnce({error:{code:'PGRST202'}})
    .mockResolvedValueOnce({error:{code:'PGRST202'}})
    .mockResolvedValue({data:{cursor:'a',manifest:{catalog:'1',games:{}},games:[],catalog:{rivalries:[]}}});
 const repo=createCloudRepository();
 await repo.load();await repo.load();
 expect(calls()).toEqual(['foos_sync_training','foos_sync_delta','foos_sync_state','foos_sync_state']);
});
