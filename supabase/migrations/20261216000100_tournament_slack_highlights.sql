begin;

-- New scoreboards put the locked draw's name on the round line. Keep accepting
-- both original formats for games being scored in older tabs.
create or replace function foos_private.named_notice(title text, notice text)
returns text language plpgsql immutable set search_path='' as $$
declare prefix text:=btrim(title)||': ';
begin
 if starts_with(split_part(notice,E'\n',2),'🏆 '||btrim(title)||' · ') then return notice; end if;
 if starts_with(notice,prefix) then return notice; end if;
 if starts_with(notice,'TOURNAMENT GAME: ') then
   return prefix||substr(notice,length('TOURNAMENT GAME: ')+1);
 end if;
 raise exception 'Missing tournament summary';
end;$$;

create or replace function foos_private.tournament_message() returns trigger
language plpgsql set search_path='' as $$
declare msg text:=current_setting('foos.tournament_notice',true);
begin
 if nullif(msg,'') is not null then
  new.payload:=jsonb_set(new.payload,'{message}',to_jsonb(replace(replace(msg,'<','&lt;'),'>','&gt;')));
  -- The ordinary snapshot trigger runs first. Keep that original snapshot so
  -- the worker can rank this finish once, before any external delivery.
  if starts_with(split_part(msg,E'\n',2),'🏆 ')
     and new.story_snapshot is not null
     and coalesce(new.story_snapshot#>'{game,tournament,start}','{"a":0,"b":0}'::jsonb)='{"a":0,"b":0}'::jsonb
     and strpos(msg,E'\nHandicap · ')=0 then
   new.story_snapshot:=new.story_snapshot||'{"tournamentNotice":true}'::jsonb;
  else
   new.story_prepared:=true;
   new.story_snapshot:=null;
  end if;
 end if;
 return new;
end;$$;

commit;
