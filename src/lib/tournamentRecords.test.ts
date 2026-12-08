import { expect, it } from 'vitest';
import { tournamentRecords } from './tournamentRecords';
import { bracket, ticket, type Tournament } from './tournaments';
import { LocalRepository } from './storage';
import type { Game } from './types';
const date = '2026-12-07T12:00:00Z';
function draw(id: string): Tournament {
  return { id, revision: 1, name: id, created: date, double: false, best: 1, rounds: {}, forfeits: {}, entries: ['a','b'].map(id => ({id,name:id,penalty:0,rating:1500})) };
}
function result(t: Tournament, winner: 'a'|'b', day: number): Game {
  const m = bracket(t, []).matches.find(m => m.ready)!;
  const created_at = `2026-12-${String(day).padStart(2,'0')}T12:00:00Z`;
  return { id:t.id+'-game', rivalry_id:'r',revision:1,started_at:created_at,ended_at:created_at,
    tournament:ticket(t,m,{id:'r',player_a:'a',player_b:'b',created_at:date,members:{a:[{id:'a',name:'a',created_at:date}],b:[{id:'b',name:'b',created_at:date}]}}),
    goals:[{id:'g',actor_side:winner,rung:'attacker',flags:[],elapsed_ms:1000,occurred_at:created_at}] };
}
it('ranks titles and tracks both streaks, resets losses and preserves tied dominant runs', () => {
  const draws = ['one','two','three','four'].map(draw);
  const games = draws.map((t,i)=>result(t, i===2?'b':'a',i+1));
  const r = tournamentRecords(draws, games);
  expect(r.leaderboard.map(p=>[p.player.id,p.titles,p.gameStreak,p.titleStreak])).toEqual([['a',3,2,2],['b',1,1,1]]);
  expect(r.dominant).toHaveLength(4);
  expect(r.dominant.every(x=>x.margin===1&&x.played===1)).toBe(true);
});
it('excludes cancelled and deleted draws and counts no titles for active draws', () => {
  const a=draw('a'), b={...draw('b'),cancelled:true}, c={...draw('c'),deleted_at:date};
  expect(tournamentRecords([a,b,c],[result({...b,cancelled:false},'a',1),result({...c,deleted_at:undefined},'b',2)]).leaderboard.map(p=>p.titles)).toEqual([0,0]);
  expect(tournamentRecords([],[]).dominant).toEqual([]);
});
it('removes handicap points from dominant-run margins', () => {
  const t=draw('handicap'), g=result(t,'a',1);
  g.tournament!.start={a:3,b:0};
  expect(tournamentRecords([t],[g]).dominant[0].margin).toBe(1);
});
it('deletes a tournament and all its linked games atomically, rejecting stale requests', async () => {
  const t=draw('delete'), other=draw('keep'), game=result(t,'a',1), keep=result(other,'b',2);
  const values=new Map<string,string>();
  const repo=new LocalRepository({getItem:k=>values.get(k)??null,setItem:(k,v)=>{values.set(k,v);}}, {tournaments:[t,other],games:[game,keep],rivalries:[{id:'r',player_a:'a',player_b:'b',created_at:date}]});
  await expect(repo.deleteTournament({...t,revision:0})).rejects.toThrow(/changed/);
  expect((await repo.load()).games).toHaveLength(2);
  await repo.deleteTournament(t);
  const data=await repo.load();
  expect(data.games.map(g=>g.id)).toEqual([keep.id]);
  expect(data.tournaments?.find(x=>x.id===t.id)?.deleted_at).toBeTruthy();
  expect(tournamentRecords(data.tournaments!,data.games).leaderboard[0].player.id).toBe('b');
  await expect(repo.restoreGame({...game,revision:2,deleted_at:date})).rejects.toThrow(/tournament bracket/);
});
