-- Disposable database only. No worker, scheduler, pg_net, or real Slack calls.
begin;
create function pg_temp.assert(ok boolean,label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAIL: %',label;end if;end;$$;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); r uuid; g uuid:=gen_random_uuid(); next_game uuid:=gen_random_uuid();
 start_at timestamptz:=clock_timestamp()-interval '1 minute'; goals jsonb; rev integer;
begin
 insert into public.foos_players(id,name) values(a,'Choice A'),(b,'Choice B');
 r:=(public.foos_create_team_rivalry(array[a],array[b])->>'id')::uuid;
 goals:=jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'actor_side','a','rung','attacker','flags','[]'::jsonb,'elapsed_ms',1000,'occurred_at',start_at+interval '1 second'));
 update public.foos_slack_settings set notifications_enabled=true,activation_timestamp=start_at-interval '1 minute',test_game_id=null;
 rev:=public.foos_save_game_v3(g,r,start_at,null,0,goals,null,false);
 perform pg_temp.assert((select slack_first_finalized_at is null from public.foos_games where id=g),'live save cannot permanently suppress');
 begin
  perform public.foos_save_game_v3(g,r,start_at,clock_timestamp(),0,goals,null,false);
  raise exception 'stale accepted';
 exception when others then if sqlerrm='stale accepted' then raise;end if;end;
 perform pg_temp.assert((select ended_at is null and slack_first_finalized_at is null from public.foos_games where id=g),'stale finish leaves result and notification unchanged');
 rev:=public.foos_save_game_v3(g,r,start_at,clock_timestamp(),rev,goals,null,false);
 perform pg_temp.assert((select ended_at is not null and slack_first_finalized_at is not null from public.foos_games where id=g),'skipped game saved and marked seen');
 perform pg_temp.assert(not exists(select 1 from public.foos_slack_outbox where game_id=g),'unchecked never queues');
 rev:=public.foos_save_game_v2(g,r,start_at,clock_timestamp(),rev,goals,null);
 rev:=public.foos_save_game_v2(g,r,start_at,null,rev,goals,null);
 rev:=public.foos_save_game_v3(g,r,start_at,clock_timestamp(),rev,goals,null,true);
 perform pg_temp.assert(not exists(select 1 from public.foos_slack_outbox where game_id=g),'correction and reopen cannot backfill skipped notification');
 goals:=jsonb_set(goals,'{0,id}',to_jsonb(gen_random_uuid()));
 rev:=public.foos_save_game_v3(next_game,r,start_at,null,0,'[]',null,false);
 rev:=public.foos_save_game_v3(next_game,r,start_at,clock_timestamp(),rev,goals,null);
 perform pg_temp.assert((select count(*)=1 from public.foos_slack_outbox where game_id=next_game),'new game defaults to notifying even after skipped game');
 perform public.foos_save_game_v3(next_game,r,start_at,clock_timestamp(),rev,goals,null,false);
 perform pg_temp.assert((select count(*)=1 from public.foos_slack_outbox where game_id=next_game),'later opt-out does not alter an already queued result');
end;$$;
rollback;
