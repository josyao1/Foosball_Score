import { expect, it } from 'vitest';
import { buildLeaderboards, filterLeaderboards, leaderPeriodStart } from './leaderboard';
import { playerDivision } from './divisions';
import type { Game, Rivalry } from './types';

const now = Date.parse('2026-11-30T20:00:00Z');
const r: Rivalry = {id:'r',player_a:'Josh',player_b:'Brooks',created_at:'2026-01-01'};
const game = (seq:string, id='g', days=0):Game => ({id,rivalry_id:'r',revision:1,started_at:new Date(now-days*86400000-600000).toISOString(),ended_at:new Date(now-days*86400000).toISOString(),goals:[...seq].map((side,i)=>({id:`${id}-${i}`,actor_side:side as 'a'|'b',rung:'attacker',flags:[],elapsed_ms:(i+1)*1000,occurred_at:new Date(now).toISOString()}))});
const value = (boards:ReturnType<typeof buildLeaderboards>, metric:keyof ReturnType<typeof buildLeaderboards>, id='josh') => boards[metric].find(row=>row.player.id===id)?.value ?? 0;

it.each([
  ['2026-11-30T07:59:59Z','2026-11-23T08:00:00Z','2026-11-01T07:00:00Z'],
  ['2026-11-30T08:00:00Z','2026-11-30T08:00:00Z','2026-11-01T07:00:00Z'],
  ['2026-12-01T08:00:00Z','2026-11-30T08:00:00Z','2026-12-01T08:00:00Z'],
  ['2026-12-20T07:59:59Z','2026-12-14T08:00:00Z','2026-12-01T08:00:00Z'],
  ['2026-12-20T08:00:00Z','2026-12-20T08:00:00Z','2026-12-01T08:00:00Z'],
  ['2026-12-21T08:00:00Z','2026-12-20T08:00:00Z','2026-12-01T08:00:00Z'],
  ['2027-01-01T08:00:00Z','2026-12-27T08:00:00Z','2027-01-01T08:00:00Z'],
  ['2026-03-09T06:59:59Z','2026-03-02T08:00:00Z','2026-03-01T08:00:00Z'],
  ['2026-03-09T07:00:00Z','2026-03-09T07:00:00Z','2026-03-01T08:00:00Z'],
  ['2028-02-29T20:00:00Z','2028-02-27T08:00:00Z','2028-02-01T08:00:00Z'],
])('uses Pacific calendar boundaries at %s', (at,week,month)=>{
  const time=Date.parse(at);
  expect(leaderPeriodStart('week',time)).toBe(Date.parse(week));
  expect(leaderPeriodStart('month',time)).toBe(Date.parse(month));
  for(const period of ['week','month'] as const) {
    const start=leaderPeriodStart(period,time);
    const games=[{...game('aa','before'),ended_at:new Date(start-1).toISOString()},
      {...game('aaa','at'),ended_at:new Date(start).toISOString()}];
    expect(value(buildLeaderboards(games,[r],[],period,time),'goals')).toBe(3);
    expect(value(buildLeaderboards(games,[r],[],'all',time),'goals')).toBe(5);
  }
});

it('uses completion windows, ignores live/deleted/future games and deleted rivalries',()=>{
  const games=[game('aa','recent'),game('aaa','boundary',7),game('aaaa','old',8),{...game('aaaaa','live'),ended_at:null},{...game('aaaaa','deleted'),deleted_at:'yes'},game('aaaaa','future',-1)];
  expect(value(buildLeaderboards(games,[r],[],'week',now),'goals')).toBe(2);
  expect(value(buildLeaderboards(games,[r],[],'month',now),'goals')).toBe(9);
  expect(buildLeaderboards(games,[{...r,deleted_at:'yes'}],[],'all',now).goals).toEqual([]);
});

it('shares tied ranks and skips the following rank without using names as identity',()=>{
  const second={...r,id:'s',player_a:'Max',player_b:'Frank'};
  const boards=buildLeaderboards([game('aaabbb'),{...game('aa','s'),rivalry_id:'s'}],[r,second],[],'all',now);
  expect(boards.goals.map(row=>[row.player.name,row.rank,row.value])).toEqual([['Brooks',1,3],['Josh',1,3],['Max',3,2],['Frank',4,0]]);
});

