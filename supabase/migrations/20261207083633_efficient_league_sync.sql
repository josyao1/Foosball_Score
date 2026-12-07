-- Additive read protocol; old clients keep working. No historical data changes.
begin;
create table public.foos_sync_versions(key text primary key, token text not null);
alter table public.foos_sync_versions enable row level security;
revoke all on public.foos_sync_versions from public,anon,authenticated;
grant select on public.foos_sync_versions to anon,authenticated;
create policy foos_sync_read on public.foos_sync_versions for select to anon,authenticated using(true);
create schema if not exists foos_sync_private;
revoke all on schema foos_sync_private from public,anon,authenticated;
-- Equality tokens, not sequence cursors: transactions committing out of order
-- cannot create a gap. At most one token write per entity per transaction.
create function foos_sync_private.mark(p_key text) returns void language sql security definer set search_path='' as $$
 insert into public.foos_sync_versions(key,token) values(p_key,pg_catalog.txid_current()::text)
 on conflict(key) do update set token=excluded.token where foos_sync_versions.token is distinct from excluded.token;
$$;
create function foos_sync_private.changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='foos_games' then
  perform foos_sync_private.mark('game:'||coalesce(new.id,old.id)::text);
 elsif tg_table_name='foos_goals' then
  if tg_op<>'INSERT' then perform foos_sync_private.mark('game:'||old.game_id::text);end if;
  if tg_op<>'DELETE' then perform foos_sync_private.mark('game:'||new.game_id::text);end if;
 else perform foos_sync_private.mark('catalog');end if;
 return null;
end;$$;
revoke all on all functions in schema foos_sync_private from public,anon,authenticated;
do $$declare t text;begin
 foreach t in array array['foos_games','foos_goals','foos_players','foos_rivalries','foos_rivalry_members','foos_weekly_settings','foos_record_choices'] loop
  execute format('create trigger foos_sync_changed after insert or update or delete on public.%I for each row execute function foos_sync_private.changed()',t);
 end loop;
end;$$;
insert into public.foos_sync_versions values('catalog',pg_catalog.txid_current()::text);

create function public.foos_sync_state(p_cursor text default null,p_manifest jsonb default null) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare manifest jsonb; cursor_value text; result jsonb; catalog_token text;
begin
 if p_manifest is not null and (jsonb_typeof(p_manifest)<>'object' or jsonb_typeof(p_manifest->'games') is distinct from 'object') then raise exception 'Invalid sync manifest';end if;
 select token into catalog_token from public.foos_sync_versions where key='catalog';
 select jsonb_build_object('catalog',coalesce(catalog_token,'0'),'games',coalesce(jsonb_object_agg(g.id::text,coalesce(v.token,'0')||':'||g.revision::text),'{}'::jsonb)) into manifest
 from public.foos_games g join public.foos_rivalries r on r.id=g.rivalry_id
 left join public.foos_sync_versions v on v.key='game:'||g.id::text
 where g.deleted_at is null and r.deleted_at is null;
 cursor_value:=md5(manifest::text);
 if p_cursor=cursor_value and p_manifest=manifest then return jsonb_build_object('cursor',cursor_value,'unchanged',true);end if;
 result:=jsonb_build_object('cursor',cursor_value,'manifest',manifest,'games',(
  select coalesce(jsonb_agg(to_jsonb(g)||jsonb_build_object('goals',(
   select coalesce(jsonb_agg(to_jsonb(goal)-'game_id' order by elapsed_ms,occurred_at,id),'[]'::jsonb) from public.foos_goals goal where goal.game_id=g.id
  )) order by g.started_at,g.id),'[]'::jsonb)
  from public.foos_games g where manifest->'games' ? g.id::text
   and (p_manifest->'games'->g.id::text is distinct from manifest->'games'->g.id::text)
 ));
 if p_manifest->>'catalog' is distinct from manifest->>'catalog' then
 result:=result||jsonb_build_object('catalog',jsonb_build_object(
  'players',(select coalesce(jsonb_agg(to_jsonb(p) order by p.name),'[]'::jsonb) from public.foos_players p),
  'rivalries',(select coalesce(jsonb_agg(public.foos_rivalry_json(r.id) order by r.created_at,r.id),'[]'::jsonb) from public.foos_rivalries r where r.deleted_at is null),
  'weekly_settings',(select to_jsonb(s) from public.foos_weekly_settings s where id),
  'record_choices',(select coalesce(jsonb_agg(to_jsonb(c) order by id),'[]'::jsonb) from public.foos_record_choices c)
 ));end if;
 return result;
