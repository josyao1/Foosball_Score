import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { playerDivision } from './divisions';
import { hybridEloRatings } from './hybridElo';
import { lifetimeWins, playoffState, startPlayoffGame } from './playoffSeries';
import { promotedId, promotionView } from './promotion';
import { SEASON_ONE_START } from './seasonDates';
import { LocalRepository } from './storage';
import { eligible } from './tournaments';
import type { Game } from './types';

beforeEach(()=>{vi.useFakeTimers();vi.setSystemTime(SEASON_ONE_START-86400000)});
afterEach(()=>{vi.useRealTimers()});

function league(reverse=false) {
  let raw='';
  const names=reverse?['frank','aiden']:['aiden','frank'];
  const repo=new LocalRepository({getItem:()=>raw||null,setItem:(_,v)=>{raw=v}},{
    players:names.map(name=>({name,id:name,created_at:''})), games:[],
    rivalries:[{id:'pair',player_a:names[0],player_b:names[1],created_at:''}],
  });
  async function read(){
    const data=await repo.load();
    return {...data,...promotionView(data),saveGame:repo.saveGame.bind(repo),
      createTeamRivalry:repo.createTeamRivalry.bind(repo),saveTournament:repo.saveTournament.bind(repo)};
  }
  function finish(game:Game, name:string, count=10){
    vi.advanceTimersByTime(60000);
    const ended_at=new Date().toISOString();
    const actor_side=game.tournament!.a===name?'a':'b';
    return repo.saveGame({...game,ended_at,goals:Array.from({length:count},(_,i)=>({
      id:game.id+i,elapsed_ms:i*1000,occurred_at:ended_at,flags:[],rung:'attacker',actor_side,
    }))},{notifySlack:true});
  }
  return {repo,read,finish};
}

it.each([
  {reverse:true,results:'aaaa',winner:'aiden'},
  {reverse:false,results:'fafafaf',winner:'frank'},
  {reverse:true,results:'fffaaaa',winner:'aiden'},
])('rates every single and promotes only $winner after $results',async({reverse,results,winner})=>{
  const {read,finish}=league(reverse);
  let {game}=await startPlayoffGame(await read(),1);
  for(const [i,key] of [...results].entries()){
    const live=await read();
    expect(game.tournament?.number).toBe(i+1);
    expect((await startPlayoffGame(live,i+1)).created).toBe(false);
    expect(live.players?.some(p=>p.seasonOnePromoted)).toBe(false);
    const saved=await finish(game,key==='a'?'aiden':'frank');
    expect(saved.tournament?.notice).toContain('🏆 D1 promotion playoff · Game '+(i+1)+' of 7');
    if(i===5)expect(saved.tournament?.notice).toContain('Game 7 decides');
    if(i+1<results.length)game=(await startPlayoffGame(live,i+2,saved)).game;
    else expect(saved.tournament?.notice).toContain(winner+' wins the series 4–'+(i-3));
  }
  const store=await read();
  expect(playoffState(store)?.winner?.name).toBe(winner);
  expect(lifetimeWins(store,'aiden','frank')).toEqual(playoffState(store)?.series.wins);
  expect(store.tournaments).toEqual([]);
  expect(store.players?.filter(p=>p.seasonOnePromoted).map(p=>p.name)).toEqual([winner]);
  expect(store.games.filter(eligible)).toHaveLength(results.length);
  await expect(startPlayoffGame(store,results.length+1)).rejects.toThrow();
  for(const mode of ['solo','all','team'] as const) {
    const before=hybridEloRatings(store.games,store.rivalries,store.players,mode);
    const after=hybridEloRatings(store.games,store.rivalries,store.players,mode,SEASON_ONE_START);
    for(const g of store.games)expect(before.impacts.has(g.id)).toBe(mode!=='team');
    for(const p of store.players!){
      expect(playerDivision(p)).toBe('d2');
      expect(playerDivision(p,SEASON_ONE_START)).toBe(p.id===winner?'d1':'d2');
      const row=before.rows.find(r=>r.player.id===p.id)!;
      expect(row.records.singles.wins).toBe(p.id===winner?4:results.length-4);
      if(mode!=='team')expect(after.fit.ratings[p.id]).toBe(p.id===winner?1500:1300);
    }
  }
  expect(promotedId(store.playoff!,store.games.slice(1))).toBeUndefined();
  expect(promotedId(store.playoff!,store.games.map((g,i)=>i?g:{...g,ended_at:new Date(SEASON_ONE_START).toISOString()}))).toBeUndefined();
});

it('includes normal singles in lifetime wins but skips deleted, future, live and team results',async()=>{
  const {read,finish}=league(true);
  const g=await finish((await startPlayoffGame(await read(),1)).game,'frank');
  const {rivalries,players}=await read();
  const normal={...g,id:'normal',tournament:undefined};
  const team={...rivalries[0],id:'team',members:{a:[players![0],{id:'third',name:'third',created_at:''}],b:[players![1]]}};
  const games=[g,normal,{...normal,id:'live',ended_at:null},{...normal,id:'gone',deleted_at:g.ended_at},
    {...normal,id:'later',ended_at:new Date(Date.now()+10000).toISOString()},{...normal,id:'team',rivalry_id:'team'}];
  expect(lifetimeWins({games,rivalries:[...rivalries,team]},'aiden','frank')).toEqual([0,2]);
});

it('deletes the latest result, frees its game number and protects dependent games',async()=>{
  const {repo,read,finish}=league();
  const g=(await startPlayoffGame(await read(),1)).game;
  await expect(finish(g,'frank',9)).rejects.toThrow(/win by two/);
  const saved=await finish(g,'frank');
  const two=(await startPlayoffGame(await read(),2)).game;
  await expect(repo.deleteGame(saved)).rejects.toThrow(/latest/);
  await repo.discardGame(two);
  await repo.deleteGame(saved);
  expect(playoffState(await read())?.next).toBe(1);
  const replay=(await startPlayoffGame(await read(),1)).game;
  expect(replay.id).not.toBe(g.id);
  await repo.restoreGame((await repo.loadBacklog()).games[0]);
  expect(playoffState(await read())?.series.games).toHaveLength(1);
});

it('never allows skipping ahead or starting after the deadline',async()=>{
  const {read}=league();
  await expect(startPlayoffGame(await read(),2)).rejects.toThrow();
  vi.setSystemTime(SEASON_ONE_START);
  await expect(startPlayoffGame(await read(),1)).rejects.toThrow(/closed/);
});
