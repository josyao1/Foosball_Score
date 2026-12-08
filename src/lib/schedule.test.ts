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
  const games=[match(a,b,1500,'legacy'),match(a,b,1700),match(a,c,1300)];
  const result=scheduleStrength(games);
  expect(result.get(a)?.average).toBeCloseTo((ELO_CALIBRATION.modes.solo.rows[b].rating+1700+1300)/3);
  expect(result.get(a)?.games).toBe(3);
  expect(result.get(b)?.average).toBeCloseTo((ELO_CALIBRATION.modes.solo.rows[a].rating+1500)/2);
});

it('ranks hardest first, shares ties and skips the next place',()=>{
  const result=scheduleStrength([match(a,b,1400),match(a,c,1400)]);
  expect([b,c,a].map(id=>result.get(id)?.rank)).toEqual([1,1,3]);
});

it('ignores team, unfinished, deleted and handicap games',()=>{
  const game=match(a,b,1500);
  const excluded=[{ended_at:null},{deleted_at:'deleted'},{tournament:{start:{a:2,b:0}}}]
    .map(fields=>({...game,game:{...game.game,...fields}} as EloGame));
  expect(scheduleStrength([...excluded,{...game,changes:[...game.changes,...game.changes]}]).size).toBe(0);
});
