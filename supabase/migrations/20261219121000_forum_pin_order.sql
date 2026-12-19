begin;
-- All readers already sort by pinned_at. Reassign those slots as one operation,
-- keeping publication dates, last activity, author edits and read markers intact.
create function foos_comments_private.reorder_forum_pins(p_token text,p_actor uuid,p_before uuid[],p_after uuid[])
returns void language plpgsql security definer set search_path='' as $$
declare
  current_ids uuid[];
  slots timestamptz[];
begin
  if not exists(select from foos_comments_private.forum_moderator where player_id=p_actor) then
    raise exception 'Only the forum moderator can reorder pins.';
  end if;
  perform foos_comments_private.throttle(foos_comments_private.owner(p_token),false);
  lock table public.foos_forum_posts in share row exclusive mode;
  select array_agg(id order by pinned_at desc,last_activity desc,id desc),
         array_agg(pinned_at order by pinned_at desc)
    into current_ids,slots from public.foos_forum_posts
    where pinned_at is not null and thread_id is null and deleted_at is null;
  if current_ids is null or p_after is null or cardinality(p_after) <> cardinality(current_ids)
    or not (p_after @> current_ids) or array_ndims(p_after)<>1 then
    raise exception 'Pins changed. Close and reopen to try again.';
  end if;
  if p_after=current_ids then return; end if;
  if p_before is distinct from current_ids then
    raise exception 'Pins changed. Close and reopen to try again.';
  end if;
  for i in 2..cardinality(slots) loop
    slots[i]:=least(slots[i],slots[i-1]-interval '1 microsecond');
  end loop;
  update public.foos_forum_posts p set pinned_at=slots[s.n]
    from unnest(p_after) with ordinality s(id,n) where p.id=s.id;
end;
$$;
create function public.foos_reorder_forum_pins(p_token text,p_actor uuid,p_before uuid[],p_after uuid[])
returns void language sql security invoker set search_path='' as $$
  select foos_comments_private.reorder_forum_pins(p_token,p_actor,p_before,p_after)
$$;
revoke all on function public.foos_reorder_forum_pins(text,uuid,uuid[],uuid[]),
  foos_comments_private.reorder_forum_pins(text,uuid,uuid[],uuid[]) from public;
grant execute on function public.foos_reorder_forum_pins(text,uuid,uuid[],uuid[]),
  foos_comments_private.reorder_forum_pins(text,uuid,uuid[],uuid[]) to anon,authenticated;
commit;
