import { expect, it } from 'vitest';
import { assignSignatures, bestWins, discoveries, origin, shuffle } from './discoveries';
import type { Match, Point } from './season';

function match(id:string, partner?:string, versus=['b'], won=true):Match {
  const end=Number(id)*60000;
  const p:Point={by:'a',us:10,them:5,save:false,own:false,bank:false,dunk:false,at:50000,rung:'goalie',number:1};
  return {id,partner,versus,won,date:'Dec 1',start:end-50000,end,score:'10–5',
    points:[p],time:[30000,20000,0],changes:0,deficit:0,stopped:0};
}

it('recognizes partners who later traded first singles wins, even for a short history',()=>{
  const games=[match('1','b',['c','d']),match('2',undefined,['b'],false),match('3')];
  const story=origin(games,new Map([['b',{...games[1],won:true,versus:['a']}]]),'4','a');
  expect(story.title).toBe('Teammates first');
  expect(story.steps.map(x=>x.id)).toEqual(['1','2','3']);
  expect(story).toMatchObject({gameNumber:3,attempt:2});
});
it('requires all three pairings in one session without replaying a featured game',()=>{
  const games=[match('1','b',['c','d']),match('2','c',['b','d']),match('3','d',['b','c'])];
  expect(shuffle(games,new Set())?.wins).toBe(3);
  expect(shuffle(games,new Set(['2']))).toBeNull();
  games[2].date='Dec 2';
  expect(shuffle(games,new Set())).toBeNull();
});
it('attributes winning shots to the actual scorer and keeps overtime and shot flags',()=>{
  const games=[match('1'),match('2','b'),match('3'),match('4','b'),match('5')];
  games[0].points[0].own=true;
  games[1].points[0].by='b';
  games[2].won=false;
  games[3].points[0].by='';
  Object.assign(games[4].points[0],{us:12,them:10,dunk:true});
  expect(discoveries(games,'a',[]).winners).toMatchObject([{id:'5',extra:true,dunk:true}]);
});
it('distinguishes winning shots from distinct opponents in a doubles finish',()=>{
  const games=[match('1',undefined,['thomas']),match('2',undefined,['max']),match('3','chris',['josh','frank'])];
  const {winners,choices}=discoveries(games,'a',[]);
  expect(winners).toHaveLength(3);
  expect(choices.find(c=>c.title==='The Collector')?.body).toBe(
    'You hit 3 winning shots against 4 different opponents. One sealed a 10–5 win over Josh and Frank.');
});
it('gives the strongest candidate a shared title and keeps a valid alternate',()=>{
  const choice=(title:string,weight:number)=>({title,body:title,weight});
  const result=assignSignatures([
    {player:'a',choices:[choice('X',60),choice('Y',30)]},
    {player:'b',choices:[choice('X',80)]}
  ]);
  expect(result.map(r=>r.title)).toEqual(['Y','X']);
});

it('ranks only wins, rewards personal saves and keeps short seasons honest',()=>{
  const games=[match('1'),match('2','c',['d','e']),match('3',undefined,['d'],false),match('4'),match('5'),match('6')];
  games[1].points[0].save=true;
  const drama=new Map([['1',100],['2',99],['3',150]]);
  const wins=bestWins(games,'a',drama,()=>.5);
  expect(wins).toHaveLength(4);
  expect(wins[0]).toMatchObject({id:'2',saves:1,partner:'c',title:'Still alive'});
  expect(wins.map(w=>w.id)).not.toContain('3');
  expect(bestWins(games.slice(2,3),'a',drama,()=>.5)).toEqual([]);
  expect(bestWins(games.slice(0,1),'a',drama,()=>.05)).toMatchObject([{id:'1',title:'Long odds'}]);
});
