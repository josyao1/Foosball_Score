-- Discussions are independent of games. A reply always points to a root.
begin;
create table public.foos_forum_posts (
  id uuid primary key,
  thread_id uuid references public.foos_forum_posts(id) on delete cascade,
  author_id uuid not null references public.foos_players(id),
  owner_id text not null,
  body text not null,
  title text check (char_length(title) between 1 and 140),
  topic text check (topic in ('Discussion','Film study','Strategy','Highlights')),
  game_id uuid references public.foos_games(id) on delete set null,
  -- Score corrections can replace goal rows. Resolve the original ID on read.
  goal_id uuid,
  clip text check (char_length(clip)<=2048 and clip ~ '^https://[^[:space:]]+$'),
  check (case when thread_id is null then
    topic is not null and char_length(body)<=5000 and (body<>'' or title is not null)
  else
    char_length(body) between 1 and 500 and title is null and topic is null and
    game_id is null and goal_id is null and clip is null
  end),
  revision integer not null default 1,
  edited_at timestamptz,
  created_at timestamptz not null,
  last_activity timestamptz not null
);
create index foos_forum_activity on public.foos_forum_posts(last_activity desc,id desc) where thread_id is null;
create index foos_forum_replies on public.foos_forum_posts(thread_id,created_at,id) where thread_id is not null;
alter table public.foos_forum_posts enable row level security;
revoke all on public.foos_forum_posts from public,anon,authenticated;
-- Page by discussion so a reply can never be separated from its parent.
-- Only return an ownership flag. Keep browser fingerprints private.
create function foos_comments_private.forum_feed(p_limit integer,p_topic text,p_token text)
returns jsonb language sql stable security definer set search_path='' as $$
  with viewer as (select case when p_token is not null then foos_comments_private.owner(p_token) end as hash),
  roots as (
    select * from public.foos_forum_posts
    where thread_id is null and (p_topic is null or topic=p_topic) order by last_activity desc,id desc limit greatest(1,p_limit)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',t.id,'authorId',t.author_id,'body',t.body,'createdAt',t.created_at,
    'revision',t.revision,'editedAt',t.edited_at,'owned',coalesce(t.owner_id=(select hash from viewer),false),
    'title',t.title,'topic',t.topic,'gameId',t.game_id,'goalId',t.goal_id,'clip',t.clip,
    'replies',coalesce((
      select jsonb_agg(jsonb_build_object('id',r.id,'authorId',r.author_id,'body',r.body,'createdAt',r.created_at,
        'revision',r.revision,'editedAt',r.edited_at,'owned',coalesce(r.owner_id=(select hash from viewer),false))
        order by r.created_at,r.id)
      from public.foos_forum_posts r where r.thread_id=t.id
    ),'[]'::jsonb)
  ) order by t.last_activity desc,t.id desc),'[]'::jsonb) from roots t
$$;

create function public.foos_forum_feed(p_limit integer,p_topic text default null,p_token text default null)
returns jsonb language sql stable security invoker set search_path='' as $$
  select foos_comments_private.forum_feed(p_limit,p_topic,p_token)
$$;

-- Reuse the game chat's browser token and posting limits. No direct client writes.
create function foos_comments_private.post_forum(p_token text,p_id uuid,p_author uuid,p_thread uuid,p_body text,p_details jsonb default '{}'::jsonb,p_revision integer default null)
returns void language plpgsql security definer set search_path='' as $$
declare
  owner_hash text := foos_comments_private.owner(p_token);
  message text := btrim(p_body,E' \t\n\r');
  headline text := nullif(btrim(p_details->>'title',E' \t\n\r'),'');
  category text := case when p_thread is null then coalesce(p_details->>'topic','Discussion') end;
  attached_game uuid := (p_details->>'gameId')::uuid;
  attached_goal uuid := (p_details->>'goalId')::uuid;
  video text := p_details->>'clip';
  existing public.foos_forum_posts%rowtype;
  posted timestamptz;
