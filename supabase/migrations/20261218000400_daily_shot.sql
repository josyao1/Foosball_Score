-- The daily challenge is independent of league sync, games, ratings and Slack.
-- One immutable finish per selected player, with no per-kick writes.
begin;
create table public.foos_daily_shot_results (
  day date not null,
  player_id uuid not null references public.foos_players(id),
  goal boolean not null,
  used smallint not null check (used between 1 and 5),
  kicks integer not null,
  own smallint not null check (own between 0 and 3),
  passes integer not null check (passes >= 0),
  primary key (day, player_id),
  -- A final own goal may use up the last possession without the extra penalty.
  check (kicks - passes >= greatest(own, used - own)),
  check (case when goal then used > 2 * own else used = 5 and passes = 0 end)
);
create index foos_daily_shot_player on public.foos_daily_shot_results(player_id);
alter table public.foos_daily_shot_results enable row level security;
revoke all on public.foos_daily_shot_results from public, anon, authenticated;
grant select, insert on public.foos_daily_shot_results to anon, authenticated;
create policy foos_daily_shot_read on public.foos_daily_shot_results
  for select to anon, authenticated
  using (day = (statement_timestamp() at time zone 'America/Los_Angeles')::date);
create policy foos_daily_shot_finish on public.foos_daily_shot_results
  for insert to anon, authenticated with check (
    day = (statement_timestamp() at time zone 'America/Los_Angeles')::date
    and exists (select from public.foos_players p where p.id = player_id and lower(btrim(p.name)) <> 'emos')
  );

-- Keep lookup and save in one round trip. The first accepted result wins ties
-- between simultaneous submissions, even if another browser reports a better score.
create function public.foos_daily_shot_board(
  p_day date, p_player uuid default null, p_goal boolean default null,
  p_used integer default null, p_kicks integer default null, p_own integer default null, p_passes integer default null
) returns table ("playerId" uuid, goal boolean, used smallint, kicks integer, own smallint, passes integer)
language plpgsql security invoker set search_path = '' as $$
begin
  if p_day is distinct from (statement_timestamp() at time zone 'America/Los_Angeles')::date then
    raise exception 'A new Daily Shot is available. Refresh to play.';
  end if;
  if p_player is not null then
    insert into public.foos_daily_shot_results(day, player_id, goal, used, kicks, own, passes)
    values (p_day, p_player, p_goal, p_used, p_kicks, p_own, p_passes)
    on conflict (day, player_id) do nothing;
  end if;
  return query select r.player_id, r.goal, r.used, r.kicks, r.own, r.passes
    from public.foos_daily_shot_results r where r.day = p_day;
end;
$$;
revoke all on function public.foos_daily_shot_board(date, uuid, boolean, integer, integer, integer, integer) from public;
grant execute on function public.foos_daily_shot_board(date, uuid, boolean, integer, integer, integer, integer) to anon, authenticated;
commit;
