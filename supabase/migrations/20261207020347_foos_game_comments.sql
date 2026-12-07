-- Additive, no Auth configuration changes. Browser bearer tokens own comments.
begin;
create schema if not exists foos_comments_private;
revoke all on schema foos_comments_private from public;
grant usage on schema foos_comments_private to anon,authenticated;
create table public.foos_game_comments (
 id uuid primary key,game_id uuid not null references public.foos_games(id) on delete cascade,
 owner_id text not null,author_player_id uuid not null references public.foos_players(id),
 author_name text not null,author_appearance jsonb,body text,reply_to_id uuid references public.foos_game_comments(id),
 created_at timestamptz not null default clock_timestamp(),edited_at timestamptz,deleted_at timestamptz,
 revision integer not null default 1,change_seq bigint not null,context jsonb not null,
 check((deleted_at is not null and body is null) or (deleted_at is null and char_length(body) between 1 and 500))
);
create index foos_comments_history on public.foos_game_comments(game_id,created_at,id);
create index foos_comments_changes on public.foos_game_comments(game_id,change_seq);
create table foos_comments_private.threads(game_id uuid primary key references public.foos_games(id) on delete cascade,seq bigint not null default 0);
create table foos_comments_private.owners(id text primary key,posts timestamptz[] not null default '{}',mutations timestamptz[] not null default '{}');
create table foos_comments_private.receipts(id uuid primary key references public.foos_game_comments(id) on delete cascade,request_hash text not null);
alter table public.foos_game_comments enable row level security;
alter table foos_comments_private.threads enable row level security;
alter table foos_comments_private.owners enable row level security;
alter table foos_comments_private.receipts enable row level security;
revoke all on public.foos_game_comments from public,anon,authenticated;
revoke all on all tables in schema foos_comments_private from public,anon,authenticated;
grant select on public.foos_game_comments to anon,authenticated;
create policy foos_comments_read on public.foos_game_comments for select to anon,authenticated using (
 exists(select 1 from public.foos_games g join public.foos_rivalries r on r.id=g.rivalry_id where g.id=game_id and g.deleted_at is null and r.deleted_at is null)
);
create function foos_comments_private.json_row(c public.foos_game_comments) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('id',c.id,'gameId',c.game_id,'ownerId',c.owner_id,'authorPlayerId',c.author_player_id,'authorName',c.author_name,'authorAppearance',c.author_appearance,'body',c.body,'replyToId',c.reply_to_id,'createdAt',c.created_at,'editedAt',c.edited_at,'deletedAt',c.deleted_at,'revision',c.revision,'changeSeq',c.change_seq,'context',c.context);
$$;
create function foos_comments_private.active(p_game_id uuid) returns void language plpgsql stable set search_path='' as $$
 begin if not exists(select 1 from public.foos_games g join public.foos_rivalries r on r.id=g.rivalry_id where g.id=p_game_id and g.deleted_at is null and r.deleted_at is null) then raise exception 'This game is no longer available.';end if;end;
$$;
create function foos_comments_private.owner(p_token text) returns text language plpgsql immutable set search_path='' as $$
 begin if p_token is null or p_token !~ '^[a-f0-9]{64}$' then raise exception 'Comment ownership is unavailable on this browser.';end if;return encode(sha256(convert_to(p_token,'UTF8')),'hex');end;
$$;
create function foos_comments_private.throttle(p_owner text,p_post boolean) returns void language plpgsql set search_path='' as $$
 declare v foos_comments_private.owners%rowtype;n timestamptz:=clock_timestamp();begin
 insert into foos_comments_private.owners(id)values(p_owner)on conflict do nothing;
 select * into v from foos_comments_private.owners where id=p_owner for update;
 v.posts:=array(select x from unnest(v.posts)x where x>n-interval '1 minute');
 v.mutations:=array(select x from unnest(v.mutations)x where x>n-interval '1 minute');
 if p_post then
 if cardinality(v.posts)>=20 or exists(select 1 from unnest(v.posts)x where x>n-interval '3 seconds') then raise exception 'Wait a few seconds before sending another comment.';end if;
 v.posts:=array_append(v.posts,n);
 else if cardinality(v.mutations)>=60 then raise exception 'Too many changes. Try again in a minute.';end if;v.mutations:=array_append(v.mutations,n);end if;
 update foos_comments_private.owners set posts=v.posts,mutations=v.mutations where id=p_owner;
 end;
