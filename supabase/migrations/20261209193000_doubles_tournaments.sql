-- A solo keeps its player UUID. A pair uses both sorted UUIDs joined by +.
-- Order on the rods can change without changing the bracket identity.
create or replace function foos_private.side_key(rid uuid, which_side text)
returns text language sql stable set search_path='' as $$
  select string_agg(player_id::text,'+' order by player_id)
  from public.foos_rivalry_members where rivalry_id=rid and side::text=which_side
$$;

create or replace function foos_private.valid_entries(d jsonb)
returns boolean language sql stable set search_path='' as $$
  with config as (
    select case when coalesce((d->>'doubles')::boolean,false) then 2 else 1 end n
  ), entries as (
    select e,idx,n from jsonb_array_elements(d->'entries') with ordinality as x(e,idx),config
  ), roster as (
    select idx,p.id from entries
    cross join lateral jsonb_array_elements(coalesce(e->'members',jsonb_build_array(e))) m
    left join public.foos_players p on p.id::text=m->>'id'
  )
  select not exists (
    select from entries left join roster using(idx)
    group by idx,e,n
    having count(id)<>n or count(*)<>n
      or (e ? 'members')<>(n=2)
      or (e->>'id') is distinct from string_agg(id::text,'+' order by id)
      or coalesce((e->>'penalty')::int,-1) not between 0 and 9
  ) and (select count(*)=count(distinct id) from roster)
$$;
revoke all on function foos_private.valid_entries(jsonb),foos_private.side_key(uuid,text) from public;

create or replace function public.foos_tournament_update(p_doc jsonb) returns void language plpgsql security definer set search_path='' as $$
declare tid uuid:=(p_doc->>'id')::uuid; prior jsonb; v int:=(p_doc->>'revision')::int;
begin
 select doc into prior from public.foos_tournaments where id=tid for update;
 if v is distinct from coalesce((prior->>'revision')::int,0) then raise exception 'Bracket changed. Refresh and try again.';end if;
 if coalesce(trim(p_doc->>'name'),'')='' or coalesce(jsonb_array_length(p_doc->'entries'),0)<2
 or jsonb_typeof(p_doc->'forfeits') is distinct from 'object'
 or (p_doc->>'best')::int not in (1,3,5,7)
 or not foos_private.valid_entries(p_doc)
 then raise exception 'Invalid tournament settings';end if;
 if prior is not null and (prior->'forfeits'<>'{}'::jsonb or exists(select from public.foos_games where tournament->>'id'=tid::text))
 and prior-array['revision','name','cancelled','forfeits'] is distinct from p_doc-array['revision','name','cancelled','forfeits'] then raise exception 'Draw locked';end if;
 if prior is not null and (not ((p_doc->'forfeits') @> (prior->'forfeits')) or (coalesce((prior->>'cancelled')::boolean,false) and prior-'name'<>p_doc-'name')) then raise exception 'Closed result';end if;
 if exists(select from public.foos_games where tournament->>'id'=tid::text and ended_at is null and
 (coalesce((p_doc->>'cancelled')::boolean,false) or (p_doc->'forfeits') ? (tournament->>'match'))) then raise exception 'Resolve live games first';end if;
 if prior is null then insert into public.foos_tournaments values(tid,jsonb_set(p_doc,'{revision}','1'));
 else update public.foos_tournaments set doc=jsonb_set(p_doc,'{revision}',to_jsonb(v+1)) where id=tid;end if;
end;$$;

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
 if foos_private.side_key(rid,'a') is distinct from k->>'a'
    or foos_private.side_key(rid,'b') is distinct from k->>'b'
    or k->>'a'=k->>'b' then raise exception 'Wrong tournament rivalry';end if;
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

create or replace function public.foos_attach_tournament_game(
  p_game uuid,p_revision int,p_tournament uuid,p_version int,p_match text
) returns void language plpgsql security definer set search_path='' as $$
declare
  d jsonb; g public.foos_games%rowtype; a text; b text; results jsonb; slot jsonb;
begin
  select doc into d from public.foos_tournaments where id=p_tournament for update;
  if d is null or (d->>'revision')::int is distinct from p_version or d->>'deleted_at' is not null
     or coalesce((d->>'cancelled')::boolean,false) then raise exception 'Bracket changed. Refresh and try again.'; end if;
  select * into g from public.foos_games where id=p_game for update;
  if not found or g.revision is distinct from p_revision or g.deleted_at is not null or g.tournament is not null
     or g.ended_at is null or g.started_at<(d->>'created')::timestamptz then raise exception 'Game unavailable or already linked.'; end if;
  if not exists(select from public.foos_rivalries where id=g.rivalry_id and deleted_at is null) then raise exception 'Rivalry unavailable.'; end if;
  a:=foos_private.side_key(g.rivalry_id,'a');
  b:=foos_private.side_key(g.rivalry_id,'b');
  if a is null or b is null or a=b or
    (select count(distinct (e->>'penalty')::int) from jsonb_array_elements(d->'entries') e where e->>'id' in (a,b))<>1
    then raise exception 'Only even-start games can be added.'; end if;
  if coalesce((select sum(case when (actor_side='a')<>(to_jsonb(flags)?'own_goal') then 1 else -1 end)
    from public.foos_goals where game_id=g.id),0)=0 then raise exception 'Tournament games need a winner.'; end if;
  if exists(select from public.foos_games x where x.tournament->>'id'=p_tournament::text and x.deleted_at is null
    and (x.tournament->>'a' in (a,b) or x.tournament->>'b' in (a,b))
    and (x.ended_at is null or x.ended_at>g.started_at)) then raise exception 'A player already has a later or live tournament game.'; end if;

  select coalesce(jsonb_object_agg(mid,outcomes),'{}') into results from (
    select x.tournament->>'match' mid,jsonb_agg(case when x.ended_at is null then '?'
      when margin+(x.tournament#>>'{start,a}')::int-(x.tournament#>>'{start,b}')::int>0
      then x.tournament->>'a' else x.tournament->>'b' end) outcomes
    from public.foos_games x cross join lateral (
      select coalesce(sum(case when (actor_side='a')<>(to_jsonb(flags)?'own_goal') then 1 else -1 end),0) margin
      from public.foos_goals where game_id=x.id
    ) scores where x.tournament->>'id'=p_tournament::text and x.deleted_at is null group by 1
  ) series;
  slot:=foos_private.draw_slots(d,results)->p_match;
  if (slot->>'open')::boolean is not true or not
    ((slot->>'a'=a and slot->>'b'=b) or (slot->>'a'=b and slot->>'b'=a))
    then raise exception 'No matching open series. Refresh the bracket.'; end if;

  -- Only link the existing row. Do not re-finalize, rewrite goals or enqueue Slack.
  update public.foos_games set revision=revision+1,tournament=jsonb_build_object(
    'id',p_tournament,'match',p_match,'a',a,'b',b,'start',jsonb_build_object('a',0,'b',0),'number',slot->'number')
    where id=g.id;
  update public.foos_tournaments set doc=jsonb_set(d,'{revision}',to_jsonb(p_version+1)) where id=p_tournament;
end;$$;
revoke all on function public.foos_attach_tournament_game(uuid,int,uuid,int,text) from public;
grant execute on function public.foos_attach_tournament_game(uuid,int,uuid,int,text) to anon,authenticated,service_role;
