-- Disposable database only. Exercise the real game save path with Slack disabled.
begin;
do $$
declare
 t uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); r2 uuid:=gen_random_uuid();
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid();
 team1 text:=least(a,b)::text||'+'||greatest(a,b)::text;
 team2 text:=least(c,d)::text||'+'||greatest(c,d)::text;
 link jsonb; game jsonb; goal jsonb; rev int;
begin
 insert into foos_players(id,name) values (a,'Cup Red'),(b,'Cup Blue'),(c,'Cup Green'),(d,'Cup Black');
 r:=(public.foos_create_team_rivalry(array[c,d],array[a])->>'id')::uuid;
 r2:=(public.foos_create_team_rivalry(array[a,b],array[c,d])->>'id')::uuid;
 insert into foos_tournaments values(t,jsonb_build_object('id',t,'revision',1,'doubles',true,'best',3,'rounds','{}'::jsonb,'forfeits','{}'::jsonb,
   'entries',jsonb_build_array(jsonb_build_object('id',team1,'penalty',0),jsonb_build_object('id',team2,'penalty',0))));
 link:=jsonb_build_object('id',t,'match','W1-0','number',1,'a',team2,'b',team1,'out',b,'start','{"a":0,"b":0}'::jsonb);
 game:=jsonb_build_object('id',gen_random_uuid(),'revision',0,'rivalry_id',r,'started_at','2026-12-16T10:00:00Z',
    'lineup',foos_default_lineup(r),'goals','[]'::jsonb,'tournament',link);
 begin
   perform foos_tournament_game(jsonb_set(game,'{tournament,out}',to_jsonb(a)),1,false);
   raise exception 'Incorrect absence accepted';
 exception when others then if sqlerrm <> 'Wrong tournament rivalry' then raise;end if; end;
 begin
   perform foos_tournament_game(jsonb_set(game,'{tournament,match}','"W2-0"'),1,false);
   raise exception 'Invalid slot accepted';
 exception when others then if sqlerrm <> 'No matching open doubles series' then raise;end if; end;
 rev:=foos_tournament_game(game,1,false);
 game:=jsonb_set(game,'{revision}',to_jsonb(rev));
 begin
   perform foos_tournament_game(game #- '{tournament,out}',2,false);
   raise exception 'Absence changed after kickoff';
 exception when others then if sqlerrm <> 'Game link is fixed' then raise;end if; end;
 goal:=jsonb_build_object('id',gen_random_uuid(),'actor_side','b','rung','goalie','flags','[]'::jsonb,
   'elapsed_ms',1000,'occurred_at','2026-12-16T10:00:01Z','lineup',foos_default_lineup(r));
 game:=game||jsonb_build_object('goals',jsonb_build_array(goal));
 rev:=foos_tournament_game(game,2,false);
 perform foos_tournament_game(game||jsonb_build_object('revision',rev,'ended_at','2026-12-16T10:00:03Z'),3,false);
 if not exists(select from foos_games where id=(game->>'id')::uuid and tournament=link
   and lineup#>>'{b,attack}'=a::text and lineup#>>'{b,defense}'=a::text and ended_at is not null)
 then raise exception 'Incorrect solo positions or link';end if;
 link:=(link-'out')||jsonb_build_object('a',team1,'b',team2,'number',2);
 perform foos_tournament_game(jsonb_build_object('id',gen_random_uuid(),'revision',0,'rivalry_id',r2,
    'started_at','2026-12-16T10:10:00Z','lineup',foos_default_lineup(r2),'goals','[]'::jsonb,'tournament',link),4,false);
end;$$;
rollback;
