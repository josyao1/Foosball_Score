import {expect,it} from 'vitest';
import {backfillGame,backfillConflict,backfillRivalry, kickoff, type Backfill} from './backfill';
import {goalPlayer} from './participants';
import {hybridEloRatings} from './hybridElo';
import {score} from './stats';
import type {Rivalry} from './types';
const now = Date.parse('2026-12-17T20:00:00Z');
const players=['Josh','Aiden','Frank','Max'].map(name=>({id:name,name,created_at:''}));
const [j,a,f,m]=players;
const rivalry:Rivalry={id:'r',created_at:'',player_a:'Aiden',player_b:'Josh',members:{a:[a],b:[j]}};
function draft():Backfill {
  return {id:'old',date:'2026-12-08',time:'13:43',rosters:{Black:['Josh'],White:['Aiden']},
    goals:[...'jaj'.repeat(5)].map((side,i)=>({id:String(i),player:side==='j'?'Josh':'Aiden',at:`${Math.floor((i+1)/3)}:${['00','20','40'][(i+1)%3]}`,rung:'middle',flags:[]}))};
}
it('maps existing reversed sides, honors Pacific time and rates the result before later games',()=>{
 const d=draft(),r=backfillRivalry(d.rosters,players,[rivalry]);
 expect(r).toBe(rivalry);
 const g=backfillGame(d,r,now);
 expect(g.started_at).toBe('2026-12-08T21:43:00.000Z');
 expect(g.ended_at).toBe('2026-12-08T21:48:00.000Z');
 expect(g.goals[0].occurred_at).toBe('2026-12-08T21:43:20.000Z');
 expect(g.lineup?.black_side).toBe('b');
 expect(g.tournament).toBeUndefined();
 expect(score(g.goals)).toEqual({a:5,b:10});
 const later=backfillGame({...d,id:'later',time:'13:49'},r,now);
 const ratings=hybridEloRatings([later,g],[r],players,'all',now);
 const player=(id:string)=>ratings.impacts.get(id)!.changes.find(c=>c.player.id==='Josh')!;
 expect(player(g.id).delta).toBeGreaterThan(0);
 expect(player(later.id).before).toBe(player(g.id).after);
});
it('assigns doubles goals by player and rod, and credits own goals to the other team',()=>{
 const d=draft();
 d.rosters={Black:[j.id,f.id],White:[a.id,m.id]};
 d.goals[0].flags=['dunk','bank'];
 d.goals[1].flags=['own_goal'];
 d.goals[2].rung='defender';
 d.goals[2].player=f.id;
 const r=backfillRivalry(d.rosters,players,[]);
 const g=backfillGame(d,r,now);
 expect(g.goals[0].flags).toEqual(['dunk','bank']);
 expect(g.goals.slice(0,3).map(goal=>goalPlayer(goal,r))).toEqual(['Josh','Aiden','Frank']);
 expect(score(g.goals)).toEqual({a:11,b:4});
});
it('prevents overlapping players even across rivalries and allows consecutive games',()=>{
 const d=draft(),g=backfillGame(d,rivalry,now);
 const other={...rivalry,id:'another',members:{a:[f],b:[j]}};
 const existing={...g,id:'another',rivalry_id:other.id};
 expect(backfillConflict(g,rivalry,[existing],[other])).toBe(existing);
 expect(backfillConflict(g,rivalry,[{...existing,ended_at:g.started_at}],[other])).toBeUndefined();
 expect(backfillConflict(g,rivalry,[{...existing,deleted_at:'deleted'}],[other])).toBeUndefined();
});
it('rejects non-increasing times, ties, frozen history and future finishes',()=>{
 const d=draft();
 expect(()=>backfillGame({...d,date:'2026-12-06'},rivalry,now)).toThrow(/frozen/);
 expect(()=>backfillGame({...d,date:'2026-12-17',time:'11:59'},rivalry,now)).toThrow(/future/);
 expect(()=>backfillGame({...d,goals:d.goals.slice(0,2)},rivalry,now)).toThrow(/winner/);
 d.goals[1].at=d.goals[0].at;
 expect(()=>backfillGame(d,rivalry,now)).toThrow(/Goal 2/);
});
it('handles daylight saving time in Pacific regardless of the browser timezone',()=>{
 expect(()=>kickoff('2027-03-14','02:30')).toThrow(/daylight/);
 expect(kickoff('2027-03-14','03:30')).toBe(Date.parse('2027-03-14T10:30Z'));
 expect(kickoff('2027-11-07','02:30')).toBe(Date.parse('2027-11-07T10:30Z'));
});
