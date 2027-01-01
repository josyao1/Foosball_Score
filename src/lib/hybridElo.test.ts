import { describe, expect, it } from 'vitest';
import { hybridEloRatings, standardEloUpdate, startingElo } from './hybridElo';
import { projectLiveElo, projectSoloElo } from './eloProjection';
import { weeklyImpactGames } from './elo';
import { eloExplanation } from './eloExplanation';
import type { EloCalibration, FrozenModeSnapshot } from './hybridEloTypes';
import type { Game, Player, Rivalry } from './types';

const date='2026-12-09T20:00:00Z',now=Date.parse(date);
const player=(id:string):Player=>({id,name:id,created_at:''});
const rivalry=(id:string,a:string[],b:string[]):Rivalry=>({
 id,player_a:a.join(' and '),player_b:b.join(' and '),created_at:'',
 members:{a:a.map(player),b:b.map(player)},
});
function match(id:string,rid:string,a:number,b:number,at='2026-12-08T15:00:00Z'):Game {
 return {id,rivalry_id:rid,revision:1,started_at:at,
 ended_at:new Date(Date.parse(at)+60_000).toISOString(),
 goals:[...Array(a).fill('a'),...Array(b).fill('b')].map((side,i)=>({
  id:`${id}-${i}`,actor_side:side,rung:'attacker',flags:[],elapsed_ms:i*1000,occurred_at:at,
 }))};
}
const old=match('old','ab',10,8,'2026-12-06T15:00:00Z');
const ab=rivalry('ab',['a'],['b']),bc=rivalry('bc',['b'],['c']);
const snapshotRow=(rating:number,participated=false,win=0,loss=0)=>({
 rating,peak:Math.max(1500,rating),played:participated?1:0,
 wins:win,losses:loss,draws:0,
 history:participated?[[0,rating,1] as [number,number,1]]:[],
});
const original:FrozenModeSnapshot={
 rows:{a:snapshotRow(1600,true,1),b:snapshotRow(1400,true,0,1),c:snapshotRow(1500)},
 impacts:{old:{multiplier:1,changes:[
  ['a','a',1500,1600,.5],['b','b',1500,1400,.5],
 ]}},
};
const emptyMode:FrozenModeSnapshot={
 rows:{a:snapshotRow(1500),b:snapshotRow(1500),c:snapshotRow(1500)},
 impacts:{},
};
const emptyRecord=()=>({played:0,wins:0,losses:0,draws:0});
const snapshot:EloCalibration={
 version:'unit-test-calibration',
 cutoff:'2026-12-07T00:00:00Z',
 catalog:[['old',old.ended_at!]],
 playerNames:{a:'a',b:'b',c:'c'},
 records:{a:{singles:{played:1,wins:1,losses:0,draws:0},doubles:emptyRecord(),uneven:emptyRecord()},
  b:{singles:{played:1,wins:0,losses:1,draws:0},doubles:emptyRecord(),uneven:emptyRecord()},
  c:{singles:emptyRecord(),doubles:emptyRecord(),uneven:emptyRecord()}},
 modes:{all:structuredClone(original),solo:structuredClone(original),team:structuredClone(emptyMode)},
};
const read=(games:Game[],mode:'all'|'solo'|'team'='all',rs:Rivalry[]=[ab,bc])=>
 hybridEloRatings(games,rs,[player('a'),player('b'),player('c')],mode,now,snapshot);
const row=(data:ReturnType<typeof read>,id:string)=>data.rows.find(r=>r.player.id===id)!;

