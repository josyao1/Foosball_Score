import { expect, it } from 'vitest';
import { demotionRisk, divisionRecords, divisionStandings } from './divisionRecords';
import type { Game, Rivalry } from './types';

function promotedPair(row:Rivalry):Rivalry {
  const player=(name:string)=>({id:name,name,created_at:'',seasonOnePromoted:name==='aiden'});
  return {...row,members:{a:[player(row.player_a)],b:[player(row.player_b)]}};
}

const rivalry:Rivalry={id:'cross',player_a:'josh',player_b:'max',created_at:''};
function game(id:string,sides:string,rivalry_id='cross'):Game {
  return {id,rivalry_id,revision:1,started_at:'2026-11-29T20:00:00Z',ended_at:'2026-11-29T20:10:00Z',
    goals:[...sides].map((side,i)=>({id:`${id}-${i}`,actor_side:side==='a'?'a':'b',rung:'attacker',flags:[],elapsed_ms:i*1000,occurred_at:''}))};
}
const now=Date.parse('2026-11-30T20:00:00Z');
it('flags D1 risk independently for each division using exact rates and ten decided games',()=>{
  const risk=(ownWins:number,ownLosses:number,wins:number,losses:number)=>demotionRisk({ownWins,ownLosses,wins,losses});
  expect(risk(0,9,0,9)).toBeNull();
  expect(risk(3,7,6,4)).toBeNull();
  expect(risk(2,8,0,9)).toBe('D1');
  expect(risk(0,9,5,5)).toBe('D2');
  expect(risk(2,8,5,5)).toBe('D1 & D2');
  expect(risk(8,19,6,4)).toBe('D1');
});
it('requires ten eligible singles for standings and upset watch, retaining earlier matches',()=>{
  const rivals=[rivalry,{...rivalry,id:'team',player_a:'josh and brooks'}];
  const games=Array.from({length:9},(_,i)=>game(String(i),'aaab'));
  const extra=[game('team','a','team'),game('draw','ab'),{...game('live','b'),ended_at:null},
    {...game('deleted','a'),deleted_at:'2026-11-29'}, {...game('future','a'),ended_at:'2027-02-01'}];
  const nine=divisionStandings([...games,...extra],rivals,[],now);
  expect([nine.d1,nine.d2,nine.upsetWatch]).toEqual([[],[],[]]);
  const ten=divisionStandings([...games,game('ten','a')],rivals,[],now);
  expect(ten.d1[0].wins).toBe(10);
  expect(ten.d2[0].matches).toHaveLength(10);
  expect(ten.upsetWatch[0].challenger.name).toBe('max');
});

