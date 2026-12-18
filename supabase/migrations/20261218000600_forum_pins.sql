begin;
alter table public.foos_forum_posts add column pinned_at timestamptz
  check (thread_id is null or pinned_at is null);
create index foos_forum_pin_order on public.foos_forum_posts(pinned_at desc nulls last,last_activity desc,id desc)
  where thread_id is null;

-- Pin before the limit, for all topics and every page. Preserve activity order for unpinned posts.
create or replace function foos_comments_private.forum_threads(p_limit integer,p_topic text,p_token text,p_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  with viewer as (select case when p_token is not null then foos_comments_private.owner(p_token) end as hash),
  roots as (
    select * from public.foos_forum_posts
    where thread_id is null and (p_topic is null or topic=p_topic) and (p_id is null or id=p_id)
    order by pinned_at desc nulls last,last_activity desc,id desc limit greatest(1,p_limit)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'pinnedAt',t.pinned_at,'moderatorId',(select player_id from foos_comments_private.forum_moderator),
    'id',t.id,'authorId',t.author_id,'body',t.body,'createdAt',t.created_at,
    'revision',t.revision,'editedAt',t.edited_at,'owned',coalesce(t.owner_id=(select hash from viewer),false),
    'title',t.title,'topic',t.topic,'gameId',t.game_id,'goalId',t.goal_id,'clip',t.clip,
    'replies',coalesce((
      select jsonb_agg(jsonb_build_object('id',r.id,'authorId',r.author_id,'body',r.body,'createdAt',r.created_at,
        'revision',r.revision,'editedAt',r.edited_at,'owned',coalesce(r.owner_id=(select hash from viewer),false))
        order by r.created_at,r.id)
      from public.foos_forum_posts r where r.thread_id=t.id
    ),'[]'::jsonb)
  ) order by t.pinned_at desc nulls last,t.last_activity desc,t.id desc),'[]'::jsonb) from roots t
$$;

-- This uses the same selected profile trust model as moderator edits.
-- Do not change activity, creation, ownership or revision. Retries preserve the original pin order.
create function foos_comments_private.set_forum_pin(p_token text,p_id uuid,p_actor uuid,p_pinned boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not exists (select from foos_comments_private.forum_moderator where player_id=p_actor) then
    raise exception 'Only the forum moderator can pin a post.';
  end if;
  if p_pinned is null then raise exception 'Choose pin or unpin.'; end if;
  perform foos_comments_private.throttle(foos_comments_private.owner(p_token),false);
  update public.foos_forum_posts
     set pinned_at=case when p_pinned then coalesce(pinned_at,clock_timestamp()) end
   where id=p_id and thread_id is null;
  if not found then raise exception 'This discussion is unavailable.'; end if;
end;
$$;
create function public.foos_set_forum_pin(p_token text,p_id uuid,p_actor uuid,p_pinned boolean)
returns void language sql security invoker set search_path='' as $$
  select foos_comments_private.set_forum_pin(p_token,p_id,p_actor,p_pinned)
$$;
revoke all on function public.foos_set_forum_pin(text,uuid,uuid,boolean),
  foos_comments_private.set_forum_pin(text,uuid,uuid,boolean) from public;
grant execute on function public.foos_set_forum_pin(text,uuid,uuid,boolean),
  foos_comments_private.set_forum_pin(text,uuid,uuid,boolean) to anon,authenticated;
commit;
