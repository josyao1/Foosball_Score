import type { Player } from './types';

export type Division = 'd1' | 'd2';
export type DivisionFilter = Division | 'all';
const divisionOne = new Set(['josh', 'joshua', 'brooks', 'andrew', 'kevin', 'chris']);

export function playerDivision(player:Pick<Player,'name'>):Division {
  return divisionOne.has(player.name.trim().toLowerCase()) ? 'd1' : 'd2';
}

// Hidden players still contribute to historical division totals.
const hidden = new Set(['alex', 'emos', 'senara', 'joanna']);
export function visibleInDivisions(player:Pick<Player,'name'>):boolean {
  return !hidden.has(player.name.trim().toLowerCase());
}