describe('Hybrid Elo frozen calibration and game-time settlement',()=>{
 it('weights the lower rating at 70% only in doubles and shares the swing equally',()=>{
  const r={a:1800,b:1100,c:1450,d:1450};
  const result=standardEloUpdate(r,['a','b'],['c','d'],1,8)!;
  const expected=1/(1+10**((1450-1310)/400));
  expect(result.expected).toBeCloseTo(expected,10);
  expect(result.changes.map(c=>c.delta)).toEqual([1,1,-1,-1].map(sign=>sign*14*(1-expected)));
  expect(standardEloUpdate(r,['a','b'],['c'],0,2)!.expected).toBeCloseTo(1/(1+10**(-100/400)),10);
 });
 it.each(['all','team'] as const)('uses only the last three exact pairings for %s, even after side or position swaps',mode=>{
  const first=rivalry('first',['a','b'],['c','d']);
  const reverse=rivalry('reverse',['d','c'],['b','a']);
  const other=rivalry('other',['a','c'],['b','d']);
  const rs=[first,reverse,other];
  const games=[
   match('1','first',10,4),match('2','reverse',10,5),match('3','first',4,10),
   match('4','first',8,8),match('5','other',10,0),
   {...match('6','first',10,0),deleted_at:date},
  ];
  const before=read([...games].reverse(),mode,rs);
  const preview=projectLiveElo(before.fit,reverse,{a:0,b:0})!;
  const base=standardEloUpdate(before.fit.ratings,['d','c'],['b','a'],1,5)!.expected;
  expect(preview.expected).toBeCloseTo((4*base+2.5)/7,10);
  expect(projectLiveElo(before.fit,first,{a:0,b:0})!.expected).toBeCloseTo(1-preview.expected,10);
  expect(before.impacts.get('5')!.doubles?.meetings).toBe(0);
  expect(before.impacts.get('2')!.doubles?.meetings).toBe(1);
  const finish=read([...games,match('7','reverse',5,10)],mode,rs).impacts.get('7')!;
  expect(finish.doubles?.meetings).toBe(3);
  expect(eloExplanation(finish,'a')!.doubles!.baseExpected).toBeCloseTo(1-base,10);
  expect(finish.changes.map(c=>c.after)).toEqual(preview.rightWins.map(c=>c.after));
  expect(read(games,'solo',rs).impacts.size).toBe(0);
 });
 it('preserves the old ratings, legacy history, peaks and game impacts exactly',()=>{
  const data=read([old]);
  expect(row(data,'a')).toMatchObject({rating:1600,peak:1600,played:1,wins:1});
  expect(row(data,'b').rating).toBe(1400);
  expect(row(data,'a').history).toEqual([{
   gameId:'old',at:old.ended_at,before:1500,rating:1600,delta:100,participated:true,
  }]);
  expect(data.impacts.get('old')).toMatchObject({method:'legacy',changes:[
   {player:{id:'a'},side:'a',delta:100},
   {player:{id:'b'},side:'b',delta:-100},
  ]});
  expect(data.fit.ratings).toMatchObject({a:1600,b:1400,c:1500});
  expect(data.calibrationCutoff).toBe(snapshot.cutoff);
 });
 it('never changes an absent player when a former opponent improves',()=>{
  const before=read([old]);
  const after=read([old,match('bc-win','bc',10,0)]);
  expect(row(after,'a').rating).toBe(1600);
  expect(row(after,'a').history).toEqual(row(before,'a').history);
  expect(row(after,'b').rating).toBeGreaterThan(1400);
  expect(row(after,'c').rating).toBeLessThan(1500);
  expect(after.impacts.get('bc-win')?.method).toBe('standard');
  expect(after.gameCount).toBe(2);
 });
 it('live projections and completed games use the identical settlement arithmetic',()=>{
  const before=read([old]),fit=before.fit;
  const future=match('bc-win','bc',10,5);
  const left=projectSoloElo(fit,'b','c',5)!;
  const finish=read([old,future]);
  expect(left.expected).toBeLessThan(.5);
  const changes=finish.impacts.get('bc-win')!.changes;
  for(let i=0;i<2;i++){
   expect(left.leftWins[i].before).toBeCloseTo(changes[i].before,10);
   expect(left.leftWins[i].after).toBeCloseTo(changes[i].after,10);
   expect(left.leftWins[i].delta).toBeCloseTo(changes[i].delta,10);
  }
  const preview=projectLiveElo(fit,bc,{a:6,b:2})!;
  expect(preview.aFinal).toEqual({a:10,b:5});
  expect(preview.leftWins[0].after).toBeCloseTo(changes[0].after,10);
  expect(projectSoloElo(fit,'a','a',2)).toBeNull();
 });
 it('is zero-sum, margin-aware, team-weighted, and accounts for the extra-player handicap',()=>{
  const r={a:1600,b:1400,c:1500,d:1500};
  const solo=standardEloUpdate(r,['a'],['c'],1,2)!;
  const large=standardEloUpdate(r,['a'],['c'],1,10)!;
  const pair=standardEloUpdate(r,['a','b'],['c'],1,2)!;
  const doubles=standardEloUpdate(r,['a','b'],['c','d'],1,2)!;
  expect(large.changes[0].delta).toBeGreaterThan(solo.changes[0].delta);
  expect(large.changes[0].delta).toBeCloseTo(2*solo.changes[0].delta,9);
  expect(solo.changes[0].delta).toBeCloseTo(-solo.changes[1].delta,12);
  expect(pair.expected).toBeGreaterThan(.5);
  expect(pair.changes[0].delta).toBeCloseTo(pair.changes[1].delta,10);
  expect(pair.changes[0].delta+pair.changes[1].delta+pair.changes[2].delta).toBeCloseTo(0,10);
  expect(Math.abs(doubles.changes[0].delta)).toBeLessThan(Math.abs(solo.changes[0].delta));
  expect(standardEloUpdate(r,['a','a'],['c'],1,2)).toBeNull();
 });
 it('keeps old points frozen even if an old game is edited or removed',()=>{
  const altered={...old,goals:match('old','ab',1,10,old.started_at).goals};
  expect(row(read([altered]),'a').rating).toBe(1600);
  expect(row(read([]),'a').rating).toBe(1600);
  const moved={...old,ended_at:'2026-12-08T00:00:00Z'};
  expect(row(read([moved]),'a').rating).toBe(1600);
  expect(read([moved]).gameCount).toBe(1);
 });
 it('replays only post-cutover results after corrections/deletions',()=>{
  const one=match('one','bc',10,0,'2026-12-08T12:00:00Z');
  const two=match('two','bc',0,10,'2026-12-08T13:00:00Z');
  const before=read([old,one,two]);
  const after=read([old,{...one,deleted_at:'deleted'},two]);
  expect(row(before,'a').rating).toBe(1600);
  expect(row(after,'a').rating).toBe(1600);
  expect(row(before,'b').rating).not.toBeCloseTo(row(after,'b').rating,5);
  expect(after.impacts.has('one')).toBe(false);
  expect(after.gameCount).toBe(2);
 });
 it('supports distinct frozen baselines per All, Solo, Team mode',()=>{
  const teamRivalry=rivalry('team',['a','c'],['b']);
  const team=match('teamgame','team',10,8);
  const games=[old,team];
  const all=read(games,'all',[ab,bc,teamRivalry]);
  const solo=read(games,'solo',[ab,bc,teamRivalry]);
  const teamOnly=read(games,'team',[ab,bc,teamRivalry]);
  expect(all.gameCount).toBe(2);expect(solo.gameCount).toBe(1);expect(teamOnly.gameCount).toBe(1);
  expect(row(solo,'a').rating).toBe(1600);
  expect(row(all,'a').rating).not.toBe(1600);
  expect(row(teamOnly,'a').rating).not.toBe(1500);
  expect(row(teamOnly,'a').records.singles.played).toBe(1);
  expect(row(solo,'a').records.uneven.played).toBe(1);
 });
 it('does not count live, future, deleted or malformed games and handles own goals',()=>{
  const base=match('good','bc',10,8);
  const modified={...base,goals:base.goals.map(g=>g.actor_side==='a'
   ?{...g,flags:['own_goal' as const]}:g)};
  expect(row(read([old,modified]),'c').rating).toBeGreaterThan(1500);
  const all=read([old,{...base,id:'live',ended_at:null},
   {...base,id:'deleted',deleted_at:'yes'},
   {...base,id:'future',ended_at:'2027-01-01T00:00:00Z'},
   {...base,id:'bad',started_at:'bad'},match('orphan','missing',10,1),
   {...base,id:'valid'}]);
  expect(all.gameCount).toBe(2);
 });
 it('counts weekly movement only after the cutover and excludes old games from swing widgets',()=>{
  const post=match('post','bc',10,0);
  const data=read([old,post]);
  expect(row(data,'a').weekGames).toBe(0);
  expect(row(data,'a').weekDelta).toBe(0);
  expect(row(data,'b').weekGames).toBe(1);
  expect(row(data,'b').weekDelta).toBeCloseTo(
   data.impacts.get('post')!.changes.find(c=>c.player.id==='b')!.delta,10);
  const swings=weeklyImpactGames(data.impacts.values(),0);
  expect(swings.map(g=>g.game.id)).toEqual(['post']);
 });
 it.each([[1,1],[1,2],[2,1],[2,2]])(
  'live %iv%i stakes exactly match future settled Elo for both outcomes',
  (aSize,bSize)=>{
   const a=['a','b'].slice(0,aSize),b=['c','d'].slice(0,bSize);
   const venue=rivalry('live-variant',a,b),rs=[ab,bc,venue];
   const original=read([old],'all',rs);
   const preview=projectLiveElo(original.fit,venue,{a:9,b:8})!;
   expect(preview.aFinal).toEqual({a:10,b:8});
   expect(preview.bFinal).toEqual({a:9,b:11});
   for(const [outcome,finalScores] of [
    [preview.leftWins,preview.aFinal],
    [preview.rightWins,preview.bFinal],
   ] as const){
    const settled=read([old,match('finish','live-variant',finalScores.a,finalScores.b)],'all',rs);
    const actual=settled.impacts.get('finish')!.changes;
    expect(outcome).toHaveLength(aSize+bSize);
    for(let i=0;i<actual.length;i++){
     expect(outcome[i].before).toBeCloseTo(actual[i].before,10);
     expect(outcome[i].after).toBeCloseTo(actual[i].after,10);
     expect(outcome[i].delta).toBeCloseTo(actual[i].delta,10);
    }
    for(const affected of actual)expect(settled.fit.ratings[affected.player.id]).toBeCloseTo(affected.after,10);
   }
  }
 );

});

