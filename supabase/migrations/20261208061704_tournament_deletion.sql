-- Remove a draw and its games together, retaining sync tombstones.
create or replace function foos_private.protect_draw() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='foos_rivalries' then
  if (tg_op='DELETE' or new.deleted_at is not null) and exists(select from public.foos_games where rivalry_id=old.id and tournament is not null) then raise exception 'This rivalry has tournament history';end if;
 elsif old.tournament is not null then
  if tg_op='UPDATE' and old.deleted_at is null and new.deleted_at is not null
   and current_setting('foos.tournament_delete',true)=old.tournament->>'id'
   and exists(select from public.foos_tournaments where id=(old.tournament->>'id')::uuid and doc->>'deleted_at' is not null)
   and (to_jsonb(new)-'deleted_at'-'revision')=(to_jsonb(old)-'deleted_at'-'revision') then
   return new;
  end if;
  if tg_op='DELETE' and old.ended_at is null and old.deleted_at is null then
   update public.foos_tournaments set doc=jsonb_set(doc,'{revision}',to_jsonb((doc->>'revision')::int+1)) where id=(old.tournament->>'id')::uuid;
  elsif tg_op='DELETE' or old.deleted_at is not null or new.deleted_at is not null or (current_setting('foos.tournament_write',true) is distinct from old.id::text
    and (new.ended_at is distinct from old.ended_at or new.tournament is distinct from old.tournament or
    (new.revision<>old.revision and new.paused_at is not distinct from old.paused_at))) then raise exception 'Use the tournament bracket to manage this game';end if;
 end if;
 if tg_op='DELETE' then return old;end if;return new;
end;$$;

create function public.foos_tournament_delete(p_id uuid,p_expected_revision integer)
returns void language plpgsql security definer set search_path='' as $$
declare v_doc jsonb; v_deleted timestamptz:=clock_timestamp();
begin
 select doc into v_doc from public.foos_tournaments where id=p_id for update;
 if v_doc is null or v_doc->>'deleted_at' is not null or (v_doc->>'revision')::int is distinct from p_expected_revision then
  raise exception 'Tournament changed. Refresh and try again.';
 end if;
 perform id from public.foos_games where tournament->>'id'=p_id::text order by id for update;
 update public.foos_tournaments set doc=v_doc || jsonb_build_object('cancelled',true,'deleted_at',v_deleted,'revision',p_expected_revision+1) where id=p_id;
 perform set_config('foos.tournament_delete',p_id::text,true);
 update public.foos_games set deleted_at=v_deleted,revision=revision+1 where tournament->>'id'=p_id::text and deleted_at is null;
 perform set_config('foos.tournament_delete','',true);
end;$$;
revoke all on function public.foos_tournament_delete(uuid,integer) from public;
grant execute on function public.foos_tournament_delete(uuid,integer) to anon,authenticated,service_role;
notify pgrst,'reload schema';
