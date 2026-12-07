-- Run only against isolated fixtures. Every fixture is rolled back.
begin;
insert into public.foos_rivalries(id,player_a,player_b) values ('10000000-0000-0000-0000-000000000001','comment tester a','comment tester b');
insert into public.foos_games(id,rivalry_id,started_at,revision) values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',now()-interval '2 minutes',1);
update public.foos_games set started_at='2026-12-06T10:00:00Z',paused_at='2026-12-06T10:02:00Z',paused_ms=10000 where id='20000000-0000-0000-0000-000000000001';
insert into public.foos_goals(id,game_id,actor_side,rung,flags,elapsed_ms,occurred_at)
values ('40000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','a','goalie',array['own_goal'],5000,'2026-12-06T10:00:05Z');
set local role anon;
do $$ declare p uuid; input jsonb; row jsonb; failed boolean; begin
 select id into p from public.foos_players where name='comment tester a';
 input:=jsonb_build_object('id','30000000-0000-0000-0000-000000000001','gameId','20000000-0000-0000-0000-000000000001','authorPlayerId',p,'body','<b>hello</b>','replyToId',null);
 row:=public.foos_send_comment(repeat('a',64),input);
 assert row->>'body'='<b>hello</b>';
 assert (row->'context'->>'scoreA')::int=0 and (row->'context'->>'scoreB')::int=1,'Own goal credits the other side';
 assert (row->'context'->>'elapsedMs')::int=110000,'Pause time is frozen and deducted';
 assert row->'context'->>'lastGoalId'='40000000-0000-0000-0000-000000000001';
 assert (row->>'revision')::int=1;
 assert public.foos_send_comment(repeat('a',64),input)=row,'Retry must return one row';
 failed:=false;begin perform public.foos_change_comment(repeat('b',64),(row->>'id')::uuid,1,'stolen');exception when others then failed:=true;end;assert failed,'Other browser must not edit';
 failed:=false;begin perform public.foos_send_comment(repeat('a',64),input||'{"body":"changed request"}');exception when others then failed:=true;end;assert failed,'Different payload cannot reuse ID';
 row:=public.foos_change_comment(repeat('a',64),(row->>'id')::uuid,1,'edited');assert (row->>'revision')::int=2;
 failed:=false;begin perform public.foos_change_comment(repeat('a',64),(row->>'id')::uuid,1,'stale');exception when others then failed:=true;end;assert failed;
 row:=public.foos_change_comment(repeat('a',64),(row->>'id')::uuid,2,null);assert row->>'body' is null;assert row->>'deletedAt' is not null;
 assert jsonb_array_length(public.foos_comment_changes('20000000-0000-0000-0000-000000000001',0)->'items')=1;
 assert (public.foos_comment_changes('20000000-0000-0000-0000-000000000001',0)->>'nextSequence')::int=3;
 failed:=false;begin update public.foos_game_comments set body='bypass';exception when insufficient_privilege then failed:=true;end;assert failed,'Direct writes denied';
 failed:=false;begin perform public.foos_send_comment(repeat('c',64),input||jsonb_build_object('id',gen_random_uuid(),'replyToId',gen_random_uuid()));exception when others then failed:=true;end;assert failed,'Foreign reply denied';
 failed:=false;begin perform public.foos_send_comment(repeat('c',64),input||jsonb_build_object('id',gen_random_uuid(),'body',repeat('😀',501)));exception when others then failed:=true;end;assert failed,'Code-point limit';
 perform public.foos_send_comment(repeat('c',64),input||jsonb_build_object('id',gen_random_uuid(),'body',repeat('😀',500)));
 failed:=false;begin perform public.foos_send_comment(repeat('c',64),input||jsonb_build_object('id',gen_random_uuid(),'body','too soon'));exception when others then failed:=true;end;assert failed,'Burst rate limit';
end $$;
reset role;
do $$ begin assert (select revision=1 from public.foos_games where id='20000000-0000-0000-0000-000000000001'),'Comments do not increment score revision';end $$;
update public.foos_games set deleted_at=now() where id='20000000-0000-0000-0000-000000000001';
set local role anon;
do $$ declare failed boolean:=false;begin
 assert (select count(*)=0 from public.foos_game_comments),'Archived comments hidden by RLS';
 begin perform public.foos_load_comments('20000000-0000-0000-0000-000000000001',null);exception when others then failed:=true;end;assert failed;
end $$;
reset role;
update public.foos_games set deleted_at=null where id='20000000-0000-0000-0000-000000000001';
set local role anon;
do $$ begin assert jsonb_array_length(public.foos_load_comments('20000000-0000-0000-0000-000000000001',null)->'items')=2,'Restore retains thread';end $$;
reset role;
delete from public.foos_games where id='20000000-0000-0000-0000-000000000001';
do $$ begin assert (select count(*)=0 from public.foos_game_comments),'Purge cascades';end $$;
rollback;