$$;
create function foos_comments_private.load(p_game_id uuid,p_before jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare result jsonb;begin perform foos_comments_private.active(p_game_id);
 with page as (select c.* from public.foos_game_comments c where game_id=p_game_id and (p_before is null or (created_at,id)<((p_before->>'createdAt')::timestamptz,(p_before->>'id')::uuid))order by created_at desc,id desc limit 50), first_row as(select * from page order by created_at,id limit 1)
 select jsonb_build_object('items',coalesce((select jsonb_agg(foos_comments_private.json_row(p)order by p.created_at,p.id)from page p),'[]'::jsonb),'earlier',(select case when exists(select 1 from public.foos_game_comments c where c.game_id=p_game_id and(c.created_at,c.id)<(f.created_at,f.id))then jsonb_build_object('createdAt',f.created_at,'id',f.id)end from first_row f),'watermark',coalesce((select seq from foos_comments_private.threads where game_id=p_game_id),0),'total',(select count(*)from public.foos_game_comments where game_id=p_game_id and deleted_at is null))into result;
 return result;end;
$$;
create function foos_comments_private.changes(p_game_id uuid,p_after bigint) returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare result jsonb;begin perform foos_comments_private.active(p_game_id);
 with page as(select * from public.foos_game_comments where game_id=p_game_id and change_seq>p_after order by change_seq limit 100)
 select jsonb_build_object('items',coalesce((select jsonb_agg(foos_comments_private.json_row(p)order by change_seq)from page p),'[]'::jsonb),'nextSequence',coalesce((select max(change_seq)from page),p_after),'hasMore',exists(select 1 from public.foos_game_comments where game_id=p_game_id and change_seq>coalesce((select max(change_seq)from page),p_after)),'total',(select count(*)from public.foos_game_comments where game_id=p_game_id and deleted_at is null))into result;return result;end;
$$;
create function foos_comments_private.refs(p_game_id uuid,p_ids uuid[]) returns jsonb language plpgsql stable security definer set search_path='' as $$
 begin perform foos_comments_private.active(p_game_id);if cardinality(p_ids)>50 then raise exception 'Too many references.';end if;
 return(select coalesce(jsonb_agg(foos_comments_private.json_row(c)),'[]'::jsonb)from public.foos_game_comments c where game_id=p_game_id and id=any(p_ids));end;
$$;
create function foos_comments_private.send(p_token text,p_input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
 declare v_owner text:=foos_comments_private.owner(p_token);v_id uuid:=(p_input->>'id')::uuid;v_game_id uuid:=(p_input->>'gameId')::uuid;v_player uuid:=(p_input->>'authorPlayerId')::uuid;v_reply uuid:=(p_input->>'replyToId')::uuid;v_body text:=btrim(p_input->>'body',E' \n\r\t');v_hash text;v_row public.foos_game_comments%rowtype;v_game public.foos_games%rowtype;v_parent uuid;v_seq bigint;v_context jsonb;v_now timestamptz;begin
 if v_id is null or v_game_id is null or v_player is null or v_body is null or char_length(v_body) not between 1 and 500 then raise exception 'Write a comment of 1–500 characters.';end if;
 v_hash:=encode(sha256(convert_to(jsonb_build_object('gameId',v_game_id,'authorPlayerId',v_player,'replyToId',v_reply,'body',v_body)::text,'UTF8')),'hex');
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
 if v_reply is not null and not exists(select 1 from public.foos_game_comments where id=v_reply and game_id=v_game_id)then raise exception 'That reply is unavailable.';end if;
 if not exists(select 1 from public.foos_players where id=v_player)then raise exception 'Choose a profile to comment.';end if;
 perform foos_comments_private.throttle(v_owner,true);
 insert into foos_comments_private.threads(game_id)values(v_game_id)on conflict do nothing;
 update foos_comments_private.threads set seq=seq+1 where game_id=v_game_id returning seq into v_seq;
 v_now:=clock_timestamp();
 select jsonb_build_object('phase',case when v_game.ended_at is null then 'live' else 'postgame'end,'scoreA',count(*)filter(where(case when 'own_goal'=any(flags)then case actor_side when 'a'then 'b'else 'a'end else actor_side end)='a'),'scoreB',count(*)filter(where(case when 'own_goal'=any(flags)then case actor_side when 'a'then 'b'else 'a'end else actor_side end)='b'),'elapsedMs',case when v_game.ended_at is not null then coalesce(max(elapsed_ms),0)else greatest(coalesce(max(elapsed_ms),0),floor(extract(epoch from(coalesce(v_game.paused_at,v_now)-v_game.started_at))*1000)-v_game.paused_ms,0)end,'gameRevision',v_game.revision,'lastGoalId',(select id from public.foos_goals where game_id=v_game_id order by elapsed_ms desc,occurred_at desc,id desc limit 1))into v_context from public.foos_goals where game_id=v_game_id;
 insert into public.foos_game_comments(id,game_id,owner_id,author_player_id,author_name,author_appearance,body,reply_to_id,created_at,change_seq,context)
 select v_id,v_game_id,v_owner,v_player,name,appearance,v_body,v_reply,v_now,v_seq,v_context from public.foos_players where id=v_player returning * into v_row;
 insert into foos_comments_private.receipts values(v_id,v_hash);
 return foos_comments_private.json_row(v_row);end;
$$;
create function foos_comments_private.change(p_token text,p_id uuid,p_revision integer,p_body text) returns jsonb language plpgsql security definer set search_path='' as $$
 declare v_owner text:=foos_comments_private.owner(p_token);v_row public.foos_game_comments%rowtype;v_seq bigint;v_parent uuid;begin
 if p_body is not null and char_length(btrim(p_body,E' \n\r\t')) not between 1 and 500 then raise exception 'Write a comment of 1–500 characters.';end if;
 select * into v_row from public.foos_game_comments where id=p_id;
 if not found then raise exception 'Comment not found.';end if;
 select rivalry_id into v_parent from public.foos_games where id=v_row.game_id;
 perform 1 from public.foos_rivalries where id=v_parent and deleted_at is null for share;if not found then raise exception 'This game is no longer available.';end if;
 perform 1 from public.foos_games where id=v_row.game_id and deleted_at is null for share;if not found then raise exception 'This game is no longer available.';end if;
 if v_row.owner_id<>v_owner then raise exception 'Only the posting browser can change this comment.';end if;
 perform foos_comments_private.throttle(v_owner,false);
 update foos_comments_private.threads set seq=seq+1 where game_id=v_row.game_id returning seq into v_seq;
 update public.foos_game_comments set body=case when p_body is null then null else btrim(p_body,E' \n\r\t')end,revision=revision+1,change_seq=v_seq,edited_at=case when p_body is null then edited_at else clock_timestamp()end,deleted_at=case when p_body is null then clock_timestamp()end where id=p_id and revision=p_revision and deleted_at is null returning * into v_row;
 if not found then raise exception 'This comment changed. Refresh and try again.';end if;
 return foos_comments_private.json_row(v_row);end;
$$;
revoke all on all functions in schema foos_comments_private from public,anon,authenticated;
grant execute on function foos_comments_private.load(uuid,jsonb),foos_comments_private.changes(uuid,bigint),foos_comments_private.refs(uuid,uuid[]),foos_comments_private.send(text,jsonb),foos_comments_private.change(text,uuid,integer,text)to anon,authenticated;
create function public.foos_load_comments(p_game_id uuid,p_before jsonb default null)returns jsonb language sql stable security invoker set search_path=''as $$select foos_comments_private.load(p_game_id,p_before)$$;
create function public.foos_comment_changes(p_game_id uuid,p_after bigint)returns jsonb language sql stable security invoker set search_path=''as $$select foos_comments_private.changes(p_game_id,p_after)$$;
create function public.foos_get_comment_references(p_game_id uuid,p_ids uuid[])returns jsonb language sql stable security invoker set search_path=''as $$select foos_comments_private.refs(p_game_id,p_ids)$$;
create function public.foos_send_comment(p_token text,p_input jsonb)returns jsonb language sql security invoker set search_path=''as $$select foos_comments_private.send(p_token,p_input)$$;
create function public.foos_change_comment(p_token text,p_id uuid,p_revision integer,p_body text)returns jsonb language sql security invoker set search_path=''as $$select foos_comments_private.change(p_token,p_id,p_revision,p_body)$$;
revoke all on function public.foos_load_comments(uuid,jsonb),public.foos_comment_changes(uuid,bigint),public.foos_get_comment_references(uuid,uuid[]),public.foos_send_comment(text,jsonb),public.foos_change_comment(text,uuid,integer,text)from public;
grant execute on function public.foos_load_comments(uuid,jsonb),public.foos_comment_changes(uuid,bigint),public.foos_get_comment_references(uuid,uuid[]),public.foos_send_comment(text,jsonb),public.foos_change_comment(text,uuid,integer,text)to anon,authenticated;
alter publication supabase_realtime add table public.foos_game_comments;
commit;
