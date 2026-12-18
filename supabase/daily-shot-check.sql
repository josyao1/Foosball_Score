-- Disposable database only. No games or goals are needed for this check.
begin;
insert into public.foos_players (id,name) values
 ('00000000-0000-0000-0000-000000000001','Daily Shot A'),
 ('00000000-0000-0000-0000-000000000002','Daily Shot B'),
 ('00000000-0000-0000-0000-000000000003','Emos');
set local role anon;
do $$
declare
  today date := (statement_timestamp() at time zone 'America/Los_Angeles')::date;
  a uuid := '00000000-0000-0000-0000-000000000001';
  b uuid := '00000000-0000-0000-0000-000000000002';
  reserved uuid := '00000000-0000-0000-0000-000000000003';
  submitted record;
  board jsonb;
begin
  select * into strict submitted from public.foos_daily_shot_board(today,a,true,5,4,2,1);
  if submitted."playerId" <> a or submitted.kicks <> 4 or submitted.passes <> 1 then raise exception 'Wrong result'; end if;
  select * into strict submitted from public.foos_daily_shot_board(today,a,true,1,1,0,0);
  if submitted.kicks <> 4 or submitted.passes <> 1 then raise exception 'Duplicate replaced first finish'; end if;
  if today = date '2026-12-18' then
    if exists(select from public.foos_daily_shot_board(today, p_replacement => true)) then
      raise exception 'Old result leaked onto replacement';
    end if;
    perform public.foos_daily_shot_board(today,a,true,1,1,0,0,true);
    select * into strict submitted from public.foos_daily_shot_board(today,a,true,2,2,0,0,true);
    if submitted.kicks <> 1 then raise exception 'Duplicate replaced new finish'; end if;
    select * into strict submitted from public.foos_daily_shot_board(today);
    if submitted.kicks <> 4 then raise exception 'Lost first table finish'; end if;
  end if;
  begin
    perform public.foos_daily_shot_board(today,b,false,3,3,0,0);
    raise exception 'Unfinished game accepted';
  exception when check_violation then null; end;
  begin
    perform public.foos_daily_shot_board(today,b,true,1,1,1,0);
    raise exception 'Impossible own-goal count accepted';
  exception when check_violation then null; end;
  begin
    perform public.foos_daily_shot_board(today,reserved,true,1,1,0,0);
    raise exception 'Reserved player accepted';
  exception when insufficient_privilege then null; end;
  begin
    perform public.foos_daily_shot_board(today-1,b,true,1,1,0,0);
    raise exception 'Wrong day accepted';
  exception when raise_exception then
    if sqlerrm <> 'A new Daily Shot is available. Refresh to play.' then raise; end if;
  end;
  begin
    insert into public.foos_daily_shot_results values(today+1,b,true,1,1,0,0);
    raise exception 'Future score accepted';
  exception when insufficient_privilege then null; end;
  begin
    perform public.foos_daily_shot_board(today,b,true,1,2,0,2);
    raise exception 'Impossible pass count accepted';
  exception when check_violation then null; end;
  perform public.foos_daily_shot_board(today,b,false,5,3,3,0);
  if (select count(*) from public.foos_daily_shot_board(today)) <> 2 then
    raise exception 'Missing finish';
  end if;
  begin
    update public.foos_daily_shot_results set kicks=5;
    raise exception 'Edits allowed';
  exception when insufficient_privilege then null; end;
  board := public.foos_daily_shot_current(today);
  if (board->>'skips')::integer <> 0 or jsonb_array_length(board->'rows') <>
    (case when today = date '2026-12-18' then 1 else 2 end) then raise exception 'Wrong initial board'; end if;
  board := public.foos_daily_shot_current(today,0,true);
  if board <> '{"skips":1,"rows":[]}'::jsonb then raise exception 'Skip failed'; end if;
  if public.foos_daily_shot_current(today,0,true) <> board then raise exception 'Duplicate skip'; end if;
  if public.foos_daily_shot_current(today,0,false,a,true,1,1,0,0) <> board then raise exception 'Stale finish'; end if;
  begin
    perform public.foos_daily_shot_board(today,b,true,1,1,0,0);
    raise exception 'Old client played new table';
  exception when raise_exception then
    if sqlerrm <> 'A new Daily Shot is available. Refresh to play.' then raise; end if;
  end;
  begin
    insert into public.foos_daily_shot_skips values (5,today);
    raise exception 'Jumped more than one table';
  exception when insufficient_privilege then null; end;
  board := public.foos_daily_shot_current(today,1,false,a,true,1,1,0,0);
  if jsonb_array_length(board->'rows') <> 1 then raise exception 'New score missing'; end if;
  if public.foos_daily_shot_current(today,1,false,a,false,5,5,0,0) <> board then raise exception 'Second finish replaced first'; end if;
  if public.foos_daily_shot_current(today,1,true) <> '{"skips":2,"rows":[]}'::jsonb then raise exception 'Second skip failed'; end if;
  if (select count(*) from public.foos_daily_shot_results where player_id=a and skips=0 and not replacement) <> 1
    then raise exception 'Previous finish lost'; end if;
end;
$$;
rollback;
