import type { Player } from './types';
import { SEASON_ONE_START } from './seasonDates';

export type Division = 'd1' | 'd2';
export type DivisionFilter = Division | 'all';
const divisionOne = new Set(['josh', 'joshua', 'brooks', 'andrew', 'kevin', 'chris']);

const seasonOnePromotions = new Set(['aiden', 'frank']);
export function playerDivision(player:Pick<Player,'name'>, at = Date.now()):Division {
  const name = player.name.trim().toLowerCase();
  return divisionOne.has(name) || (at >= SEASON_ONE_START && seasonOnePromotions.has(name)) ? 'd1' : 'd2';
}

export function promotionTarget(at: number) {
  return at >= SEASON_ONE_START ? 5 : 4;
}

// Hidden players still contribute to historical division totals.
const hidden = new Set(['alex', 'emos', 'senara', 'joanna']);
export function visibleInDivisions(player:Pick<Player,'name'>):boolean {
  return !hidden.has(player.name.trim().toLowerCase());
}
