-- Keep both names and scores together when presenting the winner first.
-- Only future notifications change; sent messages and prepared retries stay intact.
create function foos_private.slack_score_line(label_a text,label_b text,sa integer,sb integer)
returns text language sql immutable set search_path='' as $$
 select format('⚽ Final: %s %s–%s %s%s',
  foos_private.slack_text(case when sb>sa then label_b else label_a end),
  greatest(sa,sb),least(sa,sb),
  foos_private.slack_text(case when sb>sa then label_a else label_b end),
  case when sa=sb then ' (draw)' else '' end);
$$;
revoke all on function foos_private.slack_score_line(text,text,integer,integer) from public,anon,authenticated;

-- Patch just the score-line expression; preserve queue, opt-out and retry behavior.
do $patch$
declare definition text;
 old_expression text := $old$format('⚽ Final: %s %s–%s %s%s',foos_private.slack_text(coalesce(label_a,r.player_a)),sa,sb,foos_private.slack_text(coalesce(label_b,r.player_b)),case when sa=sb then ' (draw)' else '' end)$old$;
 new_expression text := 'foos_private.slack_score_line(coalesce(label_a,r.player_a),coalesce(label_b,r.player_b),sa,sb)';
begin
 definition:=pg_get_functiondef('foos_private.enqueue_slack(uuid)'::regprocedure);
 if position(old_expression in definition)=0 then
  raise exception 'Unexpected Slack enqueue definition; no changes applied';
 end if;
 execute replace(definition,old_expression,new_expression);
end;
$patch$;
