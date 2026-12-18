-- Resolve Josh once. The league trusts the selected profile, which is not a login.
-- Renaming a different player to Josh must not transfer moderation.
begin;
create table foos_comments_private.forum_moderator (
  singleton boolean primary key default true check (singleton),
  player_id uuid not null references public.foos_players(id) on delete cascade
);
alter table foos_comments_private.forum_moderator enable row level security;
revoke all on foos_comments_private.forum_moderator from public,anon,authenticated;
insert into foos_comments_private.forum_moderator(player_id)
select id from public.foos_players where lower(btrim(name)) in ('josh','joshua')
order by lower(btrim(name))='josh' desc, created_at, id limit 1;

-- A shared link resolves directly, regardless of feed order, page or category.
create function foos_comments_private.forum_threads(p_limit integer,p_topic text,p_token text,p_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  with viewer as (select case when p_token is not null then foos_comments_private.owner(p_token) end as hash),
  roots as (
    select * from public.foos_forum_posts
    where thread_id is null and (p_topic is null or topic=p_topic) and (p_id is null or id=p_id)
    order by last_activity desc,id desc limit greatest(1,p_limit)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'moderatorId',(select player_id from foos_comments_private.forum_moderator),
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

create or replace function foos_comments_private.forum_feed(p_limit integer,p_topic text,p_token text)
returns jsonb language sql stable security invoker set search_path='' as $$
  select foos_comments_private.forum_threads(p_limit,p_topic,p_token,null)
$$;

create function public.foos_forum_thread(p_id uuid,p_token text default null)
returns jsonb language sql stable security invoker set search_path='' as $$
  select foos_comments_private.forum_threads(1,null,p_token,p_id)
$$;
revoke all on function public.foos_forum_thread(uuid,text),
  foos_comments_private.forum_threads(integer,text,text,uuid) from public;
grant execute on function public.foos_forum_thread(uuid,text),
  foos_comments_private.forum_threads(integer,text,text,uuid) to anon,authenticated;

-- Reuse the existing posting, throttling, attachment and concurrency checks.
create or replace function foos_comments_private.post_forum(p_token text,p_id uuid,p_author uuid,p_thread uuid,p_body text,p_details jsonb default '{}'::jsonb,p_revision integer default null)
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
    -- p_author is the editor on revisions. The stored author and browser owner never change.
    if existing.thread_id is distinct from p_thread or not (
      (existing.owner_id=owner_hash and existing.author_id is not distinct from p_author) or
      (existing.thread_id is null and p_revision is not null and exists (
        select from foos_comments_private.forum_moderator where player_id=p_author
      ))
    ) then
      raise exception 'Only the author in the original browser or the forum moderator can edit this post.';
    end if;
    if existing.body=message and
       (existing.title,existing.topic,existing.game_id,existing.goal_id,existing.clip)
       is not distinct from (headline,category,attached_game,attached_goal,video) then return; end if;
    if p_revision is null then raise exception 'This message ID is already used.'; end if;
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
commit;
