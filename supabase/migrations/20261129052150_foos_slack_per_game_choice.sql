-- Preserve all existing validation and locking. Older clients keep the v2 path.
-- A skipped first finish is marked seen in the SAME transaction as its result,
-- before any outbox insert or sender wake-up can happen.
do $$
declare definition text; signature text := 'public.foos_save_game_v2(uuid,uuid,timestamptz,timestamptz,integer,jsonb,jsonb)';
 hook text := 'perform foos_private.enqueue_slack(p_id);';
begin
 definition := pg_get_functiondef(signature::regprocedure);
 if (length(definition)-length(replace(definition,hook,'')))/length(hook) <> 1
  or position('p_lineup jsonb DEFAULT NULL::jsonb)' in definition)=0 then
  raise exception 'Unexpected save function shape: %',signature;
 end if;
 definition := replace(definition,'FUNCTION public.foos_save_game_v2(', 'FUNCTION public.foos_save_game_v3(');
 definition := replace(definition,'p_lineup jsonb DEFAULT NULL::jsonb)', 'p_lineup jsonb DEFAULT NULL::jsonb, p_notify_slack boolean DEFAULT true)');
 definition := replace(definition,hook,$body$
 if p_notify_slack is false then
  update public.foos_games set slack_first_finalized_at=clock_timestamp()
   where id=p_id and ended_at is not null and slack_first_finalized_at is null;
 else
  perform foos_private.enqueue_slack(p_id);
 end if;
 $body$);
 execute definition;
end;$$;
revoke all on function public.foos_save_game_v3(uuid,uuid,timestamptz,timestamptz,integer,jsonb,jsonb,boolean) from public;
-- Same deliberately shared scoring access as v2; no new direct table access.
grant execute on function public.foos_save_game_v3(uuid,uuid,timestamptz,timestamptz,integer,jsonb,jsonb,boolean) to anon,authenticated,service_role;
