-- Run against an isolated fixture with a populated roster after the forum migrations.
begin;
do $$
declare
  moderator uuid := (select player_id from foos_comments_private.forum_moderator);
  author uuid := (select id from public.foos_players where id<>moderator and lower(name)<>'emos' limit 1);
  player uuid := (select id from public.foos_players where id not in (moderator,author) and lower(name)<>'emos' limit 1);
  root uuid := gen_random_uuid();
  reply uuid := gen_random_uuid();
  owner_token text := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
  editor_token text := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
  result jsonb;
begin
  assert moderator is not null and author is not null and player is not null;
  set local role anon;
  perform public.foos_post_forum(owner_token,root,author,null,'Original');
  perform public.foos_post_forum(editor_token,reply,player,root,'Reply');
  assert public.foos_forum_feed(1)->0->>'moderatorId'=moderator::text;
  assert public.foos_forum_thread(reply)='[]'::jsonb;
  assert public.foos_forum_thread(gen_random_uuid())='[]'::jsonb;
  begin
    perform public.foos_post_forum(editor_token,root,player,null,'Unauthorized','{}',1);
    assert false, 'Other players must not be able to edit';
  exception when raise_exception then assert sqlerrm like 'Only the author%'; end;
  begin
    perform public.foos_post_forum(editor_token,root,author,null,'Other browser','{}',1);
    assert false, 'Author must have original token';
  exception when raise_exception then assert sqlerrm like 'Only the author%'; end;
  begin
    perform public.foos_post_forum(editor_token,reply,moderator,root,'Changed reply','{}',1);
    assert false, 'Moderation applies to roots only';
  exception when raise_exception then assert sqlerrm like 'Only the author%'; end;
  perform public.foos_post_forum(editor_token,root,moderator,null,'Correction','{}',1);
  perform public.foos_post_forum(editor_token,root,moderator,null,'Correction','{}',1);
  result := public.foos_forum_thread(root,owner_token)->0;
  assert result->>'body'='Correction' and result->>'authorId'=author::text;
  assert result->>'revision'='2' and result->>'owned'='true' and result->'replies'->0->>'body'='Reply';
  assert public.foos_forum_thread(root,editor_token)->0->>'owned'='false';
  begin
    perform public.foos_post_forum(editor_token,root,moderator,null,'Stale','{}',1);
    assert false, 'Stale revision must fail';
  exception when raise_exception then assert sqlerrm like 'This message changed%'; end;
  perform public.foos_post_forum(owner_token,root,author,null,'Final','{}',2);
  assert public.foos_forum_thread(root)->0->>'body'='Final';
end;
$$;
rollback;
