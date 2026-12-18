-- Run only against a disposable database with the forum test roster.
begin;
do $$
declare
  moderator uuid := (select player_id from foos_comments_private.forum_moderator);
  author uuid := (select id from public.foos_players where name='brooks');
  other_player uuid := (select id from public.foos_players where name='chris');
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  reply uuid := gen_random_uuid();
  token text := repeat('a',64);
  other_token text := repeat('b',64);
  mod_token text := repeat('d',64);
  old_latest jsonb;
  stub jsonb;
begin
  assert author is not null and moderator is not null and other_player is not null;
  set local role anon;
  old_latest := public.foos_forum_latest(null);
  perform public.foos_post_forum(token,a,author,null,'private body','{"title":"private title","clip":"https://example.com/clip"}');
  perform public.foos_post_forum(other_token,reply,other_player,a,'survives');
  perform public.foos_set_forum_pin(mod_token,a,moderator,true);
  begin
    perform public.foos_delete_forum(other_token,a,author,1);
    raise exception 'Wrong browser accepted';
  exception when raise_exception then assert sqlerrm like 'Only the author%'; end;
  begin
    perform public.foos_delete_forum(token,a,other_player,1);
    raise exception 'Wrong player accepted';
  exception when raise_exception then assert sqlerrm like 'Only the author%'; end;
  begin
    perform public.foos_delete_forum(token,a,author,2);
    raise exception 'Stale request accepted';
  exception when raise_exception then assert sqlerrm like 'This message changed%'; end;
  perform public.foos_delete_forum(token,a,author,1);
  perform public.foos_delete_forum(token,a,author,1);
  stub:=public.foos_forum_thread(a)->0;
  assert stub->>'removed'='true' and stub->>'title' is null and stub->>'clip' is null and stub->>'pinnedAt' is null;
  assert stub->>'body'='[deleted]' and stub->>'authorId' is null and stub#>>'{replies,0,body}'='survives';
  assert public.foos_forum_latest(null) is not distinct from old_latest;
  begin
    perform public.foos_post_forum(repeat('c',64),c,author,a,'Too late');
    raise exception 'Reply on deleted post';
  exception when raise_exception then assert sqlerrm like 'This message is no longer available%'; end;
  begin
    perform public.foos_set_forum_pin(mod_token,a,moderator,true);
    raise exception 'Pinned removed post';
  exception when raise_exception then assert sqlerrm like 'This message is no longer available%'; end;
  begin
    perform public.foos_delete_forum(token,reply,author,1);
    raise exception 'Post owner deleted another player’s reply';
  exception when raise_exception then assert sqlerrm like 'Only the author%'; end;
  perform public.foos_delete_forum(mod_token,reply,moderator,1);
  assert public.foos_forum_thread(a)='[]'::jsonb;
  perform public.foos_post_forum(repeat('e',64),b,author,null,'second');
  perform public.foos_post_forum(repeat('f',64),c,other_player,b,'own reply');
  perform public.foos_delete_forum(repeat('f',64),c,other_player,1);
  assert public.foos_forum_thread(b)#>'{0,replies}'='[]'::jsonb;
  perform public.foos_delete_forum(mod_token,b,moderator,1);
  assert public.foos_forum_thread(b)='[]'::jsonb;
  assert public.foos_forum_feed(16)='[]'::jsonb;
end;
$$;
rollback;
