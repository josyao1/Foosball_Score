-- Shared presentation choices follow the existing public league editor model.
-- Only the ten seeded records can be read/updated; no client insert/delete.
begin;
create table public.foos_record_choices (
 id text primary key check (id in ('dunks','banks','ownGoals','rung','run','comeback','leadChanges','triple','matchPoints','specials')),
 revision integer not null default 0 check (revision >= 0),
 game_id uuid references public.foos_games(id) on delete set null,
 record_value bigint check (record_value >= 0),
 check (game_id is null or record_value is not null)
);
insert into public.foos_record_choices(id)
select unnest(array['dunks','banks','ownGoals','rung','run','comeback','leadChanges','triple','matchPoints','specials']);
alter table public.foos_record_choices enable row level security;
revoke all on public.foos_record_choices from public,anon,authenticated;
grant select on public.foos_record_choices to anon,authenticated;
grant update(revision,game_id,record_value) on public.foos_record_choices to anon,authenticated;
create policy foos_record_choices_read on public.foos_record_choices for select to anon,authenticated using (true);
create policy foos_record_choices_edit on public.foos_record_choices for update to anon,authenticated using (true) with check (true);
create index foos_record_choices_game on public.foos_record_choices(game_id);
commit;
