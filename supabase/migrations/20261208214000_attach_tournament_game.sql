-- Recompute the destination under the draw lock. Never trust a client-supplied
-- participant, starting score, series number, or claim that a round is open.
-- As in bracket(), an empty slot ('') is a bye and '?' is still undecided.
create or replace function foos_private.series_slot(d jsonb, results jsonb, mid text, label text, a text, b text)
returns jsonb language plpgsql immutable set search_path='' as $$
declare
  best int:=coalesce((d->'rounds'->>label)::int,(d->>'best')::int);
  ff text:=d->'forfeits'->>mid;
  outcomes jsonb:=coalesce(results->mid,'[]');
  w text:='?'; l text:='?'; available boolean:=false;
begin
  if a='' or b='' then w:=a||b; l:='';
  elsif a<>'?' and b<>'?' then
    if ff=b or (select count(*) from jsonb_array_elements_text(outcomes) x where x=a)>best/2 then w:=a; l:=b;
    elsif ff=a or (select count(*) from jsonb_array_elements_text(outcomes) x where x=b)>best/2 then w:=b; l:=a;
    else available:=ff is null and not (outcomes ? '?'); end if;
  end if;
  return jsonb_build_object('w',w,'l',l,'a',a,'b',b,'open',available,'number',jsonb_array_length(outcomes)+1);
end;$$;

-- Mirror the seeded upper draw, reversed lower crossover, and grand-final reset.
create or replace function foos_private.draw_slots(d jsonb, results jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
declare
  seeds int[]:=array[1,2]; n int:=1; dbl boolean:=coalesce((d->>'double')::boolean,false);
  slots jsonb:='{}'; upper_ids text[]:='{}'; lower_ids text[]:='{}'; next_ids text[];
  mid text; label text; a text; b text; col int; count_upper int; finals jsonb;
begin
  while cardinality(seeds)<jsonb_array_length(d->'entries') loop
    select array_agg(v order by i,j) into seeds from unnest(seeds) with ordinality s(seed,i)
    cross join lateral (values (seed,1),(2*cardinality(seeds)+1-seed,2)) z(v,j);
    n:=n+1;
  end loop;
  for r in 1..n loop
    count_upper:=cardinality(seeds)/(2^r)::int;
    label:=(case when dbl then 'Winners · ' else '' end)||
      case n-r when 0 then 'Final' when 1 then 'Semifinals' when 2 then 'Quarterfinals'
      else 'Round of '||(2*count_upper) end;
    next_ids:='{}';
    for i in 1..count_upper loop
      mid:='W'||r||'-'||(i-1);
      if r=1 then
        a:=coalesce(d->'entries'->(seeds[2*i-1]-1)->>'id','');
        b:=coalesce(d->'entries'->(seeds[2*i]-1)->>'id','');
      else
        a:=slots->upper_ids[2*i-1]->>'w'; b:=slots->upper_ids[2*i]->>'w';
      end if;
      slots:=slots||jsonb_build_object(mid,foos_private.series_slot(d,results,mid,label,a,b));
      next_ids:=array_append(next_ids,mid);
    end loop;
    upper_ids:=next_ids;
    if not dbl or n=1 then continue; end if;
    if r=1 or r>2 then
      col:=greatest(1,2*r-3); next_ids:='{}';
      for i in 1..(case when r=1 then count_upper/2 else count_upper end) loop
        mid:='L'||col||'-'||(i-1);
        if r=1 then
          a:=slots->upper_ids[2*i-1]->>'l'; b:=slots->upper_ids[2*i]->>'l';
        else
          a:=slots->lower_ids[2*i-1]->>'w'; b:=slots->lower_ids[2*i]->>'w';
        end if;
        slots:=slots||jsonb_build_object(mid,foos_private.series_slot(d,results,mid,'Losers · Round '||col,a,b));
        next_ids:=array_append(next_ids,mid);
      end loop;
      lower_ids:=next_ids;
    end if;
    if r>1 then
      col:=2*r-2; next_ids:='{}';
      label:=case when r=n then 'Losers final' else 'Losers · Round '||col end;
      for i in 1..count_upper loop
        mid:='L'||col||'-'||(i-1);
        a:=slots->lower_ids[i]->>'w'; b:=slots->upper_ids[count_upper+1-i]->>'l';
        slots:=slots||jsonb_build_object(mid,foos_private.series_slot(d,results,mid,label,a,b));
        next_ids:=array_append(next_ids,mid);
      end loop;
      lower_ids:=next_ids;
    end if;
  end loop;
  if dbl then
    a:=slots->upper_ids[1]->>'w';
    b:=case when n=1 then slots->upper_ids[1]->>'l' else slots->lower_ids[1]->>'w' end;
    finals:=foos_private.series_slot(d,results,'G1-0','Grand final',a,b);
    slots:=slots||jsonb_build_object('G1-0',finals);
    if b not in ('','?') and finals->>'w'=b then
      slots:=slots||jsonb_build_object('G2-0',foos_private.series_slot(d,results,'G2-0','Final reset',a,b));
    end if;
  end if;
  return slots;
end;$$;
revoke all on function foos_private.series_slot(jsonb,jsonb,text,text,text,text),foos_private.draw_slots(jsonb,jsonb) from public;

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
  select max(player_id::text) filter(where side='a'),max(player_id::text) filter(where side='b') into a,b
    from public.foos_rivalry_members where rivalry_id=g.rivalry_id having count(*)=2;
  if a is null or b is null or a=b or
    (select count(distinct (e->>'penalty')::int) from jsonb_array_elements(d->'entries') e where e->>'id' in (a,b))<>1
    then raise exception 'Only even-start singles games can be added.'; end if;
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
