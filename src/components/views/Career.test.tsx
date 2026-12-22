// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { fullPlayerProfile } from '../../lib/playerProfile';
import type { Game, Rivalry, Goal } from '../../lib/types';
import { Career } from './Career';

vi.mock('../../lib/store', () => ({useStore: () => ({games:[], tournaments:[]})}));
afterEach(cleanup);
const solo: Rivalry = {id:'solo',player_a:'Josh',player_b:'Frank',created_at:''};
function game(n:number, flags:Goal['flags']=[]):Game {
  const start=Date.UTC(2026,10,1,12,n*10);
  return {id:'g'+n,rivalry_id:'solo',revision:1,started_at:new Date(start).toISOString(),
    ended_at:new Date(start+300000).toISOString(),
    goals:Array.from({length:10},(_,i)=>({id:n+'-'+i,actor_side:'a',rung:'attacker',
      flags:i<2?flags:[],elapsed_ms:(i+1)*30000,occurred_at:new Date(start+(i+1)*30000).toISOString()}))};
}
function open(games:Game[], rivalries=[solo]) {
  const model=fullPlayerProfile(games,rivalries,[],'josh',Date.UTC(2027,0,1))!;
  render(<MemoryRouter><Career model={model}/></MemoryRouter>);
  return within(screen.getByRole('heading',{name:'Career timeline'}).closest('section')!);
}

it('groups personal bests and firsts by game, keeping the first occurrence of a tie',()=>{
  const rows=open([game(3,['bank']),game(2,['dunk']),game(1,['dunk'])]);
  expect(rows.getAllByRole('link')).toHaveLength(2);
  const debut=rows.getByText(/Debut/).closest('a')!;
  expect(debut.getAttribute('href')).toBe('/game/g1');
  expect(debut.textContent).toContain('First shutout');
  expect(debut.textContent).toContain('2 dunks in one game');
  expect(debut.textContent).toContain('10 goals in one game');
  expect(rows.getByText(/3 wins in a row/).closest('a')?.getAttribute('href')).toBe('/game/g3');
  expect(rows.getByText(/First bank shot/).closest('a')?.textContent).toContain('2 banks in one game');
});

it('excludes own goals, teammate shots and unknown shooters from personal shot records',()=>{
  const team={...solo, player_a:'josh and brooks'};
  const match=game(1,['dunk']);
  for (const goal of match.goals.slice(0,6)) goal.lineup={a:{attack:'brooks',defense:'josh'},b:{attack:'frank',defense:'frank'}};
  for (const goal of match.goals.slice(6,9)) goal.lineup={a:{attack:'josh',defense:'brooks'},b:{attack:'frank',defense:'frank'}};
  match.goals[8].flags=['own_goal'];
  const rows=open([match],[team]);
  expect(rows.queryByText(/First dunk/)).toBeNull();
  expect(rows.getByText(/First team win/)).toBeTruthy();
  expect(rows.getByText(/2 goals in one game/)).toBeTruthy();
});

it('fills the newest page, links every hundred goals and pages through without duplicates',()=>{
  const rows=open(Array.from({length:100},(_,i)=>game(i+1)));
  expect(rows.getAllByRole('link')).toHaveLength(7);
  expect(rows.getByText(/Goal no. 1,000/).closest('a')?.getAttribute('href')).toBe('/game/g100');
  const seen:string[]=[];
  for (;;) {
    seen.push(...rows.getAllByRole('link').map(a=>a.getAttribute('href')!));
    const older=rows.getByRole('button',{name:'Older milestones'}) as HTMLButtonElement;
    if (older.disabled) break;
    fireEvent.click(older);
  }
  expect(seen).toEqual([100,90,80,75,70,60,50,40,30,25,20,10,1].map(n=>'/game/g'+n));
});