end;$$;
revoke all on function public.foos_sync_state(text,jsonb) from public;
grant execute on function public.foos_sync_state(text,jsonb) to anon,authenticated;

create function foos_sync_private.conflicting_goal() returns boolean language plpgsql set search_path='' as $$
begin raise exception 'A goal cannot belong to another game.';end;$$;
revoke all on function foos_sync_private.conflicting_goal() from public,anon,authenticated;

-- Preserve all existing validation, attribution, locking and Slack behavior.
-- Change only the persistence block in both currently deployed save endpoints.
do $migration$
declare signature text; definition text; old_insert text := $old$values ((v_goal->>'id')::uuid, p_id, v_goal->>'actor_side', v_goal->>'rung', v_flags, v_elapsed_ms, v_occurred_at, v_goal_lineup);$old$;
 new_insert text := $new$values ((v_goal->>'id')::uuid, p_id, v_goal->>'actor_side', v_goal->>'rung', v_flags, v_elapsed_ms, v_occurred_at, v_goal_lineup)
 on conflict(id) do update set actor_side=excluded.actor_side,rung=excluded.rung,flags=excluded.flags,elapsed_ms=excluded.elapsed_ms,occurred_at=excluded.occurred_at,lineup=excluded.lineup
 where case when foos_goals.game_id<>p_id then foos_sync_private.conflicting_goal() else
 (foos_goals.actor_side,foos_goals.rung,foos_goals.flags,foos_goals.elapsed_ms,foos_goals.occurred_at,foos_goals.lineup)
 is distinct from (excluded.actor_side,excluded.rung,excluded.flags,excluded.elapsed_ms,excluded.occurred_at,excluded.lineup) end;$new$;
begin
 foreach signature in array array['public.foos_save_game_v2(uuid,uuid,timestamptz,timestamptz,integer,jsonb,jsonb)','public.foos_save_game_v3(uuid,uuid,timestamptz,timestamptz,integer,jsonb,jsonb,boolean)'] loop
 definition:=pg_get_functiondef(signature::regprocedure);
 if position(old_insert in definition)=0 or position('delete from public.foos_goals where game_id = p_id;' in definition)=0 then raise exception 'Unexpected save function: %',signature;end if;
 definition:=replace(definition,'delete from public.foos_goals where game_id = p_id;', $replacement$
  if (select count(*)<>count(distinct (value->>'id')::uuid) from jsonb_array_elements(p_goals)) then raise exception 'Goals must not contain duplicate IDs.';end if;
  if exists(select 1 from public.foos_goals where id in (select (value->>'id')::uuid from jsonb_array_elements(p_goals)) and game_id<>p_id) then raise exception 'A goal cannot belong to another game.';end if;
  delete from public.foos_goals where game_id=p_id and id not in (select (value->>'id')::uuid from jsonb_array_elements(p_goals));
 $replacement$);
 definition:=replace(definition,old_insert,new_insert);
 execute definition;
 end loop;
end;$migration$;
-- Immediate outbox wake remains unchanged. Only reduce the idle retry sweep.
do $$declare job bigint;begin
 if to_regclass('cron.job') is not null and to_regprocedure('foos_private.wake_slack()') is not null then
  select jobid into job from cron.job where jobname='foosball-slack-notify' and schedule='* * * * *';
  if job is not null then perform cron.alter_job(job,schedule := '*/5 * * * *');end if;
 end if;
end;$$;
commit;
