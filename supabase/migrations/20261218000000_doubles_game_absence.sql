CREATE OR REPLACE FUNCTION public.foos_tournament_game(p_game jsonb, p_version integer, p_notify boolean)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k jsonb:=p_game->'tournament';tid uuid:=(k->>'id')::uuid;gid uuid:=(p_game->>'id')::uuid;
 rid uuid:=(p_game->>'rivalry_id')::uuid;d jsonb;oldgame public.foos_games%rowtype;rev int;delta int;sa int;sb int;
 absent text:=k->>'out'; team_a text:=k->>'a'; team_b text:=k->>'b'; results jsonb; slot jsonb;
begin
 select doc into d from public.foos_tournaments where id=tid for update;
 if d is null or (d->>'revision')::int is distinct from p_version or (d->>'cancelled')::boolean or (d->'forfeits') ? (k->>'match') then raise exception 'Bracket changed. Refresh and try again.';end if;
 select * into oldgame from public.foos_games where id=gid for update;
 if found and (oldgame.tournament-'notice' is distinct from k-'notice' or oldgame.rivalry_id<>rid or (oldgame.ended_at is not null and p_game->>'ended_at' is null)) then raise exception 'Game link is fixed';end if;
 -- Preserve the original seeded sides. Verify the actual rivalry after taking
 -- exactly one player off the table. The existing link lock also freezes "out".
 if k ? 'out' then
  if (d->>'doubles')::boolean is not true or jsonb_typeof(k->'out') is distinct from 'string'
     or d->>'deleted_at' is not null or team_a=team_b
     or (absent = any(string_to_array(team_a||'+'||team_b,'+'))) is not true
  then raise exception 'Invalid doubles absence'; end if;
  team_a:=array_to_string(array_remove(string_to_array(team_a,'+'),absent),'+');
  team_b:=array_to_string(array_remove(string_to_array(team_b,'+'),absent),'+');
  if oldgame.id is null then
   -- Verify the destination once at kickoff while the draw is locked.
   select coalesce(jsonb_object_agg(mid,outcomes),'{}') into results from (
     select x.tournament->>'match' mid,jsonb_agg(case when x.ended_at is null then '?'
       when margin+(x.tournament#>>'{start,a}')::int-(x.tournament#>>'{start,b}')::int>0
       then x.tournament->>'a' else x.tournament->>'b' end) outcomes
     from public.foos_games x cross join lateral (
       select coalesce(sum(case when (actor_side='a')<>(to_jsonb(flags)?'own_goal') then 1 else -1 end),0) margin
       from public.foos_goals where game_id=x.id
     ) scores where x.tournament->>'id'=tid::text and x.deleted_at is null group by 1
   ) series;
   slot:=foos_private.draw_slots(d,results)->(k->>'match');
   if (slot->>'open')::boolean is not true or (slot->'number') is distinct from (k->'number')
     or ((slot->>'a'=k->>'a' and slot->>'b'=k->>'b') or
         (slot->>'a'=k->>'b' and slot->>'b'=k->>'a')) is not true
   then raise exception 'No matching open doubles series'; end if;
  end if;
 end if;
 if foos_private.side_key(rid,'a') is distinct from team_a
    or foos_private.side_key(rid,'b') is distinct from team_b
    or team_a=team_b then raise exception 'Wrong tournament rivalry';end if;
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