begin
  if message is null or (message='' and headline is null) or
     char_length(message)>(case when p_thread is null then 5000 else 500 end) then
    raise exception 'Check the length of your post.';
  end if;
  insert into foos_comments_private.owners(id) values(owner_hash) on conflict do nothing;
  perform 1 from foos_comments_private.owners where id=owner_hash for update;
  select * into existing from public.foos_forum_posts where id=p_id for update;
  if found then
    if existing.owner_id=owner_hash and existing.author_id=p_author and
       existing.thread_id is not distinct from p_thread and existing.body=message and
       (existing.title,existing.topic,existing.game_id,existing.goal_id,existing.clip)
       is not distinct from (headline,category,attached_game,attached_goal,video) then return; end if;
    if p_revision is null then raise exception 'This message ID is already used.'; end if;
    if existing.owner_id<>owner_hash or existing.author_id is distinct from p_author
       or existing.thread_id is distinct from p_thread then
      raise exception 'Only the author in the original browser can edit this message.';
    end if;
    if existing.revision<>p_revision then
      raise exception 'This message changed. Reopen the editor to see the latest version.';
    end if;
  elsif p_revision is not null then
    raise exception 'This message is no longer available.';
  end if;
  if not exists(select from public.foos_players where id=p_author and lower(btrim(name)) <> 'emos') then
    raise exception 'Choose a player to post.';
  end if;
  if attached_game is not null and not exists (
    select from public.foos_games g join public.foos_rivalries r on r.id=g.rivalry_id
    where g.id=attached_game and g.ended_at is not null and g.deleted_at is null and r.deleted_at is null
  ) then raise exception 'Choose a finished game.'; end if;
  if attached_goal is not null and not exists (
    select from public.foos_goals where game_id=attached_game and id=attached_goal
  ) then raise exception 'Choose a goal from this game.'; end if;
  if p_revision is not null then
    perform foos_comments_private.throttle(owner_hash,false);
    update public.foos_forum_posts set body=message,title=headline,topic=category,
      game_id=attached_game,goal_id=attached_goal,clip=video,
      edited_at=clock_timestamp(),revision=revision+1
    where id=p_id;
    return;
  end if;
  perform foos_comments_private.throttle(owner_hash,true);
  if p_thread is not null then
    perform 1 from public.foos_forum_posts where id=p_thread and thread_id is null for update;
    if not found then raise exception 'This discussion is unavailable.'; end if;
  end if;
  posted := clock_timestamp();
  insert into public.foos_forum_posts(id,thread_id,author_id,owner_id,body,title,topic,game_id,goal_id,clip,created_at,last_activity)
  values(p_id,p_thread,p_author,owner_hash,message,headline,category,attached_game,attached_goal,video,posted,posted);
  update public.foos_forum_posts set last_activity=posted where id=p_thread;
end;
$$;
create function public.foos_post_forum(p_token text,p_id uuid,p_author uuid,p_thread uuid,p_body text,p_details jsonb default '{}'::jsonb,p_revision integer default null)
returns void language sql security invoker set search_path='' as $$
  select foos_comments_private.post_forum(p_token,p_id,p_author,p_thread,p_body,p_details,p_revision)
$$;
revoke all on function public.foos_forum_feed(integer,text,text),foos_comments_private.forum_feed(integer,text,text),
  public.foos_post_forum(text,uuid,uuid,uuid,text,jsonb,integer),
  foos_comments_private.post_forum(text,uuid,uuid,uuid,text,jsonb,integer) from public;
grant execute on function public.foos_forum_feed(integer,text,text),foos_comments_private.forum_feed(integer,text,text),
  public.foos_post_forum(text,uuid,uuid,uuid,text,jsonb,integer),
  foos_comments_private.post_forum(text,uuid,uuid,uuid,text,jsonb,integer) to anon,authenticated;
commit;
