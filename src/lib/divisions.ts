import type { Player } from './types';

export type Division = 'd1' | 'd2';
export type DivisionFilter = Division | 'all';
const divisionOne = new Set(['josh', 'joshua', 'brooks', 'andrew', 'kevin', 'chris']);

export function playerDivision(player:Pick<Player,'name'>):Division {
  return divisionOne.has(player.name.trim().toLowerCase()) ? 'd1' : 'd2';
}
