-- Immutable emoji catalog. Assets ship once with the site and are CDN cached.
-- Additive: old clients continue to display the readable :shortcode: body.
begin;
create table if not exists public.foos_comment_emojis (
 id text primary key, shortcode text not null unique, label text not null,
 image_path text not null, poster_path text not null, enabled boolean not null default true, sort_order integer not null
);
alter table public.foos_comment_emojis enable row level security;
revoke all on public.foos_comment_emojis from public,anon,authenticated;
grant select on public.foos_comment_emojis to anon,authenticated;
drop policy if exists foos_emojis_read on public.foos_comment_emojis;
create policy foos_emojis_read on public.foos_comment_emojis for select to anon,authenticated using(true);
insert into public.foos_comment_emojis(id,shortcode,label,image_path,poster_path,sort_order) values
('frank-good-boy','frank-good-boy','Frank Good Boy','/emojis/v1/frank-good-boy.png','/emojis/v1/frank-good-boy.png',0),
('max-f','max-f','Max F','/emojis/v1/max-f.png','/emojis/v1/max-f.png',1),
('chris-piano','chris-piano','Chris Piano','/emojis/v1/chris-piano.png','/emojis/v1/chris-piano.png',2),
('sad-frank','sad-frank','Sad Frank','/emojis/v1/sad-frank.png','/emojis/v1/sad-frank.png',3),
('locked-in-frank','locked-in-frank','Locked In Frank','/emojis/v1/locked-in-frank.png','/emojis/v1/locked-in-frank.png',4),
('shocked-kevin','shocked-kevin','Shocked Kevin','/emojis/v1/shocked-kevin.png','/emojis/v1/shocked-kevin.png',5),
('max-shell','max-shell','Max Shell','/emojis/v1/max-shell.png','/emojis/v1/max-shell.png',6)
on conflict(id) do nothing;
alter table public.foos_game_comments add column if not exists kind text not null default 'text';
alter table public.foos_game_comments add column if not exists emoji_id text references public.foos_comment_emojis(id);
do $$ begin
 if not exists(select 1 from pg_constraint where conname='foos_comments_kind' and conrelid='public.foos_game_comments'::regclass) then
 alter table public.foos_game_comments add constraint foos_comments_kind check (
 (kind='text' and emoji_id is null) or (kind='emoji' and (emoji_id is not null or deleted_at is not null))
 );end if;
end $$;
create or replace function foos_comments_private.json_row(c public.foos_game_comments) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('id',c.id,'gameId',c.game_id,'ownerId',c.owner_id,'authorPlayerId',c.author_player_id,'authorName',c.author_name,'authorAppearance',c.author_appearance,'body',c.body,'replyToId',c.reply_to_id,'createdAt',c.created_at,'editedAt',c.edited_at,'deletedAt',c.deleted_at,'revision',c.revision,'changeSeq',c.change_seq,'context',c.context,'kind',c.kind,'emojiId',case when c.deleted_at is null then c.emoji_id end);
$$;

