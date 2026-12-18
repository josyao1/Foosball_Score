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
end;
$$;
rollback;
