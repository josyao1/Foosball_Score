import { buildRecordBook } from './recordBook';
import { expect, it } from 'vitest';
import { tournamentRecords, tournamentResult } from './tournamentRecords';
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
it('counts completed Elo series upsets, preserving ties and ignoring unknown or other seeding',()=>{
  const first={...draw('upset'),seeding:'Elo' as const};
  const second={...draw('tied'),seeding:'Elo' as const};
  const random={...draw('random'),seeding:'Random' as const};
  const unknown=draw('old');
  const records=tournamentRecords([first,second,random,unknown],[result(first,'b',1),result(second,'b',2),result(random,'b',3),result(unknown,'b',4)]);
  expect(records.upsets.map(u=>[u.tournament.id,u.winnerSeed,u.loserSeed,u.gap])).toEqual([['tied',2,1,1],['upset',2,1,1]]);
  expect(tournamentRecords([first],[result(first,'a',1)]).upsets).toEqual([]);
});
it('requires a series win rather than one game and excludes forfeits',()=>{
  const t={...draw('best-of-three'),seeding:'Elo' as const,best:3};
  const first=result(t,'b',1);
  expect(tournamentRecords([t],[first]).upsets).toEqual([]);
  const second={...result(t,'b',2),id:'second',tournament:{...first.tournament!,number:2}};
  expect(tournamentRecords([t],[first,second]).upsets).toHaveLength(1);
  const forfeited={...t,forfeits:{[first.tournament!.match]:'a'}};
  expect(tournamentRecords([forfeited],[first]).upsets).toEqual([]);
});
it('persists seeding mode and draw order through local storage',async()=>{
  const t={...draw('stored'),seeding:'Elo' as const,revision:0};
  const values=new Map<string,string>();
  const repo=new LocalRepository({getItem:k=>values.get(k)??null,setItem:(k,v)=>{values.set(k,v);}},{games:[],rivalries:[],players:t.entries.map(p=>({id:p.id,name:p.name,created_at:date}))});
  await repo.saveTournament(t);
  const saved=(await repo.load()).tournaments![0];
  expect(saved.seeding).toBe('Elo');
  expect(saved.entries).toEqual(t.entries);
});
it('selects the largest seed gap from finished series in active tournaments',()=>{
  const t={...draw('four'),seeding:'Elo' as const,entries:['a','b','c','d'].map((id,i)=>({id,name:id,penalty:0,rating:1800-i*100}))};
  const m=bracket(t,[]).matches.find(m=>m.a==='a'&&m.b==='d')!;
  const g:Game={...result(draw('placeholder'),'b',1),id:'four-game',tournament:ticket(t,m,{id:'r',player_a:'a',player_b:'d',created_at:date,members:{a:[{id:'a',name:'a',created_at:date}],b:[{id:'d',name:'d',created_at:date}]}})};
  const smaller={...draw('smaller'),seeding:'Elo' as const};
  const records=tournamentRecords([t,smaller],[g,result(smaller,'b',2)]);
  expect(bracket(t,[g]).champion).toBeFalsy();
  expect(records.upsets.map(u=>[u.winner.id,u.loser.id,u.gap])).toEqual([['d','a',3]]);
  expect(tournamentRecords([t],[{...g,deleted_at:date}]).upsets).toEqual([]);
  expect(tournamentRecords([{...t,cancelled:true}],[g]).upsets).toEqual([]);
});

it('counts upset streaks by completed Elo series, carrying across tournaments and ending on a favorite win',()=>{
  const cups=['one','two','three','four','five'].map(id=>({...draw(id),best:3,seeding:'Elo' as const}));
  const games=cups.flatMap((cup,i)=>{
    const g=result(cup,i===3?'a':'b',i+1);
    return [g,{...g,id:g.id+'2',tournament:{...g.tournament!,number:2}}];
  });
  const streak=buildRecordBook(games.slice(0,-1),[{id:'r',player_a:'a',player_b:'b',created_at:date}],[],'all',Date.parse('2026-12-12'),cups)
    .find(r=>r.id==='upsetStreak')!;
  expect(streak.featured).toMatchObject({label:'b',value:3});
  expect(streak.featured!.gameIds).toHaveLength(6);
});

it('awards an Elo upset and title only to the deciding game of the series',()=>{
 const t: Tournament={...draw('cup'),best:3,seeding:'Elo'};
 const first=result(t,'b',1), last=result(t,'b',2);
 last.id='decider';
 last.tournament!.number=2;
 const games=[first,last];
 expect(tournamentResult(t,games,first)).toMatchObject({title:false,clinched:false,upset:undefined});
 expect(tournamentResult(t,games,last)).toMatchObject({title:true,seeds:{a:1,b:2},series:'2–0',upset:{winnerSeed:2,loserSeed:1}});
 expect(tournamentResult(t,[last],last)).toBeUndefined();
});
it('keeps the crown off the first grand final when a reset is required',()=>{
 const t={...draw('reset'),double:true};
 const games=['W1-0','G1-0','G2-0'].map((match,i)=>{
   const g=result(t,i===1?'b':'a',i+1);
   g.id=match;g.tournament!.match=match;
   return g;
 });
 expect(games.map(g=>tournamentResult(t,games,g)?.title)).toEqual([false,false,true]);
});
