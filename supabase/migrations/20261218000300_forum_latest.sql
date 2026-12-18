-- Navigation only needs one creation cursor, never discussion text or replies.
create index foos_forum_latest_root on public.foos_forum_posts(created_at desc,id desc)
  include (author_id) where thread_id is null;

create function foos_comments_private.forum_latest(p_exclude uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',id,'createdAt',created_at)
  from public.foos_forum_posts
  where thread_id is null and author_id is distinct from p_exclude
  order by created_at desc,id desc limit 1
$$;

create function public.foos_forum_latest(p_exclude uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select foos_comments_private.forum_latest(p_exclude)
$$;

revoke all on function public.foos_forum_latest(uuid),foos_comments_private.forum_latest(uuid) from public;
grant execute on function public.foos_forum_latest(uuid),foos_comments_private.forum_latest(uuid) to anon,authenticated;
