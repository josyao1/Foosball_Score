import { expect,it } from 'vitest';
import { contest, seasonReview, type Reign } from './season';
import { SEASON_ONE_START } from '../lib/seasons';
import type { Game, Rivalry } from '../lib/types';

it('transfers only on a loss by the holder and preserves each defense in the correct reign',()=>{
  const chain:Reign[]=[];
  const meetings=[['josh','chris'],['frank','drew'],['josh','drew'],['chris','josh'],['chris','frank'],['josh','chris']];
  meetings.forEach(([wonBy,lostBy],i)=>contest(chain,{id:String(i),wonBy,lostBy,score:'10–8',date:'Dec 1'}));
  expect(chain.map(r=>[r.start.wonBy,...r.defenses.map(d=>d.id)])).toEqual([['josh','2'],['chris','4'],['josh']]);
});

it('replays qualified division games from day one and keeps cross-division challenges league-only',()=>{
  const rivalries:Rivalry[]=[['josh','chris'],['frank','drew'],['josh','frank'],['frank','newcomer'],['josh and brooks','frank']].map(([player_a,player_b],i)=>({player_a,player_b,id:String(i),created_at:''}));
  const game=(i:number,pair:number,side:'a'|'b'='a'):Game=>({
    id:String(i),rivalry_id:String(pair),started_at:new Date(SEASON_ONE_START-6000000+i*90000).toISOString(),
    ended_at:new Date(SEASON_ONE_START-5940000+i*90000).toISOString(),revision:1,
    goals:Array.from({length:10},(_,j)=>({id:String(j),actor_side:side,rung:'middle',flags:[],elapsed_ms:1000*j,occurred_at:''}))
  });
  const games=Array.from({length:10},(_,i)=>[game(i*2,0),game(i*2+1,1)]).flat();
  games.push(game(20,2,'b'),game(21,3,'b'),game(22,4),
    {...game(23,1,'b'),deleted_at:'2026-12-01'},
    {...game(24,1,'b'),ended_at:new Date(SEASON_ONE_START).toISOString()},
    {...game(25,1,'b'),ended_at:null});
  const data=seasonReview({rivalries,games:games.reverse()},SEASON_ONE_START+1000);
  expect(data.stories.map(s=>s.player)).toEqual(['chris','drew','frank','josh']);
  expect(data.crowns.league.map(r=>r.start.wonBy)).toEqual(['josh','frank','newcomer']);
  expect(data.crowns.d1.map(r=>r.start.wonBy)).toEqual(['josh']);
  expect(data.crowns.d2.map(r=>r.start.wonBy)).toEqual(['frank']);
  expect(data.crowns.d2[0].defenses).toHaveLength(9);
  expect(data.crowns.d1[0].defenses).toHaveLength(9);
});

it('chooses a close repeated series over a frequent sweep and totals active clocks across formats',()=>{
  const rivalries:Rivalry[]=[['aiden','andrew'],['aiden','frank'],['aiden','josh and brooks'],['aiden','drew']]
    .map(([player_a,player_b],i)=>({player_a,player_b,id:String(i),created_at:''}));
  const games:Game[]=Array.from({length:17},(_,i)=>{
    const end=SEASON_ONE_START-(20-i)*120000;
    const sides=i<10?'b'.repeat(10):'ab'.repeat(8)+(i%2?'aa':'bb');
    return {id:String(i),rivalry_id:i<10?'0':i<14?'1':i<16?'3':'2',revision:1,
      started_at:new Date(end-90000).toISOString(),ended_at:new Date(end).toISOString(),
      goals:[...sides].map((side,j)=>({id:String(j),actor_side:side as 'a'|'b',rung:'middle',flags:[],
        elapsed_ms:(j+1)*1000,occurred_at:''}))};
  });
  const s=seasonReview({rivalries,games},SEASON_ONE_START).stories.find(x=>x.player==='aiden')!;
  expect(s).toMatchObject({division:'d2',rival:'frank',meetings:4,duel:{wins:2,us:36,them:36,close:4,turns:3},
    table:{days:1,total:226000,longest:{ms:18000},peak:{ms:226000}}});
  expect(s.time.reduce((a,b)=>a+b)).toBe(72000);
});

it('updates cards through December 31 and excludes games finished at the reset or later',()=>{
  const rivalries=[{id:'duel',player_a:'max',player_b:'drew',created_at:''}];
  const game=(i:number,end:number):Game=>({
    id:String(i),rivalry_id:'duel',revision:1,started_at:new Date(end-60000).toISOString(),
    ended_at:new Date(end).toISOString(),
    goals:Array.from({length:10},(_,j)=>({id:String(j),actor_side:i%2?'a':'b',rung:'middle',flags:[],elapsed_ms:1000*j,occurred_at:''})),
  });
  const reset=Date.parse('2027-01-01T08:00:00Z');
  const games=Array.from({length:10},(_,i)=>game(i,Date.parse('2026-12-16T08:00:00Z')+i*90000));
  const league={rivalries,games};
  const first=seasonReview(league,Date.parse('2026-12-18T08:00:00Z'));
  expect(first.stories.find(s=>s.player==='max')).toMatchObject({games:10,meetings:10});
  games.push(game(10,reset-1));
  const closing=seasonReview(league,reset);
  expect(closing.stories.find(s=>s.player==='max')).toMatchObject({games:11,meetings:11});
  games.push(game(11,reset),game(12,reset+90000));
  expect(seasonReview(league,reset+900000)).toEqual(closing);
});
