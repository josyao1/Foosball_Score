-- Run only against a disposable database. No delivery worker is needed.
begin;
update public.foos_slack_settings set notifications_enabled=true,activation_timestamp='2020-01-01',test_game_id=null;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); tid uuid:=gen_random_uuid(); rid uuid;
 g jsonb;k jsonb;d jsonb;l jsonb;goals jsonb;v int:=1;rev int;gid uuid;msg text:='TOURNAMENT GAME: B 3–0 A';
begin
 insert into public.foos_players(id,name) values(a,'Cup A'),(b,'Cup B');
 rid:=(public.foos_create_team_rivalry(array[a],array[b])->>'id')::uuid;
 l:=jsonb_build_object('a',jsonb_build_object('defense',a,'attack',a),'b',jsonb_build_object('defense',b,'attack',b));
 d:=jsonb_build_object('id',tid,'revision',0,'name','Test','best',3,'forfeits','{}'::jsonb,'entries',jsonb_build_array(jsonb_build_object('id',a,'penalty',2),jsonb_build_object('id',b,'penalty',0)));
 perform public.foos_tournament_update(d);
 for i in 1..2 loop
  gid:=gen_random_uuid();
  k:=jsonb_build_object('id',tid,'match','W1-0','number',i,'a',a,'b',b,'start','{"a":0,"b":2}'::jsonb);
  g:=jsonb_build_object('id',gid,'revision',0,'rivalry_id',rid,'started_at','2026-01-01','lineup',l,'goals','[]'::jsonb,'tournament',k);
  rev:=public.foos_tournament_game(g,v,false);
  begin
   perform public.foos_tournament_game(g,v,false);raise exception 'Duplicate accepted';
  exception when others then if sqlerrm not like 'Bracket changed%' then raise;end if;end;
  goals:=jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'actor_side','b','rung','goalie','flags','[]'::jsonb,'elapsed_ms',1000,'occurred_at','2026-01-01T00:00:01Z','lineup',l));
  g:=g||jsonb_build_object('revision',rev,'goals',goals,'ended_at','2026-01-01T00:00:02Z','tournament',k||jsonb_build_object('notice',msg));
  perform public.foos_tournament_game(g,v+1,i=1);
  v:=v+2;
  if (exists(select from public.foos_slack_outbox where game_id=gid))<>(i=1) then raise exception 'Slack opt-out failed';end if;
  if i=1 and not exists(select from public.foos_slack_outbox where game_id=gid and story_prepared and story_snapshot is null and payload->>'message'='Test: B 3–0 A') then raise exception 'Wrong message';end if;
 end loop;
 if not (public.foos_sync_state()->'catalog'->'tournaments' @> jsonb_build_array(jsonb_build_object('id',tid))) then raise exception 'Missing tournament';end if;
end;$$;
rollback;
