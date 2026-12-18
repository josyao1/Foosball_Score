begin;
-- Keep the original claim check and handicap exclusion. History needs scoring
-- order and lineup attribution, but not goal UUIDs or full catalog settings.
create function public.foos_slack_story_compact(p_id uuid,p_token uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.foos_slack_outbox where id=p_id and status='claimed'
 and claim_token=p_token and claimed_until>clock_timestamp() and story_snapshot is not null and not story_prepared) then return null;end if;
 return jsonb_build_object(
   'rivalries',(select coalesce(jsonb_agg(public.foos_rivalry_json(id) order by created_at,id),'[]'::jsonb)
                from public.foos_rivalries where deleted_at is null),
   'games',(select coalesce(jsonb_agg(jsonb_build_array(
       g.id,g.rivalry_id,g.started_at,g.ended_at,g.paused_at,coalesce(g.paused_ms,0),g.revision,
       (select coalesce(jsonb_agg(jsonb_build_array(
          goal.elapsed_ms,goal.actor_side,goal.rung,goal.flags,goal.lineup
        ) order by goal.elapsed_ms,goal.occurred_at,goal.id),'[]'::jsonb)
        from public.foos_goals goal where goal.game_id=g.id)
     ) order by g.started_at,g.id),'[]'::jsonb)
     from public.foos_games g join public.foos_rivalries r on r.id=g.rivalry_id
     where g.deleted_at is null and r.deleted_at is null and g.ended_at is not null
       and (g.tournament->'start' is null or g.tournament->'start'='{"a":0,"b":0}'::jsonb))
 );
end;$$;
revoke all on function public.foos_slack_story_compact(uuid,uuid) from public,anon,authenticated;
grant execute on function public.foos_slack_story_compact(uuid,uuid) to service_role;
commit;
