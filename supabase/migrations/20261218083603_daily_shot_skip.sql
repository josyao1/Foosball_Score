begin;
-- One append-only record per confirmed skip. The total advances the calendar
-- rotation permanently, while the real Pacific day still governs submissions.
create table public.foos_daily_shot_skips (
  skips integer primary key check (skips > 0),
  day date not null
);
alter table public.foos_daily_shot_skips enable row level security;
revoke all on public.foos_daily_shot_skips from public, anon, authenticated;
grant select, insert on public.foos_daily_shot_skips to anon, authenticated;
create policy foos_shot_skip_read on public.foos_daily_shot_skips for select to anon, authenticated using (true);
create policy foos_shot_skip_next on public.foos_daily_shot_skips for insert to anon, authenticated with check (
  day = (statement_timestamp() at time zone 'America/Los_Angeles')::date
  and skips = (select coalesce(max(s.skips), 0) + 1 from public.foos_daily_shot_skips s)
);

alter table public.foos_daily_shot_results
  add column skips integer not null default 0,
  drop constraint foos_daily_shot_results_pkey,
  add primary key (day, skips, replacement, player_id);
create policy foos_shot_active_table on public.foos_daily_shot_results as restrictive
  for insert to anon, authenticated with check (
    skips = (select coalesce(max(s.skips), 0) from public.foos_daily_shot_skips s)
  );

-- Old tabs can only play their original table. Their scores never enter a later board.
create or replace function public.foos_daily_shot_board(
  p_day date, p_player uuid default null, p_goal boolean default null,
  p_used integer default null, p_kicks integer default null, p_own integer default null,
  p_passes integer default null, p_replacement boolean default false
) returns table ("playerId" uuid, goal boolean, used smallint, kicks integer, own smallint, passes integer)
language plpgsql security invoker set search_path = '' as $$
begin
  if p_day is distinct from (statement_timestamp() at time zone 'America/Los_Angeles')::date
    or exists (select from public.foos_daily_shot_skips) then
    raise exception 'A new Daily Shot is available. Refresh to play.';
  end if;
  if p_player is not null then
    insert into public.foos_daily_shot_results(day, player_id, goal, used, kicks, own, passes, replacement)
    values (p_day, p_player, p_goal, p_used, p_kicks, p_own, p_passes, p_replacement)
    on conflict do nothing;
  end if;
  return query select r.player_id, r.goal, r.used, r.kicks, r.own, r.passes
    from public.foos_daily_shot_results r where r.day = p_day and r.replacement = p_replacement and r.skips = 0;
end;
$$;

-- Reads, saves and skips each take one request. A stale finish receives the new
-- table without submitting anything. A stale confirmation cannot skip twice.
create function public.foos_daily_shot_current(
  p_day date, p_expected integer default null, p_skip boolean default false,
  p_player uuid default null, p_goal boolean default null, p_used integer default null,
  p_kicks integer default null, p_own integer default null, p_passes integer default null
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  current_skips integer;
  is_replacement boolean;
begin
  if p_day is distinct from (statement_timestamp() at time zone 'America/Los_Angeles')::date then
    raise exception 'A new Daily Shot is available. Refresh to play.';
  end if;
  select coalesce(max(s.skips), 0) into current_skips from public.foos_daily_shot_skips s;
  if p_skip and p_expected = current_skips then
    insert into public.foos_daily_shot_skips(skips, day) values (current_skips + 1, p_day)
      on conflict do nothing;
    select max(s.skips) into current_skips from public.foos_daily_shot_skips s;
  end if;
  is_replacement := p_day = date '2026-12-18' and current_skips = 0;
  if not p_skip and p_player is not null and p_expected = current_skips then
    insert into public.foos_daily_shot_results(day, player_id, goal, used, kicks, own, passes, replacement, skips)
    values (p_day, p_player, p_goal, p_used, p_kicks, p_own, p_passes, is_replacement, current_skips)
    on conflict do nothing;
  end if;
  return jsonb_build_object('skips', current_skips, 'rows', coalesce((
    select jsonb_agg(jsonb_build_object('playerId', r.player_id, 'goal', r.goal, 'used', r.used,
      'kicks', r.kicks, 'own', r.own, 'passes', r.passes))
    from public.foos_daily_shot_results r
    where r.day = p_day and r.skips = current_skips and r.replacement = is_replacement
  ), '[]'::jsonb));
end;
$$;
revoke all on function public.foos_daily_shot_current(date, integer, boolean, uuid, boolean, integer, integer, integer, integer) from public;
grant execute on function public.foos_daily_shot_current(date, integer, boolean, uuid, boolean, integer, integer, integer, integer) to anon, authenticated;
commit;
