begin;
create table foos_comments_private.post_reactions(
 post_id uuid not null references public.foos_forum_posts(id) on delete cascade,
 player_id uuid not null references public.foos_players(id) on delete cascade,
 emoji text not null,
 primary key(post_id,emoji,player_id)
);
alter table foos_comments_private.post_reactions enable row level security;
create index post_reactions_player on foos_comments_private.post_reactions(player_id);
revoke all on foos_comments_private.post_reactions from public,anon,authenticated;

-- Explicit desired state keeps retries idempotent across devices. Reactions
-- do not edit a post, bump its position, or mark the discussion unread.
create function foos_comments_private.react_to_post(p_token text,p_post uuid,p_actor uuid,p_emoji text,p_active boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_active is null or p_emoji is null or p_emoji not in (
   '👍','❤️','😂','🔥','😮','😢','⚽',
   'frank-good-boy','max-f','chris-piano','sad-frank','locked-in-frank','shocked-kevin','max-shell',
   'dictator','excited-jeremy','punished-frank','brooksy-poo','happy-drew','hunrgy-max'
 ) then raise exception 'Choose a reaction.';end if;
 if not exists(select from public.foos_players where id=p_actor and lower(btrim(name))<>'emos')
 then raise exception 'Choose a player to react.';end if;
 perform foos_comments_private.throttle(foos_comments_private.owner(p_token),false);
 perform 1 from public.foos_forum_posts where id=p_post and thread_id is null and deleted_at is null for share;
 if not found then raise exception 'This post is unavailable.';end if;
 if p_active then
   insert into foos_comments_private.post_reactions values(p_post,p_actor,p_emoji) on conflict do nothing;
 else
   delete from foos_comments_private.post_reactions where post_id=p_post and player_id=p_actor and emoji=p_emoji;
 end if;
end;$$;
create function public.foos_react_to_post(p_token text,p_post uuid,p_actor uuid,p_emoji text,p_active boolean)
returns void language sql security invoker set search_path='' as $$
 select foos_comments_private.react_to_post(p_token,p_post,p_actor,p_emoji,p_active)
$$;
revoke all on function public.foos_react_to_post(text,uuid,uuid,text,boolean),
 foos_comments_private.react_to_post(text,uuid,uuid,text,boolean) from public;
grant execute on function public.foos_react_to_post(text,uuid,uuid,text,boolean),
 foos_comments_private.react_to_post(text,uuid,uuid,text,boolean) to anon,authenticated;
commit;
