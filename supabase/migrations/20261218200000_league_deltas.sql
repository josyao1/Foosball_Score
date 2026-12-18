-- Keep v1 for older clients and for authoritative reconciliation. Trigger tokens
-- are top-level transaction ids. Compare visibility, not numerical order: two
-- writers can commit in the opposite order from when they got their ids.
begin;
create function foos_sync_private.core_changed() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform foos_sync_private.mark('core');
 return null;
end;$$;
revoke all on function foos_sync_private.core_changed() from public,anon,authenticated;
do $$declare t text;begin
 foreach t in array array['foos_players','foos_rivalries','foos_rivalry_members','foos_weekly_settings','foos_record_choices'] loop
  execute format('create trigger foos_core_changed after insert or update or delete on public.%I for each row execute function foos_sync_private.core_changed()',t);
 end loop;
end;$$;

create function public.foos_sync_delta(p_cursor text,p_manifest jsonb)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
 current_view txid_snapshot:=txid_current_snapshot();
 prior txid_snapshot;
 change record;
 item jsonb;
 result jsonb;
 versions jsonb:='{}';
 changed_games jsonb:='[]';
 catalog_token text;
begin
 if p_cursor is null or left(p_cursor,3)<>'v2:' or p_manifest is not null then
  return public.foos_sync_state(null,p_manifest)||jsonb_build_object('cursor','v2:'||current_view::text);
 end if;
 begin
  prior:=substr(p_cursor,4)::txid_snapshot;
 exception when invalid_text_representation or numeric_value_out_of_range then
  return '{"resync":true}'::jsonb;
 end;
 -- Rivalry archives/restores can change the set of games without touching
 -- the games themselves. Reconcile against the paired manifest in that case.
 if txid_snapshot_xmax(prior)>txid_snapshot_xmax(current_view) or exists(
   select from public.foos_sync_versions where key='core' and not txid_visible_in_snapshot(token::bigint,prior)
 ) then return '{"resync":true}'::jsonb;end if;
 select token into catalog_token from public.foos_sync_versions
 where key='catalog' and not txid_visible_in_snapshot(token::bigint,prior);
 for change in select substr(key,6)::uuid id, token from public.foos_sync_versions
   where key like 'game:%' and not txid_visible_in_snapshot(token::bigint,prior)
 loop
  select to_jsonb(g)||jsonb_build_object('goals',(
   select coalesce(jsonb_agg(to_jsonb(goal)-'game_id' order by elapsed_ms,occurred_at,id),'[]'::jsonb)
   from public.foos_goals goal where goal.game_id=g.id
  )) into item from public.foos_games g join public.foos_rivalries r on r.id=g.rivalry_id
  where g.id=change.id and g.deleted_at is null and r.deleted_at is null;
  versions:=versions||jsonb_build_object(change.id::text,change.token||':'||(item->>'revision'));
  if item is not null then changed_games:=changed_games||jsonb_build_array(item);end if;
 end loop;
 if versions='{}'::jsonb and catalog_token is null then
  return jsonb_build_object('cursor',p_cursor,'unchanged',true);
 end if;
 result:=jsonb_build_object('cursor','v2:'||current_view::text,'delta',versions,'games',changed_games);
 if catalog_token is not null then
  result:=result||jsonb_build_object('catalogVersion',catalog_token,'tournaments',
    (select coalesce(jsonb_agg(doc),'[]'::jsonb) from public.foos_tournaments));
 end if;
 return result;
end;$$;
revoke all on function public.foos_sync_delta(text,jsonb) from public;
grant execute on function public.foos_sync_delta(text,jsonb) to anon,authenticated;
commit;
