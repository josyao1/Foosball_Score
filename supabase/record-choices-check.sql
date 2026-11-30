-- Isolated transaction: no games or notification queues are touched.
begin;
set local role anon;
do $$
declare affected integer;
begin
 if (select count(*) from public.foos_record_choices) <> 10 then raise exception 'Missing record rows'; end if;
 update public.foos_record_choices set revision=1,game_id=null,record_value=null where id='dunks' and revision=0;
 get diagnostics affected=row_count;
 if affected<>1 then raise exception 'Save failed'; end if;
 update public.foos_record_choices set revision=2 where id='dunks' and revision=0;
 get diagnostics affected=row_count;
 if affected<>0 then raise exception 'Stale write succeeded'; end if;
 begin
  insert into public.foos_record_choices(id) values('unknown');
  raise exception 'Insert allowed';
 exception when insufficient_privilege then null; end;
 begin
  delete from public.foos_record_choices where id='dunks';
  raise exception 'Delete allowed';
 exception when insufficient_privilege then null; end;
 begin
  update public.foos_record_choices set id='banks' where id='dunks';
  raise exception 'Identity edit allowed';
 exception when insufficient_privilege then null; end;
 begin
  update public.foos_record_choices set record_value=-1 where id='dunks';
  raise exception 'Negative value accepted';
 exception when check_violation then null; end;
end $$;
rollback;
