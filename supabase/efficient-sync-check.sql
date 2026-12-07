\set ON_ERROR_STOP on
set timezone='UTC';
create or replace function pg_temp.assert(ok boolean, label text) returns void language plpgsql as $$begin if ok is distinct from true then raise exception 'FAIL: %',label;end if;end;$$;
insert into foos_rivalries(id,player_a,player_b) values('10000000-0000-0000-0000-000000000001','Sync A','Sync B');
select public.foos_save_game_v3('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','2026-12-01',null,0,'[]',null,false);
create temporary table snapshots(value jsonb);
insert into snapshots select public.foos_sync_state(null,null);
select pg_temp.assert((select jsonb_array_length(value->'games')=1 from snapshots),'initial snapshot');
select pg_temp.assert((select (public.foos_sync_state(value->>'cursor',value->'manifest')->>'unchanged')::boolean from snapshots),'unchanged snapshot');
select pg_temp.assert((select octet_length(public.foos_sync_state(value->>'cursor',value->'manifest')::text)<100 from snapshots),'tiny unchanged response');
insert into foos_goals(id,game_id,actor_side,rung,flags,elapsed_ms,occurred_at) values('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','a','middle','{}',1000,'2026-12-01 00:00:01Z');
select pg_temp.assert((select jsonb_array_length(public.foos_sync_state(value->>'cursor',value->'manifest')->'games'->0->'goals')=1 from snapshots),'direct goal insertion invalidates cache');
update snapshots set value=public.foos_sync_state(null,null);
update foos_goals set elapsed_ms=2000 where id='30000000-0000-0000-0000-000000000001';
select pg_temp.assert((select public.foos_sync_state(value->>'cursor',value->'manifest')->'games'->0->'goals'->0->>'elapsed_ms'='2000' from snapshots),'direct correction invalidates cache');
update snapshots set value=public.foos_sync_state(null,null);
update foos_rivalries set deleted_at=now() where id='10000000-0000-0000-0000-000000000001';
select pg_temp.assert((select public.foos_sync_state(value->>'cursor',value->'manifest')->'manifest'->'games'='{}'::jsonb from snapshots),'archived parent removes games');
update foos_rivalries set deleted_at=null where id='10000000-0000-0000-0000-000000000001';
update snapshots set value=public.foos_sync_state(null,null);
update foos_players set name='Renamed' where name='Sync A';
select pg_temp.assert((select public.foos_sync_state(value->>'cursor',value->'manifest')?'catalog' from snapshots),'profile update refreshes catalog');
select pg_temp.assert((select jsonb_array_length(public.foos_sync_state(value->>'cursor',value->'manifest')->'games')=0 from snapshots),'profile update does not download history');
-- Differential writes: a pure confirmation leaves the goal tuple unchanged.
create temporary table old_goal as select id,ctid::text as tuple_id from foos_goals;
select public.foos_save_game_v3('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','2026-12-01',null,1,(select jsonb_agg(to_jsonb(g)-'game_id') from foos_goals g),null,false);
select pg_temp.assert((select g.ctid::text=o.tuple_id from foos_goals g join old_goal o using(id)),'unchanged goals are not rewritten');
do $$declare goals jsonb;begin
 select jsonb_agg(to_jsonb(g)-'game_id') into goals from foos_goals g;
 begin perform public.foos_save_game_v3('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','2026-12-01',null,2,goals||goals,null,false);raise exception 'duplicate accepted';
 exception when others then if sqlerrm not like '%duplicate%' or sqlerrm='duplicate accepted' then raise;end if;end;
end;$$;
set role anon;
select public.foos_sync_state(null,null)->>'cursor' as anonymous_read;
reset role;
select pg_temp.assert(not has_table_privilege('anon','public.foos_sync_versions','INSERT'),'version tokens not publicly writable');
select 'PASS efficient sync and differential saves' as result;
-- A normal score addition writes one row; unchanged goals retain their tuple.
create temporary table goal_writes(op text);
create function pg_temp.goal_write() returns trigger language plpgsql as $$begin insert into goal_writes values(tg_op);return null;end;$$;
create trigger test_goal_writes after insert or update or delete on foos_goals for each row execute function pg_temp.goal_write();
select foos_save_game_v3('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','2026-12-01Z',null,2,
 (select jsonb_agg(to_jsonb(g)-'game_id') from foos_goals g where game_id='20000000-0000-0000-0000-000000000001')||'[{"id":"30000000-0000-0000-0000-000000000002","actor_side":"b","rung":"goalie","flags":[],"elapsed_ms":4000,"occurred_at":"2026-12-01T00:00:04Z"}]',null,false);
select pg_temp.assert((select array_agg(op)=array['INSERT'] from goal_writes),'one new goal writes exactly one goal row');
truncate goal_writes;
select foos_save_game_v3('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','2026-12-01Z',null,3,
 (select jsonb_agg(to_jsonb(g)-'game_id') from foos_goals g where id='30000000-0000-0000-0000-000000000001'),null,false);
select pg_temp.assert((select array_agg(op)=array['DELETE'] from goal_writes),'undo removes only the undone goal');
drop trigger test_goal_writes on foos_goals;