it('tracks own-division wins separately without altering cross-division totals or match histories',()=>{
  const rivals=[rivalry,{...rivalry,id:'own-d1',player_b:'chris'},{...rivalry,id:'own-d2',player_a:'max',player_b:'frank'}];
  const games=[game('cross','aaab'),game('win','aa','own-d1'),game('loss','bb','own-d1'),game('draw','ab','own-d1'),
    game('d2-win','bbb','own-d2'),{...game('live','a','own-d1'),ended_at:null},
    {...game('deleted','a','own-d1'),deleted_at:'2026-11-29T21:00:00Z'}];
  const result=divisionRecords(games,rivals,[],now);
  expect(result.totals).toEqual({d1:1,d2:0,draws:0,games:1});
  expect(result.d1.find(row=>row.player.name==='josh')).toMatchObject({ownWins:1,ownLosses:1,wins:1});
  expect(result.d2.find(row=>row.player.name==='frank')).toMatchObject({ownWins:1,ownLosses:0});
  expect(result.d2.find(row=>row.player.name==='max')).toMatchObject({ownWins:0,ownLosses:1});
  expect(result.d1.find(row=>row.player.name==='josh')!.matches.map(m=>m.game.id)).toEqual(['cross']);
});
it('ranks distinct matchups by smallest margin then highest score, keeping only the best loss per pair',()=>{
  const rivals=[rivalry,...['andrew','chris','kevin','brooks'].map(name=>({...rivalry,id:name,player_a:name})),{...rivalry,id:'extra',player_b:'frank'}];
  const games=[game('wide','aaa'),game('closest','a'.repeat(10)+'b'.repeat(9)),
    game('close','a'.repeat(10)+'b'.repeat(8),'andrew'),game('overtime','a'.repeat(13)+'b'.repeat(11),'chris'),
    game('fourth','aa','kevin'),game('fifth','aaa','brooks'),game('sixth','aaaa','extra'),game('draw','ab')];
  const result=divisionRecords(games,rivals,[],now);
  expect(result.upsetWatch.map(row=>row.game.id)).toEqual(['closest','overtime','close','fourth','fifth']);
  expect(result.upsetWatch[0]).toMatchObject({challenger:{name:'max'},opponent:{name:'josh'},challengerScore:9,opponentScore:10,margin:1});
});
it('retires only the beaten pairing across reversed sides and restores it if the win is deleted',()=>{
  const rivals=[rivalry,{...rivalry,id:'reverse',player_a:'max',player_b:'josh'},
    {...rivalry,id:'other',player_b:'frank'}];
  const win=game('upset','aab','reverse');
  const losses=[game('before','aab'),game('other','aa','other'),game('after','abb','reverse')];
  const ids=(games:Game[])=>divisionRecords(games,rivals,[],now).upsetWatch.map(row=>row.game.id);
  expect(ids([...losses,win])).toEqual(['other']);
  expect(ids([win,...losses])).toEqual(['other']);
  expect(ids([...losses,{...win,deleted_at:'2026-11-30'}])).toEqual(['after','other']);
});
it('orders Division 2 by most losses first',()=>{
  const rivals=[rivalry,{...rivalry,id:'other',player_b:'frank'}];
  const result=divisionRecords([game('one','a'),game('two','a'),game('three','b','other')],rivals,[],now);
  expect(result.d2.map(row=>row.player.name)).toEqual(['max','frank']);
});
it('counts each cross-division game once and mirrors wins/losses for both players',()=>{
  const result=divisionRecords([game('one','aab'),game('two','abb'),game('draw','ab')],[rivalry],[],now);
  expect(result.totals).toEqual({d1:1,d2:1,draws:1,games:3});
  for(const row of [...result.d1,...result.d2])expect(row).toMatchObject({wins:1,losses:1,draws:1});
  expect(result.d1[0].matches.find(m=>m.game.id==='one')).toMatchObject({opponent:{name:'max'},playerScore:2,opponentScore:1,result:'Win'});
  expect(result.d2[0].matches.find(m=>m.game.id==='one')).toMatchObject({opponent:{name:'josh'},playerScore:1,opponentScore:2,result:'Loss'});
});
it('excludes team, same-division, deleted, live and future games',()=>{
  const rivals=[rivalry,{...rivalry,id:'same',player_b:'chris'},
    {...rivalry,id:'team',player_a:'josh and brooks'},
    {...rivalry,id:'deleted-rivalry',deleted_at:'2026-11-29T21:00:00Z'}];
  const games=[game('valid','aab'),game('same','aaa','same'),game('team','bbb','team'),game('gone','aaa','deleted-rivalry'),
    {...game('deleted','bbb'),deleted_at:'2026-11-29T21:00:00Z'},
    {...game('live','bbb'),ended_at:null},
    {...game('future','bbb'),ended_at:'2026-12-01T20:00:00Z'}];
  const records=divisionRecords(games,rivals,[],now);
  expect(records.totals).toEqual({d1:1,d2:0,draws:0,games:1});
  expect(records.d2.find(row=>row.player.name==='max')!.matches.map(m=>m.game.id)).toEqual(['valid']);
});
it('handles reversed sides, own goals and registered players without games',()=>{
  const own=game('own','a');own.goals[0].flags=['own_goal'];
  const result=divisionRecords([own],[{...rivalry,player_a:'max',player_b:'josh'}],
    [{id:'frank',name:'frank',created_at:''}],now);
  expect(result.totals.d1).toBe(1);
  expect(result.d1[0]).toMatchObject({player:{name:'josh'},wins:1,losses:0});
  expect(result.d2.find(row=>row.player.id==='frank')).toMatchObject({wins:0,losses:0,draws:0});
});


it('counts only unique Division 1 players beaten toward promotion, even across repeated wins',()=>{
  const rivals=[
    rivalry,
    {...rivalry,id:'chris-match',player_a:'chris'},
    {...rivalry,id:'brooks-match',player_a:'brooks'},
    {...rivalry,id:'kevin-match',player_a:'kevin'},
    {...rivalry,id:'andrew-match',player_a:'andrew'}
  ];
  const wins=[game('josh-1','b'),game('josh-2','bb'),game('chris','b','chris-match'),game('brooks','b','brooks-match')];
  const progress=(games:Game[])=>divisionRecords(games,rivals,[],now).d2.find(r=>r.player.name==='max')!.promotionProgress;
  expect(progress([game('lost','a'),game('draw','ab')])).toBe(0);
  expect(progress(wins.slice(0,2))).toBe(1);
  expect(progress(wins)).toBe(3);
  expect(progress([...wins,game('kevin','b','kevin-match')])).toBe(4);
  expect(progress([...wins,game('kevin','b','kevin-match'),game('andrew','b','andrew-match')])).toBe(4);
});

