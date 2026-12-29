-- Share the Divisions board across seasons using the existing forum.
alter table public.foos_forum_posts drop constraint foos_forum_posts_topic_check,
  add constraint foos_forum_posts_topic_check check (topic in ('Discussion','Film study','Strategy','Highlights','Divisions'));

-- Keep the existing tournament protections except for an explicit rollback of
-- the most recent playoff score through foos_delete_game (revision checked).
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
  if old.tournament->>'id'='98f44891-e133-42c4-b545-91f69d15fc86'
     and tg_op='UPDATE' and old.deleted_at is null and old.ended_at is not null
     and new.deleted_at is not null and new.revision=old.revision+1
     and (to_jsonb(new)-'deleted_at'-'revision')=(to_jsonb(old)-'deleted_at'-'revision') then
   -- Scoring locks the draw first. Fail fast if a scorer is advancing it.
   perform 1 from public.foos_tournaments where id=(old.tournament->>'id')::uuid for update nowait;
   if not found or clock_timestamp() >= timestamptz '2027-01-01 00:00:00-08'
      or exists(select from public.foos_games g where g.tournament->>'id'=old.tournament->>'id'
       and g.deleted_at is null and (g.tournament->>'number')::int>(old.tournament->>'number')::int)
   then raise exception 'Only the latest playoff game can be deleted before January 1.'; end if;
   update public.foos_tournaments set doc=jsonb_set(doc,'{revision}',to_jsonb((doc->>'revision')::int+1))
    where id=(old.tournament->>'id')::uuid;
   -- Free the game number for replay. Backlog restoration is a normal single.
   new.tournament:=null;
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