it('attributes teammate goals from the recorded lineup and excludes gifts and unknown scorers',()=>{
  const team={...r,player_a:'Josh and Brooks',player_b:'Andrew'};
  const g=game('aaaaaa');
  const lineup={a:{defense:'josh',attack:'brooks'},b:{defense:'andrew',attack:'andrew'}};
  g.goals.forEach(goal=>goal.lineup=lineup);
  g.goals[0].rung='goalie';g.goals[1].rung='defender';g.goals[2].rung='middle';
  g.goals[3].flags=['dunk','bank'];g.goals[4].flags=['own_goal'];g.goals[5].lineup=null;
  const boards=buildLeaderboards([g],[team],[],'all',now);
  expect(value(boards,'goals')).toBe(2);expect(value(boards,'goals','brooks')).toBe(2);
  expect(value(boards,'dunks','brooks')).toBe(1);expect(value(boards,'banks','brooks')).toBe(1);
  expect(value(boards,'ownGoals','brooks')).toBe(1);expect(value(boards,'ownGoals','andrew')).toBe(0);
  expect(boards.goalsPerMinute.every(row=>row.value===0 && row.rank===1)).toBe(true);
  expect(value(boards,'wins')).toBe(0);expect(value(boards,'wins','brooks')).toBe(0);
  expect(value(boards,'games')).toBe(1);expect(value(boards,'games','brooks')).toBe(1);
  expect(value(boards,'games','andrew')).toBe(0);
  expect(value(boards,'losses','andrew')).toBe(1);
  expect(value(boards,'time')).toBe(6000);
});

it('counts personal match-point saves, comeback wins and whole-table games',()=>{
  const g=game('bbbbbbbbbaaaaaaaaaaa');
  g.goals[9].rung='goalie';g.goals[10].rung='defender';g.goals[11].rung='middle';
  const boards=buildLeaderboards([g],[r],[],'all',now);
  expect(value(boards,'saves')).toBe(9);
  expect(value(boards,'comebacks')).toBe(1);
  expect(value(boards,'wholeTable')).toBe(1);
});

it('separates solo and team wins, excluding losses and draws across all formats',()=>{
  const uneven={...r,id:'uneven',player_a:'Josh and Brooks',player_b:'Andrew'};
  const doubles:Rivalry={...r,id:'doubles',player_a:'Josh and Brooks',player_b:'Andrew and Chris',members:{
    a:[{id:'josh',name:'Josh',created_at:''},{id:'brooks',name:'Brooks',created_at:''}],
    b:[{id:'andrew',name:'Andrew',created_at:''},{id:'chris',name:'Chris',created_at:''}],
  }};
  const boards=buildLeaderboards([
    game('aaaaaaaaaa','solo-win'),
    {...game('bbbbbbbbbb','solo-v-team'),rivalry_id:'uneven'},
    {...game('aaaaaaaaaa','team-v-solo'),rivalry_id:'uneven'},
    {...game('aaaaaaaaaa','doubles'),rivalry_id:'doubles'},
    {...game('ab','draw'),rivalry_id:'doubles'},
  ],[r,uneven,doubles],[],'week',now);
  expect(['josh','brooks','andrew','chris'].map(id=>value(boards,'wins',id))).toEqual([1,0,1,0]);
  expect(['josh','brooks','andrew','chris'].map(id=>value(boards,'games',id))).toEqual([2,2,0,0]);
  expect(['josh','brooks','andrew','chris'].map(id=>value(boards,'losses',id))).toEqual([1,2,2,1]);
});

it('counts career mastery tiers in the window without restarting thresholds',()=>{
  const games=[game('aaaaaaaaa','old',20),game('a','new')];
  const boards=buildLeaderboards(games,[r],[],'week',now);
  // The earlier win already earned Bronze; the tenth goal now earns two new tiers.
  expect(value(boards,'mastery')).toBe(2);
  expect(value(boards,'goals')).toBe(1);
});

