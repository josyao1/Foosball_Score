import {afterEach,expect,it,vi} from 'vitest';
import handler from '../../api/live-status.js';
const id='11111111-1111-4111-8111-111111111111';
function response(){return {headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(body){this.body=body;return this;},end(){return this;}};}
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
function setup(rows){vi.stubEnv('VITE_SUPABASE_URL','https://test.supabase.co');vi.stubEnv('VITE_SUPABASE_ANON_KEY','public-test-key');vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify(rows))));}
it('returns only the fields the extension needs and queries only active games',async()=>{
 setup([{id,started_at:'2026-01-01T10:00:00Z',paused_at:null,rivalry:{player_a:'Josh',player_b:'Brooks'},goals:['private-extra']}]);
 const res=response();await handler({method:'GET'},res);
 expect(res.code).toBe(200);expect(res.body.games).toEqual([{id,players:'Josh vs Brooks',paused:false}]);
 const url=new URL(fetch.mock.calls[0][0]);expect(url.searchParams.get('ended_at')).toBe('is.null');expect(url.searchParams.get('deleted_at')).toBe('is.null');expect(url.searchParams.get('rivalry.deleted_at')).toBe('is.null');expect(url.searchParams.get('started_at')).toMatch(/^lte\./);
 expect(res.headers['Cache-Control']).toContain('s-maxage=10');
});
it('supports no live game and paused games without retrieving goal histories',async()=>{
 setup([]);let res=response();await handler({method:'GET'},res);expect(res.body.games).toEqual([]);
 setup([{id,paused_at:'2026-01-01',rivalry:{player_a:'Josh',player_b:'Brooks'}}]);res=response();await handler({method:'GET'},res);expect(res.body.games[0].paused).toBe(true);
});
it('does not turn backend failures or malformed payloads into a false all-clear',async()=>{
 for(const payload of [{error:'bad'},[{id:'bad',rivalry:{}}]]){setup(payload);const res=response();await handler({method:'GET'},res);expect(res.code).toBe(503);expect(res.headers['Cache-Control']).toBe('no-store');expect(res.body).toEqual({error:'Live status unavailable'});}
 setup([]);vi.stubGlobal('fetch',vi.fn(async()=>new Response('secret error',{status:500})));const res=response();await handler({method:'GET'},res);expect(res.code).toBe(503);expect(JSON.stringify(res.body)).not.toContain('secret');
});
it('rejects writes without reaching the database',async()=>{setup([]);const res=response();await handler({method:'POST'},res);expect(res.code).toBe(405);expect(fetch).not.toHaveBeenCalled();});
it('fails safely without server configuration',async()=>{vi.stubEnv('VITE_SUPABASE_URL','');vi.stubEnv('VITE_SUPABASE_ANON_KEY','');const res=response();await handler({method:'GET'},res);expect(res.code).toBe(503);});
