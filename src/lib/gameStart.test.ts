import { expect, it, vi } from 'vitest';
import { scrambleSetup } from './gameStart';
import type { Rivalry } from './types';

it('allows every player in every color and position on the first scramble', () => {
  const [a,b,c,d] = ['A','B','C','D'].map(id => ({id, name:id, created_at:''}));
  const rivalry: Rivalry = {
    id:'r', created_at:'', player_a:'A and B', player_b:'C and D',
    members:{a:[a,b],b:[c,d]},
  };
  const random = vi.spyOn(Math, 'random');
  const draws = new Set<string>();
  try {
    // Enumerate the two color choices and two position choices without sampling.
    for (let mask=0; mask<16; mask++) {
      for (const bit of [1,2,4,8]) random.mockReturnValueOnce(mask & bit ? 0.75 : 0.25);
      const {Black,White} = scrambleSetup(rivalry).rosters;
      for (const team of [Black,White]) {
        expect(team.filter(id=>id==='A'||id==='B')).toHaveLength(1);
      }
      const slots = [...Black,...White];
      expect([...slots].sort()).toEqual(['A','B','C','D']);
      draws.add(slots.join(''));
    }
  } finally {
    random.mockRestore();
  }
  expect(draws.size).toBe(16);
});