it('assigns the named D1 roster and reranks divisions without dropping cross-division games',()=>{
  for(const name of ['Josh','Brooks','Andrew','Kevin','Chris',' jOsH '])expect(playerDivision({name},now)).toBe('d1');
  for(const name of ['Max','Aiden','Frank','Drew','New player'])expect(playerDivision({name},now)).toBe('d2');
  const cross={...r,id:'cross',player_a:'Max',player_b:'Chris'};
  const other={...r,id:'other',player_a:'Frank',player_b:'Aiden',members:{
    a:[{id:'frank',name:'Frank',created_at:''}],b:[{id:'aiden',name:'Aiden',created_at:''}],
  }};
  const boards=buildLeaderboards([game('aaaaaaaaaa'),{...game('aaabbb','cross'),rivalry_id:'cross'},{...game('aaabb','other'),rivalry_id:'other'}],[r,cross,other],[],'all',now);
  const d2=filterLeaderboards(boards,'d2',undefined,now);
  expect(d2.goals.map(row=>[row.player.name,row.value,row.rank])).toEqual([['Frank',3,1],['Max',3,1],['Aiden',2,3]]);
  expect(filterLeaderboards(boards,'d1',undefined,now).goals.map(row=>row.player.name)).toEqual(['Josh','Chris','Brooks']);
  const kickoff=Date.parse('2027-01-01T08:00:00Z');
  expect(filterLeaderboards(boards,'d1',undefined,kickoff).goals.map(row=>row.player.name)).toEqual(expect.arrayContaining(['Aiden','Frank']));
  expect(filterLeaderboards(boards,'d2',undefined,kickoff).goals.map(row=>row.player.name)).not.toContain('Aiden');
  expect(boards.goals.find(row=>row.player.name==='Max')?.rank).toBe(2);
});


it('ranks zero totals together after positive totals within each division and period',()=>{
  const second={...r,id:'s',player_a:'Chris',player_b:'Max'};
  const boards=buildLeaderboards([game('a'),{...game('aa','old',8),rivalry_id:'s'}],[r,second],[],'week',now);
  expect(boards.goals.map(row=>[row.player.name,row.rank,row.value])).toEqual([
    ['Josh',1,1],['Brooks',2,0],['Chris',2,0],['Max',2,0],
  ]);
  expect(filterLeaderboards(boards,'d2').goals.map(row=>[row.player.name,row.rank,row.value])).toEqual([['Max',1,0]]);
});

function timedGame(seq:string, id:string, minutes:number, endedAt='2026-11-30T19:00:00Z'):Game {
  const g=game(seq,id);
  g.ended_at=endedAt;
  // Deliberately different wall-clock time: rates must use active elapsed time.
  g.started_at=new Date(Date.parse(endedAt)-3600000).toISOString();
  g.goals.forEach((goal,i)=>goal.elapsed_ms=(i+1)/g.goals.length*minutes*60000);
  return g;
}

it('weights efficiency by total solo playing time, including games with no personal goals',()=>{
  const games=[timedGame('aaaaaaaa','fast',2),timedGame('aa','slow',8),timedGame('bbbb','zero',5)];
  expect(value(buildLeaderboards(games,[r],[],'all',now),'goalsPerMinute')).toBe(0.67); // 10 goals / 15 minutes
});

it('excludes all teammate goals AND minutes, whether attribution is absent, partial or complete',()=>{
  const team={...r,id:'team',player_a:'Josh and Brooks',player_b:'Andrew'};
  const solo=timedGame('aaaa','solo',2);
  const legacy={...timedGame('aaaabbbb','legacy',20),rivalry_id:'team'};
  const tracked={...timedGame('aaaabbbb','tracked',20),rivalry_id:'team'};
  const partial={...timedGame('aaaabbbb','partial',20),rivalry_id:'team'};
  const lineup={a:{defense:'josh',attack:'brooks'},b:{defense:'andrew',attack:'andrew'}};
  tracked.goals.forEach(g=>g.lineup=lineup);
  partial.goals[0].lineup=lineup;
  const boards=buildLeaderboards([solo,legacy,tracked,partial],[r,team],[],'all',now);
  expect(value(boards,'goalsPerMinute','josh')).toBe(2);
  expect(value(boards,'goalsPerMinute','brooks')).toBe(0);
  expect(value(boards,'goalsPerMinute','andrew')).toBe(0.2); // solo side of 1v2: 12 / 60
});

