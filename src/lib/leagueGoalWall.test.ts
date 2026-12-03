import {expect,it} from 'vitest';
import {leagueGoalWall} from './leagueGoalWall';
import type {Game,Rivalry} from './types';
const rivals:Rivalry[]=[{id:'r',player_a:'Josh',player_b:'Brooks',created_at:''},{id:'t',player_a:'Josh and Brooks',player_b:'Andrew',created_at:''}];
const game=(id:string,rivalry_id='r'):Game=>({id,rivalry_id,revision:1,started_at:'2026-12-01T20:00:00Z',ended_at:'2026-12-01T20:10:00Z',goals:[{id:'1',actor_side:'a',rung:'attacker',flags:[],elapsed_ms:60000,occurred_at:'2026-12-01T20:01:00Z'},{id:'2',actor_side:'b',rung:'goalie',flags:['own_goal'],elapsed_ms:120000,occurred_at:'2026-12-01T20:02:00Z'}]});
it('orders newest first using recorded times, and own goals keep their actual actor',()=>{
 const older=game('old'),newer={...game('new'),started_at:'2026-12-02T20:00:00Z',ended_at:'2026-12-02T20:10:00Z',goals:game('new').goals.map(g=>({...g,occurred_at:''}))};
 const entries=leagueGoalWall([newer,older],rivals,[]);
 expect(entries.map(e=>`${e.game.id}:${e.goal.id}`)).toEqual(['new:2','new:1','old:2','old:1']);
 expect(entries[0].player?.id).toBe('brooks');
});
it('does not invent legacy team scorers and uses recorded lineups and current jersey settings',()=>{
 const team=game('team','t');team.goals[1]={...team.goals[1],actor_side:'a',lineup:{a:{attack:'josh',defense:'brooks'},b:{attack:'andrew',defense:'andrew'}}};
 const registry=[{id:'brooks',name:'Brooks',created_at:'',appearance:{color:'#112233',trim:'#ffffff',lettering:'#ffffff',letters:'B',subtitle:''}}];
 const entries=leagueGoalWall([team],rivals,registry);
 expect(entries[0].player?.appearance?.color).toBe('#112233');
 expect(entries[1].player).toBeNull();
 expect(entries[1].team).toBe('Josh & Brooks');
 expect(leagueGoalWall([{...team,ended_at:null},{...team,deleted_at:'yes'},{...team,rivalry_id:'missing'}],rivals,registry)).toEqual([]);
});
