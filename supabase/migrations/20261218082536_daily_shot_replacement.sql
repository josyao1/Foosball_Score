-- Preserve the first table's finishes. Clients still running the original
-- build omit p_replacement and remain on their own board.
begin;
alter table public.foos_daily_shot_results
  add column replacement boolean not null default false,
  add constraint foos_daily_shot_replacement_day check (not replacement or day = date '2026-12-18'),
  drop constraint foos_daily_shot_results_pkey,
  add primary key (day, replacement, player_id);

drop function public.foos_daily_shot_board(date, uuid, boolean, integer, integer, integer, integer);
create function public.foos_daily_shot_board(
  p_day date, p_player uuid default null, p_goal boolean default null,
  p_used integer default null, p_kicks integer default null, p_own integer default null, p_passes integer default null, p_replacement boolean default false
) returns table ("playerId" uuid, goal boolean, used smallint, kicks integer, own smallint, passes integer)
language plpgsql security invoker set search_path = '' as $$
begin
  if p_day is distinct from (statement_timestamp() at time zone 'America/Los_Angeles')::date then
    raise exception 'A new Daily Shot is available. Refresh to play.';
  end if;
  if p_player is not null then
    insert into public.foos_daily_shot_results(day, player_id, goal, used, kicks, own, passes, replacement)
    values (p_day, p_player, p_goal, p_used, p_kicks, p_own, p_passes, p_replacement)
    on conflict (day, replacement, player_id) do nothing;
  end if;
  return query select r.player_id, r.goal, r.used, r.kicks, r.own, r.passes
    from public.foos_daily_shot_results r where r.day = p_day and r.replacement = p_replacement;
end;
$$;
revoke all on function public.foos_daily_shot_board(date, uuid, boolean, integer, integer, integer, integer, boolean)
  from public;
grant execute on function public.foos_daily_shot_board(date, uuid, boolean, integer, integer, integer, integer, boolean)
  to anon, authenticated;
commit;