it('excludes own goals and zero-time games from efficiency without changing other goal totals',()=>{
  const own=timedGame('aab','own',2);
  own.goals[0].flags=['own_goal'];own.goals[2].flags=['own_goal'];
  const zero=timedGame('aaaaaaaaaa','zero',0);
  const boards=buildLeaderboards([own,zero],[r],[],'all',now);
  expect(value(boards,'goalsPerMinute')).toBe(0.5);
  expect(value(boards,'goalsPerMinute','brooks')).toBe(0);
  expect(value(boards,'goals')).toBe(11);
});

it('uses calendar periods for both efficiency numerator and denominator and rejects ineligible games',()=>{
  const at=Date.parse('2026-12-02T20:00:00Z');
  const current=timedGame('aaaa','dec',2,'2026-12-01T20:00:00Z');
  const monday=timedGame('aaaaaa','mon',6,'2026-11-30T20:00:00Z');
  const old=timedGame('aaaaaaaaaa','old',2,'2026-11-01T20:00:00Z');
  const excluded=[{...current,id:'live',ended_at:null},{...current,id:'deleted',deleted_at:'yes'},
    {...current,id:'orphan',rivalry_id:'missing'},{...current,id:'future',ended_at:'2026-12-03T20:00:00Z'}];
  const games=[current,monday,old,...excluded];
  expect(value(buildLeaderboards(games,[r],[],'week',at),'goalsPerMinute')).toBe(1.25);
  expect(value(buildLeaderboards(games,[r],[],'month',at),'goalsPerMinute')).toBe(2);
  expect(value(buildLeaderboards(games,[r],[],'all',at),'goalsPerMinute')).toBe(2);
});

it.each(['dunk','bank'] as const)('counts a %s against the opponent holding the opposite rods at that goal', flag => {
  const player = (id: string) => ({ id, name: id, created_at: r.created_at });
  const members = { a: ['josh','brooks'].map(player), b: ['frank','max'].map(player) };
  const doubles = { ...r, members };
  const lineup = { a: { attack: 'josh', defense: 'brooks' }, b: { attack: 'frank', defense: 'max' } };
  const swapped = { ...lineup, b: { attack: 'max', defense: 'frank' } };
  const match = game('aaaabbba');
  match.lineup = swapped;
  match.goals.forEach(goal => { goal.flags = [flag]; goal.lineup = lineup; });
  match.goals[0].flags = ['dunk','bank'];
  match.goals[1].rung = 'middle';
  match.goals[1].lineup = swapped;
  match.goals[2].rung = 'defender';
  match.goals[3].rung = 'goalie';
  match.goals[4].rung = 'defender';
  match.goals[5].flags = ['own_goal',flag];
  match.goals[6].lineup = null;
  match.goals[7].lineup = { ...lineup, b: { ...lineup.b, defense: 'outsider' } };
  const boards = buildLeaderboards([match], [doubles], [], 'all', now);
  const counts = flag === 'dunk' ? boards.dunkedOn : boards.bankedOn;
  expect(counts.map(row => [row.player.id,row.value])).toEqual([['frank',3],['josh',1],['max',1],['brooks',0]]);
  expect(value(boards, flag === 'dunk' ? 'bankedOn' : 'dunkedOn', 'max')).toBe(1);
});

