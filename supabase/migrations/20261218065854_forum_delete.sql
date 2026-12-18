-- Keep the root ID for surviving replies. Scrub content and retain the ID so
-- a delayed create retry cannot restore a removed message.
begin;
alter table public.foos_forum_posts add column deleted_at timestamptz;

-- Edits, pins and new replies all update the original row. Reject stale clients
-- too, rolling back the reply insert together with its last_activity update.
create function foos_comments_private.guard_removed_forum_message()
returns trigger language plpgsql set search_path='' as $$
begin
  raise exception 'This message is no longer available.';
end;
$$;
revoke all on function foos_comments_private.guard_removed_forum_message() from public,anon,authenticated;
create trigger foos_forum_removed before update on public.foos_forum_posts
  for each row when (old.deleted_at is not null)
  execute function foos_comments_private.guard_removed_forum_message();

create function foos_comments_private.delete_forum(p_token text,p_id uuid,p_actor uuid,p_revision integer)
returns void language plpgsql security definer set search_path='' as $$
declare
  owner_hash text := foos_comments_private.owner(p_token);
  item public.foos_forum_posts%rowtype;
begin
  perform foos_comments_private.throttle(owner_hash,false);
  select * into item from public.foos_forum_posts where id=p_id for update;
  if not found then return; end if;
  if not ((item.author_id is not distinct from p_actor and item.owner_id is not distinct from owner_hash)
    or exists(select from foos_comments_private.forum_moderator where player_id=p_actor)) then
    raise exception 'Only the author in the original browser or the forum moderator can delete this message.';
  end if;
  if item.deleted_at is not null then return; end if;
  if item.revision is distinct from p_revision then
    raise exception 'This message changed. Refresh before deleting it.';
  end if;
  update public.foos_forum_posts set deleted_at=clock_timestamp(),revision=revision+1,
    pinned_at=null,body='[deleted]',title=null,game_id=null,goal_id=null,clip=null,edited_at=null
    where id=p_id;
end;
$$;
create function public.foos_delete_forum(p_token text,p_id uuid,p_actor uuid,p_revision integer)
returns void language sql security invoker set search_path='' as $$
  select foos_comments_private.delete_forum(p_token,p_id,p_actor,p_revision)
$$;
revoke all on function public.foos_delete_forum(text,uuid,uuid,integer),
  foos_comments_private.delete_forum(text,uuid,uuid,integer) from public;
grant execute on function public.foos_delete_forum(text,uuid,uuid,integer),
  foos_comments_private.delete_forum(text,uuid,uuid,integer) to anon,authenticated;

create or replace function foos_comments_private.forum_threads(p_limit integer,p_topic text,p_token text,p_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  with viewer as (select case when p_token is not null then foos_comments_private.owner(p_token) end as hash),
  roots as (
    select * from public.foos_forum_posts
    where thread_id is null and (deleted_at is null or exists(
      select from public.foos_forum_posts child where child.thread_id=foos_forum_posts.id and child.deleted_at is null
    )) and (p_topic is null or topic=p_topic) and (p_id is null or id=p_id)
    order by pinned_at desc nulls last,last_activity desc,id desc limit greatest(1,p_limit)
  )
  select coalesce(jsonb_agg((case when t.deleted_at is null then '{}'::jsonb else '{"removed":true}'::jsonb end) || jsonb_build_object(
    'pinnedAt',t.pinned_at,'moderatorId',(select player_id from foos_comments_private.forum_moderator),
    'id',t.id,'authorId',case when t.deleted_at is null then t.author_id end,'body',t.body,'createdAt',t.created_at,
    'revision',t.revision,'editedAt',t.edited_at,'owned',coalesce(t.owner_id=(select hash from viewer),false),
    'title',t.title,'topic',t.topic,'gameId',t.game_id,'goalId',t.goal_id,'clip',t.clip,
    'replies',coalesce((
      select jsonb_agg(jsonb_build_object('id',r.id,'authorId',r.author_id,'body',r.body,'createdAt',r.created_at,
        'revision',r.revision,'editedAt',r.edited_at,'owned',coalesce(r.owner_id=(select hash from viewer),false))
        order by r.created_at,r.id)
      from public.foos_forum_posts r where r.thread_id=t.id and r.deleted_at is null
    ),'[]'::jsonb)
  ) order by t.pinned_at desc nulls last,t.last_activity desc,t.id desc),'[]'::jsonb) from roots t
$$;

create or replace function foos_comments_private.forum_latest(p_exclude uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',id,'createdAt',created_at)
  from public.foos_forum_posts
  where thread_id is null and deleted_at is null and author_id is distinct from p_exclude
  order by created_at desc,id desc limit 1
$$;

commit;