it('gives Andrew three promotion credits once, including when the D2 player is on side A',()=>{
  const againstAndrew={...rivalry,id:'against-andrew',player_a:'max',player_b:'andrew'};
  const rivals=[rivalry,againstAndrew];
  const wins=[game('andrew-first','a','against-andrew'),game('andrew-again','a','against-andrew')];
  const row=(games:Game[])=>divisionRecords(games,rivals,[],now).d2.find(r=>r.player.name==='max')!;
  expect(row(wins).promotionProgress).toBe(3);
  expect(row([...wins,game('josh-win','b')]).promotionProgress).toBe(4);
  expect(row([...wins,game('josh-win','b')]).wins).toBe(3);
});

it('recomputes promotion only from valid completed singles wins, excluding deleted/future/teams',()=>{
  const rivals=[rivalry,{...rivalry,id:'team',player_a:'josh and brooks'},
    {...rivalry,id:'same',player_a:'frank'},
    {...rivalry,id:'deleted-rivalry',deleted_at:'2026-11-29T21:00:00Z'}];
  const games=[
    game('valid','b'),
    {...game('live','b'),ended_at:null},
    {...game('deleted','b'),deleted_at:'2026-11-29T21:00:00Z'},
    {...game('future','b'),ended_at:'2026-12-01T20:00:00Z'},
    game('team','b','team'),game('own','b','same'),game('orphan','b','deleted-rivalry')
  ];
  const read=(all:Game[])=>divisionRecords(all,rivals,[],now).d2.find(r=>r.player.name==='max')!.promotionProgress;
  expect(read(games)).toBe(1);
  expect(read(games.filter(g=>g.id!=='valid'))).toBe(0);
});

it('keeps hidden players in historical totals but out of first-upset slots',()=>{
  const rivals=[rivalry,{...rivalry,id:'hidden',player_b:'senara'}];
  const records=divisionRecords([game('close','aab','hidden'),game('visible','aaa')],rivals,[],now);
  expect(records.totals.d1).toBe(2);
  expect(records.upsetWatch.map(row=>row.game.id)).toEqual(['visible']);
});

const midnight=Date.parse('2027-01-01T08:00:00Z');
const rivals=[rivalry,...['brooks','andrew'].map(name=>({...rivalry,id:name,player_a:name}))];
function timedWin(rid:string,offset:number){
  return {...game(String(offset),'bb',rid),ended_at:new Date(midnight+offset).toISOString()};
}
it('starts both divisions at zero without removing qualified players or old results',()=>{
  const history=Array.from({length:10},(_,i)=>timedWin('cross',-10+i));
  const games=[...history,timedWin('brooks',-11),timedWin('andrew',-12)];
  const before=divisionStandings(games,rivals,[],midnight-1);
  expect(before.d2[0]).toMatchObject({wins:12,promotionProgress:4});
  const after=divisionStandings(games,rivals,[],midnight);
  expect(after.careerD1Wins.get(after.d2[0].player.id)).toBe(12);
  const next=divisionStandings([...games,timedWin('andrew',0)],rivals,[],midnight);
  expect(next.careerD1Wins.get(after.d2[0].player.id)).toBe(13);
  expect(next.d2[0]).toMatchObject({wins:1,promotionProgress:2});
  expect(after.d2[0]).toMatchObject({wins:0,losses:0,promotionProgress:0,matches:[]});
  expect(after.d1[0]).toMatchObject({wins:0,losses:0,matches:[]});
  expect(after.totals).toEqual({d1:0,d2:0,draws:0,games:0});
  const career=divisionStandings(games,rivals,[],midnight,'career');
  expect(career.d2[0]).toEqual({...before.d2[0],promotionProgress:0});
  expect(career.d1).toEqual(before.d1);
  expect(career.totals).toEqual(before.totals);
});
it('counts a match finishing exactly at midnight only for the new season',()=>{
  const games=[timedWin('cross',-3),timedWin('cross',-2),timedWin('brooks',-1),timedWin('cross',0)];
  expect(divisionRecords(games,rivals,[],midnight-1).d2[0]).toMatchObject({promotionProgress:2,wins:3});
  expect(divisionRecords(games,rivals,[],midnight).d2[0]).toMatchObject({promotionProgress:1,wins:1});
});
it('switches Andrew from three credits to two at midnight without stacking repeat wins',()=>{
  const games=[timedWin('andrew',-2),timedWin('andrew',-1)];
  expect(divisionRecords(games,rivals,[],midnight-1).d2[0].promotionProgress).toBe(3);
  expect(divisionRecords(games,rivals,[],midnight).d2[0].promotionProgress).toBe(0);
  const wins=[...games,timedWin('andrew',0),timedWin('andrew',1)];
  expect(divisionRecords(wins,rivals,[],midnight).d2[0].promotionProgress).toBe(2);
  expect(divisionRecords(wins,rivals,[],midnight+1,undefined,'career').d2[0]).toMatchObject({wins:4,promotionProgress:2});
});
it('starts own-division rates, draws and upset watch over with the new season',()=>{
  const pairs=[...rivals,{...rivalry,id:'own',player_a:'frank'}];
  const at=(id:string,sides:string,rid:string,offset:number)=>({...game(id,sides,rid),ended_at:new Date(midnight+offset).toISOString()});
  const games=[timedWin('cross',-5),at('old','b','own',-4),at('draw','ab','cross',-3),at('loss','a','brooks',-2),
    at('new','a','own',0),at('close','aab','cross',1)];
  const current=divisionRecords(games,pairs,[],midnight+1);
  expect(current.d2.find(r=>r.player.name==='max')).toMatchObject({ownWins:0,ownLosses:1,wins:0,losses:1,draws:0});
  expect(current.upsetWatch.map(r=>r.game.id)).toEqual(['close']);
});