it('starts Senara and Joanna at 1050 across formats and settles their first game from that rating',()=>{
 const a='73dd2179-bbb2-4948-948f-52f5b3d8a039',b='0301016f-64a9-4d7a-a4ba-1d235aec4b9a';
 const r=rivalry('new',[a],[b]);
 for(const mode of ['all','solo','team'] as const){
   const {fit}=hybridEloRatings([], [r], [player('other')],mode,now);
   expect([fit.ratings[a],fit.ratings[b],fit.ratings.other]).toEqual([1050,1050,1200]);
   expect(projectSoloElo(fit,a,'other',2)!.expected).toBeCloseTo(1/(1+10**(150/400)),6);
 }
 const {rows}=hybridEloRatings([match('first','new',10,8)],[r],[],'solo',now);
 const loser=rows.find(x=>x.player.id===b)!;
 expect(loser.history[0].before).toBe(1050);
 expect(loser.peak).toBe(1050);
 expect(loser.rating).toBeLessThan(1050);
});

it('starts Alex at 1050, retains the prior doubles loss and settles the projected Frank matchup',()=>{
 const alex='cbf23210-808d-43df-a089-a8929c899200',frank='c35fa305-4eda-4263-afea-e2aca52cc97b';
 const pair=rivalry('pair',[frank,'max'],['aiden',alex]);
 const prior=match('f076702e-37e4-4ad2-b034-95f074055711','pair',10,5,'2026-11-12T21:26:34Z');
 const singles=rivalry('singles',[frank],[alex]);
 const inputs=[pair,singles];
 const before=hybridEloRatings([prior],inputs,[],'all',now);
 expect(before.fit.ratings[alex]).toBeCloseTo(1015.4987,3);
 expect(hybridEloRatings([prior],inputs,[],'solo',now).fit.ratings[alex]).toBe(1050);
 expect(hybridEloRatings([prior],inputs,[],'team',now).fit.ratings[alex]).toBeCloseTo(1024.3896,3);
 const loss=before.impacts.get(prior.id)!.changes.find(c=>c.player.id===alex)!;
 expect(loss.before).toBe(1050);
 expect(loss.after).toBeCloseTo(1021.4952,3);
 const preview=projectLiveElo(before.fit,singles,{a:0,b:0})!;
 expect(preview.leftWins[1].before).toBe(before.fit.ratings[alex]);
 const result=hybridEloRatings([prior,match('next','singles',10,5)],inputs,[],'all',now);
 const row=result.rows.find(r=>r.player.id===alex)!;
 expect(row.history[0].before).toBe(loss.before);
 expect(row.history[0].rating).toBe(loss.after);
 expect(row.peak).toBe(1050);
 expect(row.rating).toBe(preview.leftWins[1].after);
});

