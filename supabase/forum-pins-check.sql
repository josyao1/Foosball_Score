-- Run against an isolated fixture with a populated roster after all forum migrations.
begin;
do $$
declare
  moderator uuid := (select player_id from foos_comments_private.forum_moderator);
  author uuid := (select id from public.foos_players where id<>moderator and lower(name)<>'emos' limit 1);
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  reply uuid := gen_random_uuid();
  token text := repeat('d',64);
  before_pin jsonb;
  prior_latest jsonb;
begin
  assert moderator is not null and author is not null;
  set local role anon;
  perform public.foos_post_forum(repeat('a',64),a,author,null,'First');
  perform public.foos_post_forum(repeat('b',64),b,author,null,'Second','{"topic":"Strategy"}');
  perform public.foos_post_forum(repeat('c',64),c,author,null,'Latest');
  perform public.foos_post_forum(repeat('e',64),reply,author,c,'Reply');
  before_pin := public.foos_forum_thread(a)->0;
  prior_latest := public.foos_forum_latest(moderator);
  begin
    perform public.foos_set_forum_pin(token,a,author,true);
    assert false, 'The author alone cannot pin.';
  exception when raise_exception then assert sqlerrm like 'Only the forum moderator%'; end;
  begin
    perform public.foos_set_forum_pin(token,reply,moderator,true);
    assert false, 'Cannot pin a reply.';
  exception when raise_exception then assert sqlerrm like 'This discussion is unavailable%'; end;
  perform public.foos_set_forum_pin(token,a,moderator,true);
  perform public.foos_set_forum_pin(token,b,moderator,true);
  perform public.foos_set_forum_pin(token,a,moderator,true);
  assert public.foos_forum_feed(1)->0->>'id'=b::text;
  assert public.foos_forum_feed(2)->1->>'id'=a::text;
  assert public.foos_forum_feed(1,'Discussion')->0->>'id'=a::text;
  assert public.foos_forum_thread(a)->0->>'pinnedAt' is not null;
  assert public.foos_forum_latest(moderator)=prior_latest;
  begin
    perform public.foos_reorder_forum_pins(token,author,array[b,a],array[a,b]);
    assert false, 'Only the moderator can reorder.';
  exception when raise_exception then assert sqlerrm like 'Only the forum moderator%'; end;
  begin
    perform public.foos_reorder_forum_pins(token,moderator,array[b,a],array[a,a]);
    assert false, 'Cannot duplicate a pin.';
  exception when raise_exception then assert sqlerrm like 'Pins changed%'; end;
  perform public.foos_reorder_forum_pins(token,moderator,array[b,a],array[a,b]);
  perform public.foos_reorder_forum_pins(token,moderator,array[b,a],array[a,b]);
  assert public.foos_forum_feed(2)->0->>'id'=a::text;
  assert public.foos_forum_index(2,null,null,'{}',null,null)->'threads'->1->>'id'=b::text;
  assert public.foos_forum_latest(moderator)=prior_latest;
  begin
    perform public.foos_reorder_forum_pins(token,moderator,array[b,a],array[b,a]);
    assert false, 'Cannot overwrite another reorder.';
  exception when raise_exception then assert sqlerrm like 'Pins changed%'; end;
  perform public.foos_set_forum_pin(token,b,moderator,false);
  assert public.foos_forum_feed(1)->0->>'id'=a::text;
  perform public.foos_set_forum_pin(token,a,moderator,false);
  assert public.foos_forum_thread(a)->0=before_pin;
  assert public.foos_forum_feed(1)->0->>'id'=c::text;
end;
$$;
rollback;
