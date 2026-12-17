import {expect,it} from 'vitest';
import {leagueStats} from './leagueStats';
import type {Game,Rivalry,GoalFlag} from './types';
const rivals:Rivalry[]=[{id:'s',player_a:'Josh',player_b:'Brooks',created_at:''},{id:'t',player_a:'Josh and Brooks',player_b:'Andrew',created_at:''}];
const now=Date.parse('2026-12-02T20:00:00Z');
const game=(id:string,date:string,flags:GoalFlag[][]=[[],[]]):Game=>({id,rivalry_id:'s',revision:1,started_at:date,ended_at:new Date(Date.parse(date)+120000).toISOString(),goals:flags.map((flags,i)=>({id:String(i),actor_side:'a',rung:'attacker',flags,elapsed_ms:(i+1)*60000,occurred_at:''}))});
it('counts each goal once, retains unassigned team goals, and separates own goals from rungs',()=>{
 const g={...game('g','2026-12-01T21:00:00Z',[[],['dunk'],['bank'],['dunk','bank'],['own_goal','dunk']]),rivalry_id:'t'};
 const s=leagueStats([g],rivals,'all',now);
 expect(s).toMatchObject({played:1,goals:5,players:3,totalMs:300000,pace:1,formats:{uneven:1},rungs:{attacker:4},types:{regular:1,dunk:1,bank:1,combo:1,own:1}});
 expect(Object.values(s.types).reduce((a,b)=>a+b,0)).toBe(s.goals);
});
it('uses calendar week/month boundaries and rejects deleted, live, future and orphan games',()=>{
 const sunday=game('sun','2026-11-30T07:00:00Z'),monday=game('mon','2026-11-30T08:00:00Z'),dec=game('dec','2026-12-01T08:00:00Z');
 const all=[sunday,monday,dec,{...dec,id:'live',ended_at:null},{...dec,id:'deleted',deleted_at:'yes'},{...dec,id:'future',ended_at:'2027-01-01'},{...dec,id:'orphan',rivalry_id:'missing'},{...dec,id:'bad',ended_at:'invalid'}];
 expect(leagueStats(all,rivals,'all',now).played).toBe(3);
 const week=leagueStats(all,rivals,'week',now);expect(week.played).toBe(2);expect(week.days).toEqual([1,1,0,0,0,0,0]);expect(week.hours[0]).toBe(2);
 expect(leagueStats(all,rivals,'month',now).played).toBe(1);
 expect(leagueStats(all,[{...rivals[0],deleted_at:'yes'}],'all',now).played).toBe(0);
});
it('keeps timed denominators paired and reports empty data honestly',()=>{
 const untimed=game('u','2026-12-01T21:00:00Z');untimed.goals.forEach(g=>g.elapsed_ms=0);
 const s=leagueStats([untimed,game('t','2026-12-01T21:00:00Z')],rivals,'all',now);
 expect(s).toMatchObject({goals:4,timedGames:1,totalMs:120000,pace:1,medianMs:120000});
 expect(leagueStats([],rivals,'all',now)).toMatchObject({pace:null,medianMs:null,popular:null,busiest:null});
});
it('measures comebacks, close finishes and opening-goal wins from the actual score progression',()=>{
 const g=game('g','2026-12-01T21:00:00Z',Array.from({length:18},()=>[]));
 [...'bbbbaaaaaaaaaabbbb'].forEach((side,i)=>{g.goals[i].actor_side=side as 'a'|'b';});
 const s=leagueStats([g],rivals,'all',now);
 expect(s).toMatchObject({close:1,comebacks:1,decided:1,openerWins:0,openerGames:1,popular:['10–8',1]});
 const oneGoal=game('one','2026-12-01T21:00:00Z',[[]]);
 expect(leagueStats([oneGoal],rivals,'all',now).close).toBe(0);
});

it('orders the activity chart from Sunday and excludes the previous Saturday',()=>{
 const now=Date.parse('2026-12-28T23:00:00Z');
 const stats=leagueStats([game('sat','2026-12-27T07:55:00Z'),game('sun','2026-12-27T08:00:00Z'),game('mon','2026-12-28T22:00:00Z')],rivals,'week',now);
 expect(stats.dayLabels).toEqual(['Sun','Mon','Tue','Wed','Thu','Fri','Sat']);
 expect(stats.days).toEqual([1,1,0,0,0,0,0]);
 expect(stats.activity[0][0]).toBe(1);
 expect(stats.activity[1][14]).toBe(1);
});