it('excludes both wins and losses against Andrew only from the opponent’s Season 1 D1 sample',()=>{
  const pairs=[{...rivalry,id:'forward',player_b:'andrew'},{...rivalry,id:'reverse',player_a:'andrew',player_b:'josh'},
    {...rivalry,id:'regular',player_b:'chris'}];
  const games=[timedWin('forward',-1),timedWin('forward',0),timedWin('reverse',1),
    ...Array.from({length:9},(_,i)=>timedWin('regular',i+2))];
  const result=divisionStandings(games,pairs,[],midnight+10);
  expect(result.d1.find(r=>r.player.id==='josh')).toMatchObject({ownWins:0,ownLosses:9});
  const rows=divisionRecords(games,pairs,[],midnight+10).d1;
  expect(rows.find(r=>r.player.id==='andrew')).toMatchObject({ownWins:1,ownLosses:1});
  const career=divisionStandings(games,pairs,[],midnight+10,'career');
  expect(career.d1.find(r=>r.player.id==='josh')).toMatchObject({ownWins:1,ownLosses:11});
  expect(divisionRecords(games,pairs,[],midnight-1).d1.find(r=>r.player.id==='josh')).toMatchObject({ownLosses:1});
});

it('moves Aiden at kickoff and keeps earlier career results in the divisions played',()=>{
  const pairs=[{...rivalry,id:'aiden',player_a:'aiden'}, {...rivalry,id:'upset',player_a:'andrew',player_b:'aiden'}].map(promotedPair);
  const games=[...Array.from({length:10},(_,i)=>timedWin('aiden',-12+i)),timedWin('upset',-1),
    timedWin('aiden',0),timedWin('upset',1)];
  const before=divisionStandings(games,pairs,[],midnight-1);
  expect(before.d2.find(r=>r.player.id==='aiden')).toMatchObject({wins:1,ownLosses:10,promotionProgress:3});
  const after=divisionStandings(games,pairs,[],midnight);
  expect(after.d1[0]).toMatchObject({player:{id:'aiden'},losses:1,ownLosses:0});
  expect(after.d2[0]).toMatchObject({player:{id:'max'},wins:1,promotionProgress:1});
  expect(after.careerD1Wins.get('max')).toBe(1);
  const career=divisionStandings(games,pairs,[],midnight+1,'career');
  expect(career.d1[0]).toMatchObject({player:{id:'aiden'},wins:1,losses:1,ownWins:1,ownLosses:10});
  expect(career.totals).toEqual({d1:0,d2:2,draws:0,games:2});
});

it('requires five Season 1 credits, counting Andrew for two and Aiden for one only once',()=>{
  const pairs=[...rivals,...['aiden','chris','kevin'].map(name=>({...rivalry,id:name,player_a:name}))].map(promotedPair);
  const progress=(ids:string[])=>divisionRecords(ids.map((id,i)=>timedWin(id,i)),pairs,[],midnight+10)
    .d2.find(r=>r.player.id==='max')!.promotionProgress;
  expect(progress(['andrew','andrew','aiden','aiden'])).toBe(3);
  expect(progress(['andrew','aiden','cross'])).toBe(4);
  expect(progress(['aiden','brooks','cross','chris','kevin'])).toBe(5);
  expect(progress(['andrew','aiden','cross','brooks'])).toBe(5);
});