create or replace function foos_comments_private.load(p_game_id uuid,p_before jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare result jsonb;begin perform foos_comments_private.active(p_game_id);
 with page as (select c.* from public.foos_game_comments c where game_id=p_game_id and (p_before is null or (created_at,id)<((p_before->>'createdAt')::timestamptz,(p_before->>'id')::uuid))order by created_at desc,id desc limit 50), first_row as(select * from page order by created_at,id limit 1)
 select jsonb_build_object('serverNow',statement_timestamp(),'items',coalesce((select jsonb_agg(foos_comments_private.json_row(p)order by p.created_at,p.id)from page p),'[]'::jsonb),'earlier',(select case when exists(select 1 from public.foos_game_comments c where c.game_id=p_game_id and(c.created_at,c.id)<(f.created_at,f.id))then jsonb_build_object('createdAt',f.created_at,'id',f.id)end from first_row f),'watermark',coalesce((select seq from foos_comments_private.threads where game_id=p_game_id),0),'total',(select count(*)from public.foos_game_comments where game_id=p_game_id and deleted_at is null))into result;
 return result;end;
$$;

create or replace function foos_comments_private.changes(p_game_id uuid,p_after bigint) returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare result jsonb;begin perform foos_comments_private.active(p_game_id);
 with page as(select * from public.foos_game_comments where game_id=p_game_id and change_seq>p_after order by change_seq limit 100)
 select jsonb_build_object('serverNow',statement_timestamp(),'items',coalesce((select jsonb_agg(foos_comments_private.json_row(p)order by change_seq)from page p),'[]'::jsonb),'nextSequence',coalesce((select max(change_seq)from page),p_after),'hasMore',exists(select 1 from public.foos_game_comments where game_id=p_game_id and change_seq>coalesce((select max(change_seq)from page),p_after)),'total',(select count(*)from public.foos_game_comments where game_id=p_game_id and deleted_at is null))into result;return result;end;
$$;

create or replace function foos_comments_private.send(p_token text,p_input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
 declare v_owner text:=foos_comments_private.owner(p_token);v_id uuid:=(p_input->>'id')::uuid;v_game_id uuid:=(p_input->>'gameId')::uuid;v_player uuid:=(p_input->>'authorPlayerId')::uuid;v_reply uuid:=(p_input->>'replyToId')::uuid;v_body text:=btrim(p_input->>'body',E' \n\r\t');v_kind text:=coalesce(p_input->>'kind','text');v_emoji text:=p_input->>'emojiId';v_enabled boolean;v_hash_input jsonb;v_hash text;v_row public.foos_game_comments%rowtype;v_game public.foos_games%rowtype;v_parent uuid;v_seq bigint;v_context jsonb;v_now timestamptz;begin
 if v_kind not in ('text','emoji') then raise exception 'Unsupported message type.';end if;
 if v_kind='emoji' then
 select ':'||shortcode||':',enabled into v_body,v_enabled from public.foos_comment_emojis where id=v_emoji;
 if not found then raise exception 'That emoji is unavailable.';end if;
 else v_emoji:=null;end if;
 if v_id is null or v_game_id is null or v_player is null or v_body is null or char_length(v_body) not between 1 and 500 then raise exception 'Write a comment of 1–500 characters.';end if;
 v_hash_input:=jsonb_build_object('gameId',v_game_id,'authorPlayerId',v_player,'replyToId',v_reply,'body',v_body);
 -- Preserve old text request hashes so a deployment cannot duplicate retries.
 if v_kind='emoji' then v_hash_input:=v_hash_input||jsonb_build_object('kind',v_kind,'emojiId',v_emoji);end if;
 v_hash:=encode(sha256(convert_to(v_hash_input::text,'UTF8')),'hex');
 -- Match the existing game's parent-before-child lifecycle lock order. These
 -- brief read locks prevent archive/purge racing a successful comment insert.
 select rivalry_id into v_parent from public.foos_games where id=v_game_id;
 perform 1 from public.foos_rivalries where id=v_parent and deleted_at is null for share;
 if not found then raise exception 'This game is no longer available.';end if;
 select * into v_game from public.foos_games where id=v_game_id and deleted_at is null for share;
 if not found then raise exception 'This game is no longer available.';end if;
 -- Serialize ID retries as well as different posts from this browser.
 insert into foos_comments_private.owners(id)values(v_owner)on conflict do nothing;
 perform 1 from foos_comments_private.owners where id=v_owner for update;
 select * into v_row from public.foos_game_comments where id=v_id;
 if found then
 if v_row.owner_id=v_owner and exists(select 1 from foos_comments_private.receipts where id=v_id and request_hash=v_hash)then return foos_comments_private.json_row(v_row);end if;
 raise exception 'This message ID is already used.';end if;
 if v_kind='emoji' and not v_enabled then raise exception 'That emoji is unavailable.';end if;
 if v_reply is not null and not exists(select 1 from public.foos_game_comments where id=v_reply and game_id=v_game_id)then raise exception 'That reply is unavailable.';end if;
 if not exists(select 1 from public.foos_players where id=v_player)then raise exception 'Choose a profile to comment.';end if;
 perform foos_comments_private.throttle(v_owner,true);
 insert into foos_comments_private.threads(game_id)values(v_game_id)on conflict do nothing;
 update foos_comments_private.threads set seq=seq+1 where game_id=v_game_id returning seq into v_seq;
 v_now:=clock_timestamp();
 select jsonb_build_object('phase',case when v_game.ended_at is null then 'live' else 'postgame'end,'scoreA',count(*)filter(where(case when 'own_goal'=any(flags)then case actor_side when 'a'then 'b'else 'a'end else actor_side end)='a'),'scoreB',count(*)filter(where(case when 'own_goal'=any(flags)then case actor_side when 'a'then 'b'else 'a'end else actor_side end)='b'),'elapsedMs',case when v_game.ended_at is not null then coalesce(max(elapsed_ms),0)else greatest(coalesce(max(elapsed_ms),0),floor(extract(epoch from(coalesce(v_game.paused_at,v_now)-v_game.started_at))*1000)-v_game.paused_ms,0)end,'gameRevision',v_game.revision,'lastGoalId',(select id from public.foos_goals where game_id=v_game_id order by elapsed_ms desc,occurred_at desc,id desc limit 1))into v_context from public.foos_goals where game_id=v_game_id;
 insert into public.foos_game_comments(id,game_id,owner_id,author_player_id,author_name,author_appearance,body,reply_to_id,created_at,change_seq,context,kind,emoji_id)
 select v_id,v_game_id,v_owner,v_player,name,appearance,v_body,v_reply,v_now,v_seq,v_context,v_kind,v_emoji from public.foos_players where id=v_player returning * into v_row;
 insert into foos_comments_private.receipts values(v_id,v_hash);
 return foos_comments_private.json_row(v_row);end;
$$;

create or replace function foos_comments_private.change(p_token text,p_id uuid,p_revision integer,p_body text) returns jsonb language plpgsql security definer set search_path='' as $$
 declare v_owner text:=foos_comments_private.owner(p_token);v_row public.foos_game_comments%rowtype;v_seq bigint;v_parent uuid;begin
 if p_body is not null and char_length(btrim(p_body,E' \n\r\t')) not between 1 and 500 then raise exception 'Write a comment of 1–500 characters.';end if;
 select * into v_row from public.foos_game_comments where id=p_id;
 if not found then raise exception 'Comment not found.';end if;
 select rivalry_id into v_parent from public.foos_games where id=v_row.game_id;
 perform 1 from public.foos_rivalries where id=v_parent and deleted_at is null for share;if not found then raise exception 'This game is no longer available.';end if;
 perform 1 from public.foos_games where id=v_row.game_id and deleted_at is null for share;if not found then raise exception 'This game is no longer available.';end if;
 if v_row.owner_id<>v_owner then raise exception 'Only the posting browser can change this comment.';end if;
 if v_row.kind='emoji' and p_body is not null then raise exception 'Emoji messages can only be removed.';end if;
 perform foos_comments_private.throttle(v_owner,false);
 update foos_comments_private.threads set seq=seq+1 where game_id=v_row.game_id returning seq into v_seq;
 update public.foos_game_comments set emoji_id=case when p_body is null then null else emoji_id end,body=case when p_body is null then null else btrim(p_body,E' \n\r\t')end,revision=revision+1,change_seq=v_seq,edited_at=case when p_body is null then edited_at else clock_timestamp()end,deleted_at=case when p_body is null then clock_timestamp()end where id=p_id and revision=p_revision and deleted_at is null returning * into v_row;
 if not found then raise exception 'This comment changed. Refresh and try again.';end if;
 return foos_comments_private.json_row(v_row);end;
$$;
commit;
