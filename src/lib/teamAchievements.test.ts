import {expect,it} from 'vitest';
import {earnedAchievements} from './achievements';
import {defaultLineup,sidePlayers} from './participants';
import {playerPassports} from './players';
import type {Game,Rivalry} from './types';
const r:Rivalry={id:'r',player_a:'Josh and Brooks',player_b:'Andrew',created_at:''};
const lineup=defaultLineup(r);
function game():Game{return {id:'g',rivalry_id:'r',revision:1,started_at:'2026-11-04T18:00:00Z',ended_at:'2026-11-04T18:06:00Z',lineup,goals:Array.from({length:10},(_,i)=>({id:String(i),actor_side:'a',rung:i<5?'goalie':'attacker',lineup,flags:[],elapsed_ms:(i+1)*30000,occurred_at:''}))};}
const earned=(g:Game)=>earnedAchievements(g,'a',undefined,r);
it('requires a valid team win with four real goals from each teammate, ignoring legacy splits and own goals',()=>{
 const g=game();expect(earned(g)).toContain('groupProject');
 expect(playerPassports([g],[r]).filter(p=>p.achievements.groupProject).map(p=>p.name)).toEqual(['Brooks','Josh']);
 g.goals.forEach(goal=>{goal.lineup=null;});expect(earned(g)).not.toContain('groupProject');
 const unbalanced=game();unbalanced.goals.forEach((goal,i)=>{goal.rung=i<3?'goalie':'attacker';});expect(earned(unbalanced)).not.toContain('groupProject');
 expect(earned({...game(),ended_at:null})).toEqual([]);
 const own=game();own.goals[0].flags=['own_goal'];own.goals[1].flags=['own_goal'];expect(earned(own)).not.toContain('groupProject');
});
it.each([[66999,false],[67000,true],[67999,true],[68000,false],[259999,false],[260000,true],[260999,true],[261000,false]])('checks the full displayed second at %s', (ms,yes)=>{
 const g=game();g.goals[0].elapsed_ms=ms;
 const badge=ms<100000?'sixtySeven':'fourTwenty';
 expect(earned(g).includes(badge)).toBe(yes);
 g.goals[0].flags=['own_goal'];expect(earned(g)).not.toContain(badge);
});
it('uses the goal swap snapshot, rejects missing/future times, and includes exactly ten seconds',()=>{
 const g=game();expect(earned(g)).not.toContain('seatWarmer');
 g.goals[0].lineup={...lineup,a:{...lineup.a,swapped_at_ms:20000}};
 expect(earned(g)).toContain('seatWarmer');
 g.goals[0].elapsed_ms=30001;expect(earned(g)).not.toContain('seatWarmer');
 g.goals[0].elapsed_ms=19999;expect(earned(g)).not.toContain('seatWarmer');
 g.goals[0].elapsed_ms=30000;g.goals[0].flags=['own_goal'];expect(earned(g)).not.toContain('seatWarmer');
});

it('awards Ethical game to the winners only if both sides used only regular goals', () => {
  const g = game();
  g.goals.unshift({...g.goals[0], id:'opener', actor_side:'b', elapsed_ms:10});
  expect(earned(g)).toContain('ethical');
  expect(earnedAchievements(g,'b')).not.toContain('ethical');
  expect(earned({...g,ended_at:null})).not.toContain('ethical');
  for (const flag of ['bank','dunk','own_goal'] as const) {
    g.goals[0].flags = [flag];
    expect(earned(g)).not.toContain('ethical');
  }
});

it('credits Hard carry only to the teammate personally responsible for every winning-side point', () => {
  const g = game();
  const earners = () => playerPassports([g],[r]).filter(p=>p.achievements.hardCarry).map(p=>p.name);
  const swapped = {...lineup,a:{defense:lineup.a.attack,attack:lineup.a.defense}};
  g.goals.slice(5).forEach(goal=>{goal.lineup=swapped;});
  expect(earners()).toEqual(['Josh']);
  g.goals[9].lineup=lineup;
  expect(earners()).toEqual([]);
  g.goals[9].lineup=null;
  expect(earners()).toEqual([]);
  g.goals[9].actor_side='b';g.goals[9].flags=['own_goal'];
  expect(earners()).toEqual([]);
});

