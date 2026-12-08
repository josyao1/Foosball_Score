-- Disposable database only. Exercise the same RPC used by the finished game dialog.
begin;
do $$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); tid uuid:=gen_random_uuid();
 gid uuid:=gen_random_uuid(); rid uuid; lineup jsonb; rev int; linked jsonb;
begin
 insert into public.foos_players(id,name) values(a,'Attach A'),(b,'Attach B');
 rid:=(public.foos_create_team_rivalry(array[a],array[b])->>'id')::uuid;
 lineup:=jsonb_build_object('a',jsonb_build_object('defense',a,'attack',a),'b',jsonb_build_object('defense',b,'attack',b));
 perform public.foos_tournament_update(jsonb_build_object('id',tid,'revision',0,'created','2026-01-01',
   'name','Attachment test','best',1,'double',true,'rounds','{}'::jsonb,'forfeits','{}'::jsonb,
   'entries',jsonb_build_array(jsonb_build_object('id',b,'penalty',0),jsonb_build_object('id',a,'penalty',0))));
 rev:=public.foos_save_game_v3(gid,rid,'2026-01-02','2026-01-02T00:01:00Z',0,
   jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'actor_side','a','rung','goalie',
     'flags','[]'::jsonb,'elapsed_ms',1000,'occurred_at','2026-01-02T00:00:01Z','lineup',lineup)),lineup,false);
 begin
   perform public.foos_attach_tournament_game(gid,rev,tid,1,'G1-0');
   raise exception 'Accepted a future round';
 exception when others then if sqlerrm not like 'No matching open series%' then raise;end if;end;
 perform public.foos_attach_tournament_game(gid,rev,tid,1,'W1-0');
 select tournament into linked from public.foos_games where id=gid and revision=rev+1;
 if linked is distinct from jsonb_build_object('id',tid,'match','W1-0','number',1,'a',a,'b',b,'start','{"a":0,"b":0}'::jsonb)
   or (select count(*) from public.foos_goals where game_id=gid)<>1
   or exists(select from public.foos_slack_outbox where game_id=gid) then raise exception 'Incorrect attachment';end if;
 begin
   perform public.foos_attach_tournament_game(gid,rev+1,tid,2,'G1-0');
   raise exception 'Accepted duplicate';
 exception when others then if sqlerrm not like 'Game unavailable%' then raise;end if;end;
end;$$;
rollback;
