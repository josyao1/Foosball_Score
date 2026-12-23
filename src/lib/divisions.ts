import type { Player } from './types';
import { SEASON_ONE_START } from './seasonDates';

export type Division = 'd1' | 'd2';
export type DivisionFilter = Division | 'all';
const divisionOne = new Set(['josh', 'joshua', 'brooks', 'andrew', 'kevin', 'chris']);

// Promotion is a confirmed roster change, independent of later edits to scores.
export function playerDivision(player:Pick<Player,'name'>, at = Date.now()):Division {
  const name = player.name.trim().toLowerCase();
  return divisionOne.has(name) || (name === 'aiden' && at >= SEASON_ONE_START) ? 'd1' : 'd2';
}

export function promotionTarget(at: number) {
  return at >= SEASON_ONE_START ? 5 : 4;
}

// Hidden players still contribute to historical division totals.
const hidden = new Set(['alex', 'emos', 'senara', 'joanna']);
export function visibleInDivisions(player:Pick<Player,'name'>):boolean {
  return !hidden.has(player.name.trim().toLowerCase());
}
