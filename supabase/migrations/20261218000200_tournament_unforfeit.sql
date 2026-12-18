create or replace function public.foos_tournament_update(p_doc jsonb) returns void language plpgsql security definer set search_path='' as $$
declare tid uuid:=(p_doc->>'id')::uuid; prior jsonb; v int:=(p_doc->>'revision')::int;
 removed text; results jsonb; slots jsonb;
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
 if prior->>'deleted_at' is not null or
    ((prior->>'cancelled')::boolean and prior-'name'<>p_doc-'name') then raise exception 'Closed result';end if;

 -- Only remove a single forfeit. Reject replacements or any other simultaneous change.
 if not ((p_doc->'forfeits') @> (prior->'forfeits')) then
   select mid into removed from jsonb_object_keys(prior->'forfeits') mid
     where not (p_doc->'forfeits' ? mid) limit 1;
   if removed is null or (prior #- array['forfeits',removed]) is distinct from p_doc then
     raise exception 'Only one forfeit can be undone at a time.';
   end if;

   -- Replay the draw under the same lock used by scoring. Partial series keep their wins.
   select coalesce(jsonb_object_agg(mid,outcomes),'{}') into results from (
     select x.tournament->>'match' mid,jsonb_agg(case when x.ended_at is null then '?'
       when margin+(x.tournament#>>'{start,a}')::int-(x.tournament#>>'{start,b}')::int>0
       then x.tournament->>'a' else x.tournament->>'b' end) outcomes
     from public.foos_games x cross join lateral (
       select coalesce(sum(case when (actor_side='a')<>(to_jsonb(flags)?'own_goal') then 1 else -1 end),0) margin
       from public.foos_goals where game_id=x.id
     ) scores where x.tournament->>'id'=tid::text and x.deleted_at is null group by 1
   ) series;
   slots:=foos_private.draw_slots(p_doc,results);
   if (slots->removed->>'open')::boolean is not true or exists (
     select from jsonb_object_keys(results || (p_doc->'forfeits')) mid
     where coalesce(slots->mid->>'a','?') in ('','?')
        or coalesce(slots->mid->>'b','?') in ('','?')
   ) then raise exception 'A later game or forfeit depends on this result.'; end if;
 end if;
 if exists(select from public.foos_games where tournament->>'id'=tid::text and ended_at is null and
 (coalesce((p_doc->>'cancelled')::boolean,false) or (p_doc->'forfeits') ? (tournament->>'match'))) then raise exception 'Resolve live games first';end if;
 if prior is null then insert into public.foos_tournaments values(tid,jsonb_set(p_doc,'{revision}','1'));
 else update public.foos_tournaments set doc=jsonb_set(p_doc,'{revision}',to_jsonb(v+1)) where id=tid;end if;
end;$$;
