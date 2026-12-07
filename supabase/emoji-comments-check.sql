-- Run after both comments migrations against an isolated database. All data rolls back.
begin;
insert into public.foos_players(id,name) values('00000000-0000-4000-8000-000000000001','Emoji test');
insert into public.foos_rivalries(id) values('00000000-0000-4000-8000-000000000002');
insert into public.foos_games(id,rivalry_id,started_at) values('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002',clock_timestamp());
do $$ declare payload jsonb; a jsonb;b jsonb;failed boolean; begin
 payload:=jsonb_build_object('id','00000000-0000-4000-8000-000000000004','gameId','00000000-0000-4000-8000-000000000003','authorPlayerId','00000000-0000-4000-8000-000000000001','body','spoofed','kind','emoji','emojiId','max-shell');
 a:=public.foos_send_comment(repeat('a',64),payload);
 assert a->>'body'=':max-shell:' and a->>'emojiId'='max-shell' and a->>'kind'='emoji','canonical payload';
 b:=public.foos_send_comment(repeat('a',64),payload);
 assert a=b,'idempotent retry';
 failed:=false;begin perform public.foos_send_comment(repeat('a',64),payload||jsonb_build_object('id','00000000-0000-4000-8000-000000000005','emojiId','https://bad'));exception when others then failed:=true;end;assert failed,'reject arbitrary IDs';
 failed:=false;begin perform public.foos_send_comment(repeat('a',64),payload||jsonb_build_object('id','00000000-0000-4000-8000-000000000005','kind','text','body','too fast'));exception when others then failed:=true;end;assert failed,'shared cooldown';
 failed:=false;begin perform public.foos_change_comment(repeat('a',64),(a->>'id')::uuid,1,'edited');exception when others then failed:=true;end;assert failed,'reject emoji edits';
 failed:=false;begin perform public.foos_change_comment(repeat('b',64),(a->>'id')::uuid,1,null);exception when others then failed:=true;end;assert failed,'ownership enforced';
 update public.foos_comment_emojis set enabled=false where id='max-shell';
 assert public.foos_send_comment(repeat('a',64),payload)=a,'disabled retry remains idempotent';
 failed:=false;begin perform public.foos_send_comment(repeat('b',64),payload||jsonb_build_object('id','00000000-0000-4000-8000-000000000005'));exception when others then failed:=true;end;assert failed,'disabled new sends rejected';
 b:=public.foos_change_comment(repeat('a',64),(a->>'id')::uuid,1,null);
 assert b->>'body' is null and b->>'emojiId' is null and b->>'deletedAt' is not null,'tombstone';
 b:=public.foos_send_comment(repeat('b',64),payload||jsonb_build_object('id','00000000-0000-4000-8000-000000000005','kind','text','body','plain text'));
 assert b->>'kind'='text' and b->>'emojiId' is null and b->>'body'='plain text','old text compatibility';
 assert public.foos_load_comments('00000000-0000-4000-8000-000000000003')->>'serverNow' is not null,'server clock';
 assert public.foos_comment_changes('00000000-0000-4000-8000-000000000003',0)->>'serverNow' is not null,'change clock';
end $$;
set local role anon;
do $$ declare failed boolean;begin
 assert (select count(*) from public.foos_comment_emojis)=7,'catalog readable';
 failed:=false;begin update public.foos_comment_emojis set enabled=false;exception when insufficient_privilege then failed:=true;end;assert failed,'catalog protected';
 failed:=false;begin delete from public.foos_game_comments;exception when insufficient_privilege then failed:=true;end;assert failed,'comments protected';
end $$;
rollback;
