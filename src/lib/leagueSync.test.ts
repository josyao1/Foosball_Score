import {expect,it,vi} from 'vitest';
import {createLeagueSync} from './leagueSync';
import type {Game} from './types';
const game=(id:string,revision=1):Game=>({id,revision,rivalry_id:'r',started_at:'2026-01-01',ended_at:null,goals:[]});
const first={cursor:'a',manifest:{catalog:'1',games:{g:'1'}},catalog:{players:[],rivalries:[{id:'r',player_a:'A',player_b:'B',created_at:'2026-01-01'}]},games:[game('g')]};
function memory(){const values=new Map<string,string>();return {getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v);}};}
it('reuses the snapshot on unchanged responses and sends the matching cursor',async()=>{
 const rpc=vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce({cursor:'a',unchanged:true});
 const sync=createLeagueSync(rpc,memory(),'test');const a=await sync.load();const b=await sync.load();
 expect(b).toBe(a);expect(rpc.mock.calls[1][0]).toEqual({p_cursor:'a',p_manifest:first.manifest});
});
it('merges edits, removes absent games, and restores games without discarding unchanged ones',async()=>{
 const rpc=vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce({cursor:'b',manifest:{catalog:'1',games:{g:'1',h:'1'}},games:[game('h')]})
 .mockResolvedValueOnce({cursor:'c',manifest:{catalog:'1',games:{h:'2'}},games:[game('h',2)]})
 .mockResolvedValueOnce({cursor:'d',manifest:{catalog:'1',games:{g:'2',h:'2'}},games:[game('g',2)]});
 const sync=createLeagueSync(rpc,memory(),'test');await sync.load();const b=await sync.load();expect(b.games.map(g=>g.id)).toEqual(['g','h']);
 expect((await sync.load()).games).toEqual([game('h',2)]);expect((await sync.load()).games).toEqual([game('g',2),game('h',2)]);
});
it('revalidates persisted state instead of downloading it again after a reload',async()=>{
 const storage=memory();await createLeagueSync(async()=>first,storage,'test').load();
 const rpc=vi.fn().mockResolvedValue({cursor:'a',unchanged:true});const data=await createLeagueSync(rpc,storage,'test').load();
 expect(data.games).toEqual(first.games);expect(rpc.mock.calls[0][0].p_cursor).toBe('a');
});
it('updates catalog, tolerates unavailable storage, and never poisons the cursor on failure',async()=>{
 const rpc=vi.fn().mockResolvedValueOnce(first).mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({cursor:'b',manifest:{catalog:'2',games:{g:'1'}},games:[],catalog:{...first.catalog,players:[{id:'p',name:'new',created_at:'now'}]}});
 const sync=createLeagueSync(rpc,{getItem:()=>'{broken',setItem:()=>{throw Error('Quota');}},'test');await sync.load();await expect(sync.load()).rejects.toThrow('Offline');
 expect((await sync.load()).players?.[0].name).toBe('new');expect(rpc.mock.calls[2][0].p_cursor).toBe('a');
});
it('coalesces overlapping loads into one request',async()=>{
 let resolve!:(value:typeof first)=>void;const rpc=vi.fn(()=>new Promise<typeof first>(r=>{resolve=r;}));const sync=createLeagueSync(rpc,memory(),'test');
 const a=sync.load(),b=sync.load();resolve(first);expect(await a).toBe(await b);expect(rpc).toHaveBeenCalledTimes(1);
});
it('rejects incomplete deltas without caching them',async()=>{
 const sync=createLeagueSync(async()=>({...first,manifest:{catalog:'1',games:{g:'1',missing:'1'}}}),memory(),'test');
 await expect(sync.load()).rejects.toThrow(/incomplete/i);
});
it('waits for a pre-write read, then revalidates after the write instead of returning stale state',async()=>{
 let resolve!:(value:typeof first)=>void;
 const rpc=vi.fn().mockImplementationOnce(()=>new Promise<typeof first>(r=>{resolve=r;})).mockResolvedValueOnce({cursor:'b',manifest:{catalog:'1',games:{g:'2'}},games:[game('g',2)]});
 const sync=createLeagueSync(rpc,memory(),'test');const old=sync.load();const recovery=sync.reload();resolve(first);
 expect((await old).games[0].revision).toBe(1);expect((await recovery).games[0].revision).toBe(2);expect(rpc).toHaveBeenCalledTimes(2);
});
