begin;
-- The immutable draw plus explicitly linked games determine advancement. The
-- tournament version serializes draws, forfeits, starts, scores and corrections.
create table public.foos_tournaments(id uuid primary key,doc jsonb not null);
alter table public.foos_tournaments enable row level security;
revoke all on public.foos_tournaments from public,anon,authenticated;
grant select on public.foos_tournaments to anon,authenticated;
create policy tournament_read on public.foos_tournaments for select to anon,authenticated using(true);
alter table public.foos_games add column tournament jsonb;
create unique index foos_series_game on public.foos_games
 ((tournament->>'id'),(tournament->>'match'),(tournament->>'number')) where tournament is not null;
create trigger foos_sync_changed after insert or update or delete on public.foos_tournaments
 for each row execute function foos_sync_private.changed();
do $$declare f text;begin
 f:=pg_get_functiondef('public.foos_sync_state(text,jsonb)'::regprocedure);
 if strpos(f,'''weekly_settings'',')=0 then raise exception 'Unexpected catalog';end if;
 execute replace(f,'''weekly_settings'',',$s$'tournaments',(select coalesce(jsonb_agg(doc),'[]'::jsonb) from public.foos_tournaments),'weekly_settings',$s$);
 perform foos_sync_private.mark('catalog');
end;$$;

create function public.foos_tournament_update(p_doc jsonb) returns void language plpgsql security definer set search_path='' as $$
declare tid uuid:=(p_doc->>'id')::uuid; prior jsonb; v int:=(p_doc->>'revision')::int;
begin
 select doc into prior from public.foos_tournaments where id=tid for update;
 if v is distinct from coalesce((prior->>'revision')::int,0) then raise exception 'Bracket changed. Refresh and try again.';end if;
 if coalesce(trim(p_doc->>'name'),'')='' or coalesce(jsonb_array_length(p_doc->'entries'),0)<2
 or jsonb_typeof(p_doc->'forfeits') is distinct from 'object'
 or (p_doc->>'best')::int not in (1,3,5,7)
 or (select count(distinct p.id) from jsonb_array_elements(p_doc->'entries') e join public.foos_players p on p.id=(e->>'id')::uuid where (e->>'penalty')::int between 0 and 9)<>jsonb_array_length(p_doc->'entries')
 then raise exception 'Invalid tournament settings';end if;
 if prior is not null and (prior->'forfeits'<>'{}'::jsonb or exists(select from public.foos_games where tournament->>'id'=tid::text))
 and prior-array['revision','name','cancelled','forfeits'] is distinct from p_doc-array['revision','name','cancelled','forfeits'] then raise exception 'Draw locked';end if;
 if prior is not null and (not ((p_doc->'forfeits') @> (prior->'forfeits')) or (coalesce((prior->>'cancelled')::boolean,false) and prior-'name'<>p_doc-'name')) then raise exception 'Closed result';end if;
 if exists(select from public.foos_games where tournament->>'id'=tid::text and ended_at is null and
 (coalesce((p_doc->>'cancelled')::boolean,false) or (p_doc->'forfeits') ? (tournament->>'match'))) then raise exception 'Resolve live games first';end if;
 if prior is null then insert into public.foos_tournaments values(tid,jsonb_set(p_doc,'{revision}','1'));
 else update public.foos_tournaments set doc=jsonb_set(p_doc,'{revision}',to_jsonb(v+1)) where id=tid;end if;
end;$$;

-- Keep the existing first-finish opt-out, queue, retry, and delivery controls.
-- This trigger runs after the ordinary snapshot trigger, before dispatch.
create function foos_private.tournament_message() returns trigger language plpgsql set search_path='' as $$
declare msg text:=current_setting('foos.tournament_notice',true);
begin
 if nullif(msg,'') is not null then
  new.payload:=jsonb_set(new.payload,'{message}',to_jsonb(replace(replace(msg,'<','&lt;'),'>','&gt;')));
  new.story_prepared:=true;new.story_snapshot:=null;
 end if;
 return new;
end;$$;
create trigger tournament_message before insert on public.foos_slack_outbox for each row execute function foos_private.tournament_message();

create function public.foos_tournament_game(p_game jsonb,p_version int,p_notify boolean) returns integer language plpgsql security definer set search_path='' as $$
declare k jsonb:=p_game->'tournament';tid uuid:=(k->>'id')::uuid;gid uuid:=(p_game->>'id')::uuid;
 rid uuid:=(p_game->>'rivalry_id')::uuid;d jsonb;oldgame public.foos_games%rowtype;rev int;delta int;sa int;sb int;
begin
 select doc into d from public.foos_tournaments where id=tid for update;
 if d is null or (d->>'revision')::int is distinct from p_version or (d->>'cancelled')::boolean or (d->'forfeits') ? (k->>'match') then raise exception 'Bracket changed. Refresh and try again.';end if;
 select * into oldgame from public.foos_games where id=gid for update;
 if found and (oldgame.tournament-'notice' is distinct from k-'notice' or oldgame.rivalry_id<>rid or (oldgame.ended_at is not null and p_game->>'ended_at' is null)) then raise exception 'Game link is fixed';end if;
 if (select count(*) from public.foos_rivalry_members where rivalry_id=rid)<>2 or
 (select count(*) from public.foos_rivalry_members where rivalry_id=rid and player_id::text=k->>side::text)<>2 then raise exception 'Wrong singles rivalry';end if;
 select (x->>'penalty')::int-(y->>'penalty')::int into delta from jsonb_array_elements(d->'entries') x cross join jsonb_array_elements(d->'entries') y where x->>'id'=k->>'a' and y->>'id'=k->>'b';
 if delta is null or k->'start' is distinct from jsonb_build_object('a',greatest(0,-delta),'b',greatest(0,delta)) then raise exception 'Wrong starting score';end if;
 if oldgame.id is null and (nullif(k->>'match','') is null or (k->>'number')::int is distinct from
 (select count(*)+1 from public.foos_games where tournament->>'id'=tid::text and tournament->>'match'=k->>'match' and ended_at is not null)) then raise exception 'Wrong game number';end if;
 if p_game->>'ended_at' is not null then
  select count(*) filter(where a),count(*) filter(where not a) into sa,sb from
   (select (g->>'actor_side'='a')<>(g->'flags' ? 'own_goal') a from jsonb_array_elements(p_game->'goals') g) q;
  if sa-sb=delta then raise exception 'Tournament games cannot end tied';end if;
  if p_notify and oldgame.ended_at is null then
   if coalesce(k->>'notice','') not like 'TOURNAMENT GAME: %' then raise exception 'Missing tournament summary';end if;
   perform set_config('foos.tournament_notice',k->>'notice',true);
  end if;
 end if;
 perform set_config('foos.tournament_write',gid::text,true);
 rev:=public.foos_save_game_v3(gid,rid,(p_game->>'started_at')::timestamptz,(p_game->>'ended_at')::timestamptz,(p_game->>'revision')::int,p_game->'goals',p_game->'lineup',coalesce(p_notify,false));
 update public.foos_games set tournament=k where id=gid;
 update public.foos_tournaments set doc=jsonb_set(doc,'{revision}',to_jsonb(p_version+1)) where id=tid;
 perform set_config('foos.tournament_notice','',true);
 perform set_config('foos.tournament_write','',true);
 return rev;
end;$$;
revoke all on function public.foos_tournament_update(jsonb),public.foos_tournament_game(jsonb,int,boolean) from public;
grant execute on function public.foos_tournament_update(jsonb),public.foos_tournament_game(jsonb,int,boolean) to anon,authenticated,service_role;

create function foos_private.protect_draw() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='foos_rivalries' then
  if (tg_op='DELETE' or new.deleted_at is not null) and exists(select from public.foos_games where rivalry_id=old.id and tournament is not null) then raise exception 'This rivalry has tournament history';end if;
 elsif old.tournament is not null then
  if tg_op='DELETE' and old.ended_at is null then
   update public.foos_tournaments set doc=jsonb_set(doc,'{revision}',to_jsonb((doc->>'revision')::int+1)) where id=(old.tournament->>'id')::uuid;
  elsif tg_op='DELETE' or new.deleted_at is not null or (current_setting('foos.tournament_write',true) is distinct from old.id::text
    and (new.ended_at is distinct from old.ended_at or new.tournament is distinct from old.tournament or
    (new.revision<>old.revision and new.paused_at is not distinct from old.paused_at))) then raise exception 'Use the tournament bracket to manage this game';end if;
 end if;
 if tg_op='DELETE' then return old;end if;return new;
end;$$;
create trigger protect_draw before update or delete on public.foos_games for each row execute function foos_private.protect_draw();
create trigger protect_draw before update or delete on public.foos_rivalries for each row execute function foos_private.protect_draw();

-- Normal Slack stories must use the same eligible game population as league stats.
create or replace function public.foos_slack_story_context(p_id uuid,p_token uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare state jsonb;
begin
 if not exists(select 1 from public.foos_slack_outbox where id=p_id and status='claimed'
 and claim_token=p_token and claimed_until>clock_timestamp() and story_snapshot is not null and not story_prepared) then return null;end if;
 state:=public.foos_load_state();
 return jsonb_set(state,'{games}',(select coalesce(jsonb_agg(g),'[]'::jsonb) from jsonb_array_elements(state->'games') g
 where not exists(select from public.foos_games f where f.id=(g->>'id')::uuid and f.tournament->'start'<>'{"a":0,"b":0}'::jsonb)));
end;$$;
commit;
