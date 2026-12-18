begin;
-- Hash only the visible page and its replies. Row versions also catch changes
-- to moderation fields which don't increment the author's edit revision.
create function foos_comments_private.forum_index(p_limit integer,p_topic text,p_token text,p_open uuid[],p_version text,p_post uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 roots uuid[];
 fingerprint text;
 moderator uuid;
 reactions jsonb;
begin
 select player_id into moderator from foos_comments_private.forum_moderator;
 roots:=array(
   select t.id from public.foos_forum_posts t
   where thread_id is null and (p_post is null or t.id=p_post) and (deleted_at is null or exists(
     select from public.foos_forum_posts child where child.thread_id=t.id and child.deleted_at is null
   )) and (p_topic is null or topic=p_topic)
   order by pinned_at desc nulls last,last_activity desc,id desc limit greatest(1,p_limit)
 );
 select jsonb_object_agg(post_id::text,by_emoji) into reactions from (
   select post_id,jsonb_object_agg(emoji,players) by_emoji from (
     select post_id,emoji,jsonb_agg(player_id order by player_id) players
     from foos_comments_private.post_reactions where post_id=any(roots) group by post_id,emoji
   ) counts group by post_id
 ) grouped;
 select md5(jsonb_build_array(moderator,roots,p_open,reactions,
   string_agg(p.id::text||':'||p.xmin::text,',' order by p.id))::text)
 into fingerprint from public.foos_forum_posts p where p.id=any(roots) or p.thread_id=any(roots);
 if fingerprint=p_version then return jsonb_build_object('version',fingerprint,'unchanged',true);end if;

 return jsonb_build_object('version',fingerprint,'threads',(
   select coalesce(jsonb_agg((case when t.deleted_at is null and reactions ? t.id::text
     then jsonb_build_object('reactions',reactions->t.id::text) else '{}'::jsonb end) ||
   case when t.id=any(p_open) or p_post is not null then
     foos_comments_private.forum_threads(1,null,p_token,t.id)->0
   else jsonb_strip_nulls(jsonb_build_object(
     'id',t.id,'createdAt',t.created_at,'topic',t.topic,'pinnedAt',t.pinned_at,
     'removed',case when t.deleted_at is not null then true end,
     'authorId',case when t.deleted_at is null then t.author_id end,
     'editedAt',t.edited_at,'title',case when t.deleted_at is null then t.title end,
     'gameId',case when t.deleted_at is null then t.game_id end,
     'hasClip',case when t.deleted_at is null and t.clip is not null then true end,
     -- Keep paired formatting delimiters intact even across the excerpt boundary.
     'body',case when t.deleted_at is not null then '' when t.body ~ '[*+]' then t.body else left(t.body,300) end,
     'replyCount',(select count(*) from public.foos_forum_posts c where c.thread_id=t.id and c.deleted_at is null),
     'replies','[]'::jsonb))
   end order by t.pinned_at desc nulls last,t.last_activity desc,t.id desc),'[]'::jsonb)
   from public.foos_forum_posts t where t.id=any(roots)
 ));
end;$$;
create function public.foos_forum_index(p_limit integer,p_topic text,p_token text,p_open uuid[],p_version text,p_post uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select foos_comments_private.forum_index(p_limit,p_topic,p_token,p_open,p_version,p_post)
$$;
revoke all on function public.foos_forum_index(integer,text,text,uuid[],text,uuid),
 foos_comments_private.forum_index(integer,text,text,uuid[],text,uuid) from public;
grant execute on function public.foos_forum_index(integer,text,text,uuid[],text,uuid),
 foos_comments_private.forum_index(integer,text,text,uuid[],text,uuid) to anon,authenticated;
commit;
