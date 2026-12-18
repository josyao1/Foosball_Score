import {expect,it} from 'vitest';
import type {EloGame} from './elo';
import {ELO_CALIBRATION} from './eloCalibration';
import {scheduleStrength} from './schedule';

const [a,b,c]=Object.keys(ELO_CALIBRATION.modes.solo.rows);
function match(x:string,y:string,before:number,method:EloGame['method']='standard'):EloGame {
  return {
    method,game:{ended_at:'2026-12-08T01:00:00Z'},
    changes:[{player:{id:x},before:1500,after:1600},{player:{id:y},before,after:before-100}],
  } as EloGame;
}

it('weights every meeting using frozen singles ratings then pregame ratings',()=>{
  const games=[match(a,b,1500,'legacy'),...Array.from({length:9},()=>match(a,b,1700)),match(a,c,1300)];
  const result=scheduleStrength(games);
  expect(result.get(a)?.average).toBeCloseTo((ELO_CALIBRATION.modes.solo.rows[b].rating+9*1700+1300)/11);
  expect(result.get(a)?.games).toBe(11);
  expect(result.get(b)?.average).toBeCloseTo((ELO_CALIBRATION.modes.solo.rows[a].rating+9*1500)/10);
});

it('excludes even the toughest schedule until the tenth eligible solo game',()=>{
  const games=[...Array.from({length:10},()=>match(a,b,1600)),...Array.from({length:9},()=>match(c,b,1900))];
  const before=scheduleStrength(games);
  expect(before.has(c)).toBe(false);
  expect(before.get(a)?.rank).toBe(1);
  const after=scheduleStrength([...games,match(c,b,1800)]);
  expect(after.get(c)).toEqual({rank:1,games:10,average:1890});
  expect(after.get(a)?.rank).toBe(2);
});

it('ranks hardest first, shares ties and skips the next place',()=>{
  const result=scheduleStrength(Array.from({length:10},()=>[match(a,b,1400),match(a,c,1400)]).flat());
  expect([b,c,a].map(id=>result.get(id)?.rank)).toEqual([1,1,3]);
});

it('ignores team, unfinished, deleted and handicap games',()=>{
  const game=match(a,b,1500);
  const excluded=[{ended_at:null},{deleted_at:'deleted'},{tournament:{start:{a:2,b:0}}}]
    .map(fields=>({...game,game:{...game.game,...fields}} as EloGame));
  const nine=Array.from({length:9},()=>match(a,b,1500));
  expect(scheduleStrength([...nine,...excluded,{...game,changes:[...game.changes,...game.changes]}]).size).toBe(0);
});
