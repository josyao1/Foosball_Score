-- Exercise the notice trigger without queuing or delivering real messages.
begin;
create temporary table notice_test (
 payload jsonb default '{}', story_snapshot jsonb, story_prepared boolean default false
);
create trigger tournament_message before insert on notice_test
 for each row execute function foos_private.tournament_message();
do $$
declare
 msg text:=E'Chris 10–7 Brooks · 6:38\n🏆 Cup <1> · Losers R5\nChris advances to the losers final. Brooks is eliminated.';
 snapshot jsonb:='{"game":{"tournament":{"start":{"a":0,"b":0}}},"rivalry":{}}';
 job notice_test%rowtype;
begin
 begin
  perform foos_private.named_notice('Other cup',msg);
  raise exception 'Accepted wrong tournament';
 exception when others then
  if sqlerrm <> 'Missing tournament summary' then raise; end if;
 end;
 perform set_config('foos.tournament_notice',foos_private.named_notice('Cup <1>',msg),true);
 insert into notice_test(story_snapshot) values(snapshot) returning * into job;
 if job.payload->>'message' is distinct from replace(msg,'<1>','&lt;1&gt;') or job.story_prepared
    or job.story_snapshot is distinct from (snapshot||'{"tournamentNotice":true}'::jsonb)
 then raise exception 'Missing tournament highlight context'; end if;

 insert into notice_test(story_snapshot) values(jsonb_set(snapshot,'{game,tournament,start,a}','1')) returning * into job;
 if not job.story_prepared or job.story_snapshot is not null then raise exception 'Handicap included'; end if;
 perform set_config('foos.tournament_notice',foos_private.named_notice('Cup','TOURNAMENT GAME: A 1–0 B'),true);
 insert into notice_test(story_snapshot) values(snapshot) returning * into job;
 if job.payload->>'message' is distinct from 'Cup: A 1–0 B' or not job.story_prepared or job.story_snapshot is not null
 then raise exception 'Legacy notice changed'; end if;
 perform set_config('foos.tournament_notice','',true);
 insert into notice_test(story_snapshot) values(snapshot) returning * into job;
 if job.story_snapshot is distinct from snapshot or job.story_prepared or job.payload <> '{}'
 then raise exception 'Ordinary job changed'; end if;
end;$$;
rollback;
