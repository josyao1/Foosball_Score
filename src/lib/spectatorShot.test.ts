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

it('dunk rebounds visibly from the attacker rod toward the goal for both teams',()=>{
  const black=spectatorShot(goal('a','attacker',['dunk']));
  const white=spectatorShot(goal('b','attacker',['dunk']));
  expect(black).toMatchObject({
    incomingPath:'M 930 80 L 760 80',
    returnPath:'M 760 80 L 995 80',
    path:'M 930 80 L 760 80 L 995 80',
    kind:'dunk'
  });
  expect(white).toMatchObject({
    incomingPath:'M 70 80 L 240 80',
    returnPath:'M 240 80 L 5 80',
    path:'M 70 80 L 240 80 L 5 80'
  });
  for(const shot of [black,white]){
    expect(shot.impactFraction).toBeGreaterThan(0);
    expect(shot.impactFraction).toBeLessThan(1);
  }
});
it('dunk plus bank rebounds off the rod and hits the wall on its way to goal',()=>{
  for(const side of ['a','b'] as const) {
    const shot=spectatorShot(goal(side,'attacker',['bank','dunk']));
    expect(shot.kind).toBe('combo');
    expect(shot.incomingPath).not.toBeNull();
    expect(shot.returnPath).toContain(`L ${shot.bankX} 8 L ${side==='a'?995:5} 80`);
    expect(shot.path).toContain(shot.returnPath!.replace('M ','L ').replace(/^L \d+ 80 /,''));
  }
});
it('ordinary goals and bank-only goals retain their original trajectories',()=>{
  for(const flags of [[],['bank'],['own_goal']] as Goal['flags'][]) {
    const shot=spectatorShot(goal('a','attacker',flags));
    expect(shot.incomingPath).toBeNull();
    expect(shot.returnPath).toBeNull();
    expect(shot.impactFraction).toBeNull();
  }
});

it('banks travel in two straight legs meeting at the wall, for either side',()=>{
 for(const side of ['a','b'] as const){
  const shot=spectatorShot(goal(side,'defender',['bank']));
  expect(shot.path).toBe(`M ${shot.rod.x*10} 80 L ${shot.bankX} 8 L ${side==='a'?995:5} 80`);
  expect(shot.path).not.toMatch(/[QC]/);
 }
});