it('clears weekly movement at Pacific kickoff and again on Sunday, preserving history and peaks',()=>{
  const boundary=Date.parse('2027-01-01T08:00:00Z');
  const games=[old,match('eve','ab',10,8,'2027-01-01T07:58:00Z')];
  const before=hybridEloRatings(games,[ab],[], 'solo',boundary-1,snapshot);
  const after=hybridEloRatings(games,[ab],[], 'solo',boundary,snapshot);
  const a=before.rows[0];
  expect(a.season0).toBeUndefined();
  const opening=1400;
  expect(a.weekGames).toBe(1);
  expect(a.weekDelta).not.toBe(0);
  expect(after.weekStart).toBe(boundary);
  expect(after.rows[0]).toEqual({...a,rating:opening,weekGames:0,weekDelta:0,season0:{closing:a.rating,opening}});
  expect(after.risers).toEqual([]);
  expect(after.fallers).toEqual([]);
  expect(weeklyImpactGames(after.impacts.values(),after.weekStart)).toEqual([]);
  expect(after.impacts).toEqual(before.impacts);
  expect(after.fit.ratings.a).toBe(opening);
  const next=match('new','ab',10,8,'2027-01-01T07:59:00Z');
  const played=hybridEloRatings([next,...games],[ab],[], 'solo',boundary+1,snapshot);
  expect(played.impacts.get('new')!.changes[0].before).toBe(opening);
  expect(played.rows[0].season0).toEqual(after.rows[0].season0);
  expect(played.rows[0].rating).toBeCloseTo(projectSoloElo(after.fit,'a','b',2)!.leftWins[0].after);
  expect(played.rows[0].history).toHaveLength(a.history.length+1);
  expect(played.rows[0].weekGames).toBe(1);
  expect(played.rows[0].weekDelta).toBeCloseTo(played.rows[0].rating-opening);
  expect(weeklyImpactGames(played.impacts.values(),played.weekStart).map(i=>i.game.id)).toEqual(['new']);
  const sunday=Date.parse('2027-01-03T08:00:00Z');
  const following=hybridEloRatings([next,...games],[ab],[], 'solo',sunday,snapshot);
  expect(following.weekStart).toBe(sunday);
  expect(following.rows[0]).toEqual({...played.rows[0],weekGames:0,weekDelta:0});
});