it('combines singles and doubles, sharing own goal benefits even without a doubles lineup', () => {
  const singles = game('abb','solo');
  singles.goals[0].flags = ['bank'];
  singles.goals[1].flags = ['own_goal','bank'];
  const player = (id:string) => ({id, name:id, created_at:r.created_at});
  const members = {a:['josh','frank'].map(player), b:['brooks','max'].map(player)};
  const doubles = { ...r, id:'pair', members };
  const match = { ...game('bba','team'), rivalry_id:doubles.id };
  match.goals[0].flags = ['own_goal'];
  match.goals[1].flags = ['own_goal'];
  match.goals[2].flags = ['bank'];
  match.goals[2].lineup = { a:{attack:'josh',defense:'frank'}, b:{attack:'max',defense:'brooks'} };
  const boards = buildLeaderboards([singles,match],[r,doubles],[],'all',now);
  expect(boards.intimidation.map(row=>[row.player.id,row.value])).toEqual([
    ['josh',3],['frank',2],['brooks',0],['max',0],
  ]);
  expect(boards.bankedOn.map(row=>[row.player.id,row.value])).toEqual([
    ['brooks',2],['frank',0],['josh',0],['max',0],
  ]);
  expect(value(boards,'ownGoals','brooks')).toBe(1);
  expect(value(boards,'goals','josh')).toBe(2);
  const mixed = buildLeaderboards([singles],[{...r, members:{a:[player('josh')],b:members.b}}],[],'all',now);
  expect([...mixed.bankedOn,...mixed.intimidation].every(row=>row.value===0)).toBe(true);
});

it('counts a lineup-free dunk only if the opponent played alone', () => {
  const match = game('ab');
  match.goals.forEach(goal => { goal.flags = ['dunk']; });
  const singles = buildLeaderboards([match], [r], [], 'all', now);
  expect(singles.dunkedOn.map(row => row.value)).toEqual([1,1]);
  const mixed = buildLeaderboards([match], [{ ...r, player_a:'Josh and Brooks', player_b:'Andrew' }], [], 'all', now);
  expect(mixed.dunkedOn.map(row => [row.player.id,row.value])).toEqual([['andrew',1],['brooks',0],['josh',0]]);
});

it('counts multiple match points once for each teammate and excludes uneven teams', () => {
  const player = (id: string) => ({ id, name: id, created_at: r.created_at });
  const a = ['josh', 'brooks'].map(player);
  const b = ['frank', 'max'].map(player);
  const doubles = { ...r, members: { a, b } };
  const mixed = { ...r, id: 'mixed', members: { a, b: [b[0]] } };
  const match = game('ab'.repeat(10) + 'bb');
  const boards = buildLeaderboards(
    [match, { ...match, id: 'uneven', rivalry_id: mixed.id }], [doubles, mixed], [], 'all', now,
  );
  for (const { id } of a) {
    expect(value(boards, 'heartbreaks', id)).toBe(1);
    expect(value(boards, 'escapeArtist', id)).toBe(0);
    expect(value(boards, 'overtimeWins', id)).toBe(0);
  }
  for (const { id } of b) {
    expect(value(boards, 'heartbreaks', id)).toBe(0);
    expect(value(boards, 'escapeArtist', id)).toBe(1);
    expect(value(boards, 'overtimeWins', id)).toBe(1);
  }
});

it('awards an overtime win without an escape when only the winner held match point', () => {
  const match = game('ab'.repeat(9) + 'aa');
  const boards = buildLeaderboards([match], [r], [], 'all', now);
  expect(value(boards, 'overtimeWins')).toBe(1);
  expect(value(boards, 'escapeArtist')).toBe(0);
  expect(value(boards, 'heartbreaks', 'brooks')).toBe(0);
});

it('splits games and training by finish time at midnight Pacific', () => {
  const end = '2027-01-01T08:00:00.000Z';
  const games = [
    {...game('aa','before'), ended_at:'2027-01-01T07:59:59.999Z'},
    {...game('aaa','at'), ended_at:end},
    {...game('aaaa','future'), ended_at:'2027-01-01T08:00:01.000Z'},
  ];
  const training = [{id:'t',players:['josh'],started_at:'2027-01-01T07:59:00.000Z',ended_at:end,paused_ms:0,paused_at:null,note_count:0}];
  const at = Date.parse(end);
  const previous = buildLeaderboards(games,[r],[],'season0',at,training);
  const current = buildLeaderboards(games,[r],[],'season1',at,training);
  expect(value(previous,'goals')).toBe(2);
  expect(value(current,'goals')).toBe(3);
  expect(value(previous,'time')).toBe(value(buildLeaderboards(games,[r],[],'season0',at),'time'));
  expect(value(current,'time')).toBe(value(buildLeaderboards(games,[r],[],'season1',at),'time') + 60000);
});
