begin;
-- Training is shared like scoring, but never creates a rivalry, game or goal.
create table public.foos_training (
  id uuid primary key,
  players uuid[] not null check (cardinality(players)>0),
  started_at timestamptz not null default clock_timestamp(),
  ended_at timestamptz,
  paused_at timestamptz,
  paused_ms bigint not null default 0 check (paused_ms>=0),
  members_only boolean not null default false,
  note_count integer not null default 0
);
create table public.foos_training_notes (
  session_id uuid not null references public.foos_training(id),
  id uuid not null,
  position integer not null,
  elapsed_ms bigint not null check (elapsed_ms>=0),
  body text not null check (length(btrim(body)) between 1 and 500),
  primary key(session_id,position),
  unique(session_id,id)
);
alter table public.foos_training enable row level security;
alter table public.foos_training_notes enable row level security;
revoke all on public.foos_training,public.foos_training_notes from public,anon,authenticated;
grant select on public.foos_training to anon,authenticated;
create policy training_read on public.foos_training for select to anon,authenticated using(true);

-- The selected roster identity is a visibility preference, not authentication.
create function public.foos_training_diary(p_session uuid,p_player uuid)
returns table(elapsed_ms bigint,body text)
language sql stable security definer set search_path='' as $$
  select n.elapsed_ms,n.body from public.foos_training_notes n
  join public.foos_training s on s.id=n.session_id
  where s.id=p_session and (not s.members_only or p_player=any(s.players))
  order by n.position;
$$;
revoke all on function public.foos_training_diary(uuid,uuid) from public;
grant execute on function public.foos_training_diary(uuid,uuid) to anon,authenticated;

create function public.foos_training_write(p_action jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  sid uuid:=(p_action->>'id')::uuid;
  action text:=p_action->>'kind';
  s public.foos_training;
  roster uuid[];
  stamp timestamptz;
  note_id uuid;
  content text;
begin
  if action='start' then
    select array_agg(x::uuid) into roster from jsonb_array_elements_text(p_action->'players') x;
    if roster is null or cardinality(roster)<>(select count(*) from public.foos_players where id=any(roster)) then
      raise exception 'Choose players from the roster.';
    end if;
    -- Serialize overlapping starts, including duplicate submits after a lost response.
    if (p_action->>'membersOnly')::boolean and not coalesce((p_action->>'playerId')::uuid=any(roster),false) then
      raise exception 'Only session members can do that.';
    end if;
    perform 1 from public.foos_players where id=any(roster) order by id for update;
    select * into s from public.foos_training where id=sid;
    if found and s.players=roster then return to_jsonb(s); end if;
    if exists(select from public.foos_training where ended_at is null and players && roster) then
      raise exception 'A selected player is already training. Resume their session instead.';
    end if;
    insert into public.foos_training(id,players,members_only) values(sid,roster,coalesce((p_action->>'membersOnly')::boolean,false)) returning * into s;
  else
    select * into s from public.foos_training where id=sid for update;
    if not found then raise exception 'Session not found.'; end if;
    if (action='visibility' or s.members_only) and not coalesce((p_action->>'playerId')::uuid=any(s.players),false) then
      raise exception 'Only session members can do that.';
    end if;
    if s.ended_at is not null and action<>'visibility' then raise exception 'This session is no longer active.'; end if;
    stamp:=clock_timestamp();
    if action='visibility' then
      update public.foos_training set members_only=(p_action->>'membersOnly')::boolean where id=sid returning * into s;
    elsif action='discard' then
      if s.note_count>0 then raise exception 'Finish the session to keep its diary.'; end if;
      delete from public.foos_training where id=sid;
    elsif action='note' then
      note_id:=(p_action->>'noteId')::uuid;
      content:=btrim(p_action->>'body');
      if content is null or content !~ '[^[:space:]]' or length(content)>500 then raise exception 'Enter a note of up to 500 characters.'; end if;
      if exists(select from public.foos_training_notes where session_id=sid and id=note_id) then return to_jsonb(s); end if;
      insert into public.foos_training_notes(session_id,id,position,elapsed_ms,body)
        values(sid,note_id,s.note_count+1,greatest(0,floor(extract(epoch from (coalesce(s.paused_at,stamp)-s.started_at))*1000)::bigint-s.paused_ms),content);
      update public.foos_training set note_count=note_count+1 where id=sid returning * into s;
    elsif action='pause' then
      update public.foos_training set paused_at=coalesce(paused_at,stamp) where id=sid returning * into s;
    elsif action in ('resume','finish') then
      update public.foos_training set
        paused_ms=paused_ms+coalesce(floor(extract(epoch from (stamp-paused_at))*1000)::bigint,0),
        paused_at=null, ended_at=case when action='finish' then stamp end
        where id=sid returning * into s;
    else raise exception 'Unknown training action.';
    end if;
  end if;
  perform foos_sync_private.mark('training');
  return case when action='discard' then null else to_jsonb(s) end;
end;$$;
revoke all on function public.foos_training_write(jsonb) from public;
grant execute on function public.foos_training_write(jsonb) to anon,authenticated;

-- Preserve the existing snapshot protocol. Only send summaries on initial
-- load, reconciliation or a training write. Diary bodies load separately.
create function public.foos_sync_training(p_cursor text,p_manifest jsonb) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare result jsonb:=public.foos_sync_delta(p_cursor,p_manifest);
begin
  if result ? 'resync' then return result; end if;
  if p_cursor is not null and left(p_cursor,3)='v2:' and p_manifest is null then
    if not exists(select from public.foos_sync_versions where key='training'
      and not txid_visible_in_snapshot(token::bigint,substr(p_cursor,4)::txid_snapshot)) then
      return result;
    end if;
    if result ? 'unchanged' then
      result:=jsonb_build_object('cursor','v2:'||txid_current_snapshot()::text,'delta','{}'::jsonb,'games','[]'::jsonb);
    end if;
  end if;
  return result || jsonb_build_object('training',(select coalesce(jsonb_agg(t order by started_at desc),'[]'::jsonb) from public.foos_training t));
end;$$;
revoke all on function public.foos_sync_training(text,jsonb) from public;
grant execute on function public.foos_sync_training(text,jsonb) to anon,authenticated;
commit;
