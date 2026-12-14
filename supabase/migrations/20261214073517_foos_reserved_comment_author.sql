-- The comment RPC snapshots the roster name for text, replies and emojis.
-- Guard new inserts only so old conversations can still be read and moderated.
create or replace function foos_comments_private.check_author()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if lower(btrim(new.author_name)) = 'emos' then
    raise exception 'Choose another profile to comment.' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function foos_comments_private.check_author() from public, anon, authenticated;

drop trigger if exists foos_check_comment_author on public.foos_game_comments;
create trigger foos_check_comment_author before insert on public.foos_game_comments
for each row execute function foos_comments_private.check_author();
