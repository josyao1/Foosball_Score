import {afterEach, expect, it, vi} from 'vitest';
import {LocalRepository} from './storage';
import {trainingTime, elapsedTraining} from './training';
import {buildLeaderboards} from './leaderboard';
import {leagueStats} from './leagueStats';

const players=['a','b','c'].map(id=>({id,name:id,created_at:'2026-01-01'}));
function repository(){
  let raw='';
  return new LocalRepository({getItem:()=>raw,setItem:(_,s)=>{raw=s;}},{games:[],rivalries:[],players});
}
const start={kind:'start',id:'s',players:['a','b']} as const;
afterEach(()=>{vi.useRealTimers();});
it('keeps a shared diary on the active clock and credits only finished time',async()=>{
  const repo=repository(),now=Date.parse('2026-12-19T17:00:00Z');
  vi.useFakeTimers().setSystemTime(now);
  const session=await repo.saveTraining({...start,players:[...start.players]});
  vi.advanceTimersByTime(60000);
  expect(elapsedTraining(session!)).toBe(60000);
  await repo.saveTraining({kind:'pause',id:'s'});
  vi.advanceTimersByTime(20000);
  const note={kind:'note',id:'s',noteId:'a',body:'  wall passes '} as const;
  await repo.saveTraining(note);
  await repo.saveTraining(note);
  expect(await repo.loadTrainingNotes('s')).toMatchObject([{body:'wall passes',elapsed_ms:60000}]);
  await repo.saveTraining({kind:'resume',id:'s'});
  vi.advanceTimersByTime(120000);
  expect(trainingTime((await repo.load()).training)).toBe(0);
  await repo.saveTraining({kind:'finish',id:'s'});
  const {training,games,rivalries}=await repo.load();
  expect(games).toEqual([]);
  expect(rivalries).toEqual([]);
  expect(trainingTime(training)).toBe(180000);
  expect(trainingTime(training,'a')).toBe(180000);
  expect(trainingTime(training,'b')).toBe(180000);
  expect(trainingTime(training,'c')).toBe(0);
  expect(trainingTime(training,'b',Date.now()+1)).toBe(0);
  expect(trainingTime(training,'b',now,Date.now()-1)).toBe(0);
  const stats=leagueStats([],[],'all',Date.now(),training);
  expect(stats).toMatchObject({totalMs:180000,played:0,goals:0,pace:null});
  const boards=buildLeaderboards([],[],players,'week',Date.now(),training);
  expect(boards.time.map(r=>r.value)).toEqual([180000,180000,0]);
  expect(Object.entries(boards).filter(([k])=>k!=='time').every(([,v])=>v.every(r=>r.value===0))).toBe(true);
  await expect(repo.saveTraining(note)).rejects.toThrow(/no longer active/);
});
it('blocks overlapping and empty rosters, allows discarding a false start and finishing while paused',async()=>{
  vi.useFakeTimers();
  const repo=repository();
  for(const roster of [[],['a','a'],['missing']])await expect(repo.saveTraining({...start,players:roster})).rejects.toThrow();
  await repo.saveTraining({...start,players:['a']});
  await expect(repo.saveTraining({...start,id:'other',players:['a','b']})).rejects.toThrow(/already training/);
  await repo.saveTraining({kind:'discard',id:'s'});
  expect((await repo.load()).training).toHaveLength(0);
  await repo.saveTraining({...start,players:['a']});
  vi.advanceTimersByTime(10000);
  await repo.saveTraining({kind:'pause',id:'s'});
  vi.advanceTimersByTime(20000);
  await repo.saveTraining({kind:'finish',id:'s'});
  expect(trainingTime((await repo.load()).training)).toBe(10000);
});

it('restricts the entire diary without hiding the session or affecting play time',async()=>{
  const repo=repository();
  await repo.saveTraining({...start,players:['a','b'],membersOnly:true,playerId:'a'});
  await repo.saveTraining({kind:'note',id:'s',playerId:'b',noteId:'n',body:'new drill'});
  expect(await repo.loadTrainingNotes('s')).toEqual([]);
  expect(await repo.loadTrainingNotes('s','c')).toEqual([]);
  expect(await repo.loadTrainingNotes('s','a')).toMatchObject([{body:'new drill'}]);
  const share={kind:'visibility',id:'s',membersOnly:false} as const;
  await expect(repo.saveTraining({...share,playerId:'c'})).rejects.toThrow(/members/);
  await repo.saveTraining({kind:'finish',id:'s',playerId:'a'});
  const before=await repo.load();
  await repo.saveTraining({...share,playerId:'b'});
  expect(await repo.loadTrainingNotes('s','c')).toMatchObject([{body:'new drill'}]);
  expect((await repo.load()).training).toEqual([{...before.training![0],members_only:false}]);
});
