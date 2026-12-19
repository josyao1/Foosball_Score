begin;
-- One high-water mark per profile and discussion. No browsing history.
create table foos_comments_private.thread_reads (
  player_id uuid references public.foos_players(id) on delete cascade,
  thread_id uuid references public.foos_forum_posts(id) on delete cascade,
  seen_at timestamptz not null,
  seen_id uuid not null,
  primary key(player_id,thread_id)
);
alter table foos_comments_private.thread_reads enable row level security;
revoke all on foos_comments_private.thread_reads from public,anon,authenticated;

create function foos_comments_private.catchup(p_viewer uuid,p_seen uuid[],p_details boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.foos_players where id=p_viewer and lower(trim(name))<>'emos') then
    raise exception 'Choose a player.';
  end if;
  if cardinality(p_seen)>0 then
    -- Clients acknowledge the exact last message they received. A concurrent
    -- reply or a stale second device must never move the boundary incorrectly.
    insert into foos_comments_private.thread_reads as r(player_id,thread_id,seen_at,seen_id)
    select distinct on (coalesce(thread_id,id)) p_viewer,coalesce(thread_id,id),created_at,id
      from public.foos_forum_posts where id=any(p_seen) and deleted_at is null
      order by coalesce(thread_id,id),created_at desc,id desc
    on conflict (player_id,thread_id) do update
      set seen_at=excluded.seen_at, seen_id=excluded.seen_id
      where (excluded.seen_at,excluded.seen_id)>(r.seen_at,r.seen_id);
  end if;
  return (with unread as (
    select p.id from public.foos_forum_posts p
    left join foos_comments_private.forum_reads v on v.player_id=p_viewer
    left join foos_comments_private.thread_reads r on r.player_id=p_viewer and r.thread_id=coalesce(p.thread_id,p.id)
    where p.deleted_at is null and p.author_id<>p_viewer
      and (v.seen_at is null or (p.created_at,p.id)>(v.seen_at,v.seen_id))
      and (r.seen_at is null or (p.created_at,p.id)>(r.seen_at,r.seen_id))
    limit case when p_details then null else 1 end
  ) select case when p_details then coalesce(jsonb_agg(id),'[]'::jsonb) else to_jsonb(count(*)>0) end from unread);
end;
$$;
create function public.foos_forum_catchup(p_viewer uuid,p_seen uuid[],p_details boolean)
returns jsonb language sql security invoker set search_path='' as $$
  select foos_comments_private.catchup(p_viewer,p_seen,p_details)
$$;

-- Reuse the forum index fingerprint, permissions and deletion rules. Full text
-- is needed only on search or in a discussion. Keep one reply excerpt per card.
create function foos_comments_private.forum_board(p_token text,p_search boolean,p_version text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  listing jsonb;
  moderator uuid;
  expanded uuid[]:='{}';
begin
  if p_search then
    expanded:=array(select id from public.foos_forum_posts where thread_id is null order by id);
  end if;
  listing:=foos_comments_private.forum_index(2147483647,null,p_token,expanded,p_version,null);
  if p_search or listing ? 'unchanged' then return listing; end if;
  select player_id into moderator from foos_comments_private.forum_moderator;
  return jsonb_set(listing,'{threads}',(
    select coalesce(jsonb_agg(t || jsonb_build_object('moderatorId',moderator,'replies',(
      select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'authorId',r.author_id,
        'createdAt',r.created_at,'body',case when r.pos=1 then left(r.body,180) else '' end)
        order by r.created_at,r.id),'[]'::jsonb)
      from (select c.*,row_number() over(order by c.created_at desc,c.id desc) pos
        from public.foos_forum_posts c where c.thread_id=(t->>'id')::uuid and c.deleted_at is null) r
    )) order by n),'[]'::jsonb) from jsonb_array_elements(listing->'threads') with ordinality roots(t,n)
  ));
end;
$$;
create function public.foos_forum_board(p_token text,p_search boolean,p_version text)
returns jsonb language sql stable security invoker set search_path='' as $$
  select foos_comments_private.forum_board(p_token,p_search,p_version)
$$;
revoke all on function public.foos_forum_catchup(uuid,uuid[],boolean),foos_comments_private.catchup(uuid,uuid[],boolean),
  public.foos_forum_board(text,boolean,text),foos_comments_private.forum_board(text,boolean,text) from public;
grant execute on function public.foos_forum_catchup(uuid,uuid[],boolean),foos_comments_private.catchup(uuid,uuid[],boolean),
  public.foos_forum_board(text,boolean,text),foos_comments_private.forum_board(text,boolean,text) to anon,authenticated;
commit;
