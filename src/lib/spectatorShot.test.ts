import { expect, it } from 'vitest';
import { TABLE_RODS, spectatorShot } from './spectatorShot';
import type { Goal, Rung, Side } from './types';
function goal(actor_side:Side,rung:Rung,flags:Goal['flags']=[]):Goal {
  return {id:'g',actor_side,rung,flags,occurred_at:'2026-12-01T00:00:00Z',elapsed_ms:1000};
}
it('maps all four rungs for both sides to eight distinct foosball rods',()=>{
  expect(TABLE_RODS).toHaveLength(8);
  for(const side of ['a','b'] as const) for(const rung of ['goalie','defender','middle','attacker'] as const){
    const shot=spectatorShot(goal(side,rung));
    expect(shot.rod).toMatchObject({side,rung});
    expect(shot.path).toContain(side==='a'?'995 80':'5 80');
  }
});
it('gives bank, dunk, combo and own goal distinct routes and flags',()=>{
  const bank=spectatorShot(goal('a','attacker',['bank']));
  const dunk=spectatorShot(goal('a','attacker',['dunk']));
  const combo=spectatorShot(goal('a','attacker',['bank','dunk']));
  const own=spectatorShot(goal('a','attacker',['own_goal']));
  expect([bank.kind,dunk.kind,combo.kind,own.kind]).toEqual(['bank','dunk','combo','own']);
  expect(new Set([bank.path,dunk.path,combo.path,own.path]).size).toBe(4);
  expect(own.credited).toBe('b');
  expect(own.path).toContain('5 80');
});
