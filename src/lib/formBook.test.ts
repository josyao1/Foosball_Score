import { expect, it } from 'vitest';
import { formBook } from './formBook';
import type { Game, Rivalry } from './types';

const solo:Rivalry={id:'r',player_a:'Josh',player_b:'Chris',created_at:''};
function result(i:number,ms=60000){
  const game:Game={id:String(i),revision:1,started_at:'2026-12-01T00:00:00Z',ended_at:new Date(Date.parse('2026-12-01T00:00:00Z')+ms).toISOString(),rivalry_id:'r',
    goals:[{id:'1',flags:[],rung:'attacker',actor_side:'a',elapsed_ms:ms,occurred_at:''}]};
  return {game,rivalry:solo,side:'a' as const};
}
const point=(i:number)=>({gameId:String(i),at:'',before:1500+i,rating:1501+i,delta:1,participated:true});

it('aligns ten game slots and skips indirect changes without shifting the remaining games',()=>{
  const results=Array.from({length:21},(_,i)=>result(20-i));
  const data=formBook(results,'josh',[point(20),{...point(19),participated:false},point(11)]);
  expect(data.points.map(p=>p.game.id)).toEqual(['11','12','13','14','15','16','17','18','19','20']);
  expect(data.points.map(p=>p.elo)).toEqual([1512,null,null,null,null,null,null,null,null,1521]);
  expect(data.points.at(-1)?.eloDelta).toBe(1);
  expect(data.points.at(-2)?.eloDelta).toBeNull();
  expect(data.eloDelta).toBe(10);
  expect(data.previous.count).toBe(10);
  expect(data.comparable).toBe(true);
});
it('compares pace with the immediately preceding game, including outside the visible ten',()=>{
  const games=Array.from({length:11},(_,i)=>result(11-i,i===10?120000:60000));
  const data=formBook(games,'josh',[]);
  expect(data.points[0].paceDelta).toBe(.5);
  expect(data.points[1].paceDelta).toBe(0);
  const gap=formBook([result(3),result(2,0),result(1)],'josh',[]);
  expect(gap.points.map(p=>p.paceDelta)).toEqual([null,null,null]);
});
it('tracks just the opposing roster for each game, from either side',()=>{
  const team=result(2);
  team.rivalry={...solo,player_a:'Josh and Brooks',player_b:'Chris and Drew'};
  const members=(...names:string[])=>names.map(name=>({name,id:name.toLowerCase(),created_at:''}));
  team.rivalry.members={a:members('Josh','Brooks'),b:members('Chris','Drew')};
  expect(formBook([team,result(1)],'josh',[]).points.map(p=>p.opponents)).toEqual([['Chris'],['Chris','Drew']]);
  expect(formBook([{...team,side:'b'}],'chris',[]).points[0].opponents).toEqual(['Josh','Brooks']);
});
it('weights pace by actual playing time and leaves missing times blank',()=>{
  const data=formBook([result(3,0),result(2,180000),result(1)],'josh',[]);
  expect(data.current.pace).toBe(.5);
  expect(data.points.map(p=>p.pace)).toEqual([1,1/3,null]);
  expect(data.elo).toBeNull();
  expect(data.paceDelta).toBeNull();
  expect(formBook([],'josh',[]).current.pace).toBeNull();
});
it('follows the personal lineup at each goal and excludes own goals',()=>{
  const r=result(1);
  r.rivalry={...solo,player_a:'Josh and Brooks'};
  const goal=r.game.goals[0];
  const lineup={a:{attack:'josh',defense:'brooks'},b:{attack:'chris',defense:'chris'}};
  r.game.goals=[{...goal,lineup},{...goal,lineup:{...lineup,a:{attack:'brooks',defense:'josh'}}},{...goal,lineup,flags:['own_goal']}];
  const data=formBook([r],'josh',[point(1)]);
  expect(data.current.pace).toBe(1);
  expect(data.current.rungs.attacker).toBe(1);
  expect(data.eloDelta).toBe(1);
});
it('keeps the reset out of ten-game gains even when the chart spans seasons',()=>{
  const current=result(2),old=result(1);
  current.game.ended_at='2027-01-01T08:00:00Z';
  const book=formBook([current,old],'josh',[point(1),{...point(2),before:1500,rating:1501}],{closing:1502,opening:1500});
  expect(book.eloDelta).toBe(2);
  expect(book.points.map(p=>p.elo)).toEqual([1502,1501]);
});
