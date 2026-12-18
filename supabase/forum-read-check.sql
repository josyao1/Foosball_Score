-- Disposable database with the Forum migrations and test roster.
begin;
do $$
declare
  viewer uuid := (select id from public.foos_players where name='josh');
  other uuid := (select id from public.foos_players where name='brooks');
  older uuid := '00000000-0000-4000-8000-000000000001';
  newer uuid := '00000000-0000-4000-8000-000000000002';
  own_post uuid := gen_random_uuid();
  removed uuid := gen_random_uuid();
  reply uuid := gen_random_uuid();
  status jsonb;
begin
  insert into public.foos_forum_posts(id,author_id,owner_id,topic,body,created_at,last_activity,thread_id,deleted_at) values
    (older,other,'test','Discussion','Old',now(),now(),null,null),
    (newer,other,'test','Discussion','New',now(),now(),null,null),
    (own_post,viewer,'test','Discussion','Mine',now()+interval '1s',now(),null,null),
    (removed,other,'test','Discussion','[deleted]',now()+interval '2s',now(),null,now()),
    (reply,other,'test',null,'Reply',now()+interval '3s',now(),older,null);
  set local role anon;
  assert not has_table_privilege('foos_comments_private.forum_reads','select,insert,update,delete');
  perform public.foos_forum_status(viewer,own_post);
  perform public.foos_forum_status(viewer,reply);
  perform public.foos_forum_status(viewer,removed);
  status := public.foos_forum_status(viewer,older);
  assert status->>'seen' is null and status#>>'{latest,id}'=newer::text;
  assert public.foos_forum_status(viewer,newer)#>>'{seen,id}'=older::text;
  perform public.foos_forum_status(viewer,older);
  set local role authenticated;
  status := public.foos_forum_status(viewer);
  assert status#>>'{seen,id}'=newer::text and status->'seen'=status->'latest';
  assert public.foos_forum_status(other)->>'seen' is null;
end;
$$;
rollback;
