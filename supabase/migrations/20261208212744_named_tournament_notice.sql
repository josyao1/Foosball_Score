-- Older open scoreboards still submit the original prefix. Use the locked draw's name.
create or replace function foos_private.named_notice(title text, notice text)
returns text language plpgsql immutable set search_path='' as $$
declare prefix text:=btrim(title)||': ';
begin
 if starts_with(notice,prefix) then return notice; end if;
 if starts_with(notice,'TOURNAMENT GAME: ') then
   return prefix||substr(notice,length('TOURNAMENT GAME: ')+1);
 end if;
 raise exception 'Missing tournament summary';
end;$$;
revoke all on function foos_private.named_notice(text,text) from public;

CREATE OR REPLACE FUNCTION public.foos_tournament_game(p_game jsonb, p_version integer, p_notify boolean)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k jsonb:=p_game->'tournament';tid uuid:=(k->>'id')::uuid;gid uuid:=(p_game->>'id')::uuid;
 rid uuid:=(p_game->>'rivalry_id')::uuid;d jsonb;oldgame public.foos_games%rowtype;rev int;delta int;sa int;sb int;
begin
 select doc into d from public.foos_tournaments where id=tid for update;
 if d is null or (d->>'revision')::int is distinct from p_version or (d->>'cancelled')::boolean or (d->'forfeits') ? (k->>'match') then raise exception 'Bracket changed. Refresh and try again.';end if;
 select * into oldgame from public.foos_games where id=gid for update;
 if found and (oldgame.tournament-'notice' is distinct from k-'notice' or oldgame.rivalry_id<>rid or (oldgame.ended_at is not null and p_game->>'ended_at' is null)) then raise exception 'Game link is fixed';end if;
 if (select count(*) from public.foos_rivalry_members where rivalry_id=rid)<>2 or
 (select count(*) from public.foos_rivalry_members where rivalry_id=rid and player_id::text=k->>side::text)<>2 then raise exception 'Wrong singles rivalry';end if;
 select (x->>'penalty')::int-(y->>'penalty')::int into delta from jsonb_array_elements(d->'entries') x cross join jsonb_array_elements(d->'entries') y where x->>'id'=k->>'a' and y->>'id'=k->>'b';
 if delta is null or k->'start' is distinct from jsonb_build_object('a',greatest(0,-delta),'b',greatest(0,delta)) then raise exception 'Wrong starting score';end if;
 if oldgame.id is null and (nullif(k->>'match','') is null or (k->>'number')::int is distinct from
 (select count(*)+1 from public.foos_games where tournament->>'id'=tid::text and tournament->>'match'=k->>'match' and ended_at is not null)) then raise exception 'Wrong game number';end if;
 if p_game->>'ended_at' is not null then
  select count(*) filter(where a),count(*) filter(where not a) into sa,sb from
   (select (g->>'actor_side'='a')<>(g->'flags' ? 'own_goal') a from jsonb_array_elements(p_game->'goals') g) q;
  if sa-sb=delta then raise exception 'Tournament games cannot end tied';end if;
  if p_notify and oldgame.ended_at is null then
   k:=jsonb_set(k,'{notice}',to_jsonb(foos_private.named_notice(d->>'name',k->>'notice')));
   perform set_config('foos.tournament_notice',k->>'notice',true);
  end if;
 end if;
 perform set_config('foos.tournament_write',gid::text,true);
 rev:=public.foos_save_game_v3(gid,rid,(p_game->>'started_at')::timestamptz,(p_game->>'ended_at')::timestamptz,(p_game->>'revision')::int,p_game->'goals',p_game->'lineup',coalesce(p_notify,false));
 update public.foos_games set tournament=k where id=gid;
 update public.foos_tournaments set doc=jsonb_set(doc,'{revision}',to_jsonb(p_version+1)) where id=tid;
 perform set_config('foos.tournament_notice','',true);
 perform set_config('foos.tournament_write','',true);
 return rev;
end;$function$
;