it('uses a two-minute team scoring drought through the last goal of a regulation win', () => {
  const g = game();
  expect(earned(g)).not.toContain('droughtQuencher'); // Teammates alternate duties with no team drought.
  g.goals.slice(5).forEach(goal => {goal.elapsed_ms += 89_999;});
  expect(earned(g)).not.toContain('droughtQuencher');
  g.goals.slice(5).forEach(goal => {goal.elapsed_ms += 1;});
  expect(playerPassports([g],[r]).filter(p=>p.achievements.droughtQuencher).map(p=>p.name).sort()).toEqual(['Brooks','Josh']);
  expect(earned({...g,ended_at:null})).not.toContain('droughtQuencher');
  g.goals[5].actor_side = 'b';
  g.goals[5].flags = ['own_goal'];
  g.goals[5].elapsed_ms -= 1;
  expect(earned(g)).not.toContain('droughtQuencher');
});
it('attributes Wrong way to the hitter using the goal lineup, even after positions change',()=>{
 const g=game();g.goals.at(-1)!.flags=['own_goal'];
 const scorer=lineup.a.attack;
 g.lineup={...lineup,a:{defense:lineup.a.attack,attack:lineup.a.defense}};
 expect(playerPassports([g],[r]).filter(p=>p.achievements.wrongWay).map(p=>p.key)).toEqual([scorer]);
 g.goals.at(-1)!.lineup=null;
 expect(playerPassports([g],[r]).some(p=>p.achievements.wrongWay)).toBe(false);
});

it('uses the shooter at the winning goal, even after swaps, and keeps result badges shared',()=>{
 const g=game();
 const last=g.goals.at(-1)!;
 last.flags=['bank','dunk'];
 last.rung='goalie';
 last.lineup={...lineup,a:{attack:lineup.a.defense,defense:lineup.a.attack}};
 const players=playerPassports([g],[r]);
 for(const id of ['dunk','bank','goalie','closing'] as const){
   expect(players.filter(p=>p.achievements[id]).map(p=>p.name)).toEqual(['Brooks']);
 }
 expect(players.filter(p=>p.achievements.perfect).map(p=>p.name).sort()).toEqual(['Brooks','Josh']);
 last.lineup=null;
 const legacy=playerPassports([g],[r]);
 expect(legacy.some(p=>p.achievements.goalie||p.achievements.bank||p.achievements.dunk||p.achievements.closing)).toBe(false);
 expect(legacy.filter(p=>p.achievements.perfect)).toHaveLength(2);
});

it('replays first unlocks and repeats from the correct historical games for each teammate',()=>{
 const games=[game(),game(),game()];
 games.forEach((g,i)=>{
   g.id='game'+i;
   g.ended_at=new Date(Date.parse(g.ended_at!)+i*600_000).toISOString();
   g.goals[9].flags=['bank'];
   if(i===1)g.goals[9].rung='defender';
 });
 const players=playerPassports(games.reverse(),[r]);
 const josh=players.find(p=>p.name==='Josh')!,brooks=players.find(p=>p.name==='Brooks')!;
 expect(josh.achievements.bank?.id).toBe('game1');
 expect(josh.achievementHistory.bank?.map(g=>g.id)).toEqual(['game1']);
 expect(brooks.achievementHistory.bank?.map(g=>g.id)).toEqual(['game0','game2']);
});

it('does not pool special shots, rung runs, or own goals across teammates',()=>{
 const g=game();
 g.goals.forEach((goal,i)=>{goal.rung=i%2?'attacker':'goalie';});
 g.goals[0].flags=['bank'];g.goals[1].flags=['dunk'];g.goals[2].flags=['dunk','bank'];
 g.goals[3].flags=g.goals[4].flags=g.goals[5].flags=['own_goal'];
 const people=playerPassports([g],[r]).filter(p=>p.key===lineup.a.attack||p.key===lineup.a.defense);
 for(const id of ['fullHouse','own','circus','closing','rungRun'] as const)expect(people.some(p=>p.achievements[id])).toBe(false);
 g.goals[1].rung='goalie';
 expect(playerPassports([g],[r]).filter(p=>p.achievements.circus&&p.achievements.fullHouse).map(p=>p.name)).toEqual(['Josh']);
});

it('credits a quick response after a swap and timed shots to the hitter in doubles',()=>{
 const doubles={...r,player_b:'Andrew and Frank',members:{
   a:sidePlayers(r,'a'),b:['Andrew','Frank'].map(name=>({name,id:name.toLowerCase(),created_at:''}))
 }};
 const g=game();
 g.goals.forEach(goal=>{goal.lineup=defaultLineup(doubles);});
 g.goals[0].actor_side='b';
 g.goals[0].elapsed_ms=65000;
 g.goals[1].elapsed_ms=67000;
 g.goals[1].lineup={...defaultLineup(doubles),a:{...lineup.a,swapped_at_ms:61000}};
 g.goals[8].elapsed_ms=260000;
 const players=playerPassports([g],[doubles]);
 for(const id of ['reply','seatWarmer','sixtySeven'] as const)expect(players.filter(p=>p.achievements[id]).map(p=>p.name)).toEqual(['Josh']);
 expect(players.filter(p=>p.achievements.fourTwenty).map(p=>p.name)).toEqual(['Brooks']);
});
