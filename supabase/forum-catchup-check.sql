-- Only run on an empty isolated fixture with a roster.
begin;
do $$
declare
  a uuid:=(select player_id from foos_comments_private.forum_moderator);
  b uuid:=(select id from public.foos_players where id<>a limit 1);
  x uuid:=gen_random_uuid(); y uuid:=gen_random_uuid();
  z uuid:=gen_random_uuid(); r uuid:=gen_random_uuid();
  feed jsonb;
begin
  set local role anon;
  perform public.foos_post_forum(repeat('a',64),x,b,null,'One');
  perform public.foos_forum_status(a,x);
  assert public.foos_forum_catchup(a,'{}',false)='false';
  perform public.foos_post_forum(repeat('b',64),y,b,null,'Two');
  perform public.foos_post_forum(repeat('c',64),z,b,x,'Reply');
  assert jsonb_array_length(public.foos_forum_catchup(a,'{}',true))=2;
  assert public.foos_forum_catchup(b,'{}',false)='false';
  assert public.foos_forum_catchup(a,array[y],true)=jsonb_build_array(z);
  perform public.foos_post_forum(repeat('d',64),r,b,x,'Later');
  assert public.foos_forum_catchup(a,array[z],true)=jsonb_build_array(r);
  assert public.foos_forum_catchup(a,array[x],true)=jsonb_build_array(r);
  feed:=public.foos_forum_board(null,false,null);
  assert feed->'threads'->0->>'moderatorId'=a::text;
  assert feed->'threads'->0->'replies'->0->>'body'='';
  assert feed->'threads'->0->'replies'->1->>'body'='Later';
  assert public.foos_forum_board(null,false,feed->>'version')->>'unchanged'='true';
  assert public.foos_forum_board(null,true,null)->'threads'->0->'replies'->0->>'body'='Reply';
  assert public.foos_forum_catchup(a,array[y,r],false)='false';
end;
$$;
rollback;
