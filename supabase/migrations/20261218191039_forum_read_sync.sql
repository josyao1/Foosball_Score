begin;

-- One high-water mark per selected league profile. No device or visit history.
create table foos_comments_private.forum_reads (
  player_id uuid primary key references public.foos_players(id) on delete cascade,
  seen_at timestamptz not null,
  seen_id uuid not null
);
alter table foos_comments_private.forum_reads enable row level security;
revoke all on foos_comments_private.forum_reads from public, anon, authenticated;

create function foos_comments_private.forum_status(p_viewer uuid, p_seen uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  prior jsonb;
begin
  select jsonb_build_object('id',seen_id,'createdAt',seen_at) into prior
    from foos_comments_private.forum_reads where player_id=p_viewer;

  -- Take the creation time from a real root. An older tab cannot undo a read.
  if p_seen is not null then
    insert into foos_comments_private.forum_reads as r(player_id,seen_at,seen_id)
      select p_viewer, post.created_at, post.id
      from public.foos_forum_posts post
      join public.foos_players player on player.id=p_viewer
      where post.id=p_seen and post.thread_id is null and post.deleted_at is null
        and post.author_id<>p_viewer and lower(trim(player.name))<>'emos'
    on conflict (player_id) do update
      set seen_at=excluded.seen_at, seen_id=excluded.seen_id
      where (excluded.seen_at,excluded.seen_id) > (r.seen_at,r.seen_id);
  end if;

  -- Preserve New tags during the visit that acknowledges the posts.
  return jsonb_build_object('seen',prior,'latest',foos_comments_private.forum_latest(p_viewer));
end;
$$;

create function public.foos_forum_status(p_viewer uuid, p_seen uuid default null)
returns jsonb language sql security invoker set search_path='' as $$
  select foos_comments_private.forum_status(p_viewer,p_seen)
$$;

revoke all on function public.foos_forum_status(uuid,uuid),foos_comments_private.forum_status(uuid,uuid) from public;
grant execute on function public.foos_forum_status(uuid,uuid),foos_comments_private.forum_status(uuid,uuid) to anon,authenticated;
commit;