it('starts newcomers at 1200 in all formats and replays their games from that opening',()=>{
 const id='5bf85e1a-54c2-43bb-b448-85ef68837426';
 const frank='c35fa305-4eda-4263-afea-e2aca52cc97b';
 const r=rivalry('newcomer',[id],[frank]);
 expect(startingElo(frank)).toBe(1500);
 expect(startingElo('future-player')).toBe(1200);
 const afterReset=Date.parse('2027-01-12T21:00:00Z');
 for (const mode of ['all','solo','team'] as const) {
  const data=hybridEloRatings([], [r], [player('future-player')],mode,afterReset);
  expect(data.fit.ratings[id]).toBe(1200);
  expect(data.fit.ratings['future-player']).toBe(1200);
  expect(projectLiveElo(data.fit,r,{a:0,b:0})!.leftWins[0].before).toBe(1200);
 }
 const games=[match('one',r.id,10,5),match('two',r.id,5,10,'2026-12-08T15:10:00Z')];
 const {impacts}=hybridEloRatings(games.reverse(),[r],[],'all',now);
 expect(impacts.get('one')!.changes[0].before).toBe(1200);
 expect(impacts.get('two')!.changes[0].before).toBe(impacts.get('one')!.changes[0].after);
});


it('opens each rated board at fixed Elo, preserving the prior board and using the new numbers for game one',()=>{
  const boundary=Date.parse('2027-01-01T08:00:00Z');
  const pairs=[rivalry('one',['andrew'],['josh']),rivalry('two',['brooks'],['max']),
    rivalry('teams',['andrew','max'],['josh','brooks'])];
  const eve='2026-12-31T22:00:00Z';
  const games=[match('a1','one',8,10,eve),match('a2','two',8,10,eve),match('a3','teams',9,11,eve)];
  for(const mode of ['solo','team','all'] as const){
    const replay=(at:number,list=games)=>hybridEloRatings(list,pairs,[],mode,at,snapshot);
    const oldBoard=replay(boundary-1);
    const reset=replay(boundary);
    const expected={andrew:1650,josh:1500,brooks:1500,max:1400};
    expect(reset.fit.ratings).toMatchObject(expected);
    for(const [id,opening] of Object.entries(expected)){
      const current=row(reset,id);
      expect(current.season0).toEqual({closing:oldBoard.fit.ratings[id],opening});
      expect(current.history).toEqual(row(oldBoard,id).history);
      expect(row(oldBoard,id).weekGames).toBeGreaterThan(0);
      expect(current.weekDelta).toBe(0);
      expect(current.weekGames).toBe(0);
      expect(current.peak).toBe(Math.max(row(oldBoard,id).peak,opening));
    }
    expect(row(reset,'josh').rank).toBe(row(reset,'brooks').rank);
    const first=match('first',mode==='team'?'teams':'one',10,8,'2027-01-01T07:59:00Z');
    const played=replay(boundary,[...games,first]);
    for(const change of played.impacts.get(first.id)!.changes){
      expect(change.before).toBe(reset.fit.ratings[change.player.id]);
      expect(played.fit.ratings[change.player.id]).toBe(change.after);
    }
  }
});
