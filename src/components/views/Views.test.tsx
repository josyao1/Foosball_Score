// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { LeagueStats } from '../../pages/LeagueStats';
import { Divisions } from '../../pages/Divisions';
import { PlayerProfile } from '../../pages/PlayerProfile';
import { RivalryCollection } from '../RivalryCollection';
import type { Game, Rivalry } from '../../lib/types';

const store=vi.hoisted(()=>({
  rivalries:[{id:'r',player_a:'Josh',player_b:'Drew',created_at:''}] as Rivalry[],
  games:[{id:'g',rivalry_id:'r',revision:1,started_at:'2026-11-02T19:00:00Z',ended_at:'2026-11-02T19:05:00Z',
    goals:Array.from({length:10},(_,i)=>({id:String(i),actor_side:'b',flags:[],rung:'attacker',elapsed_ms:30000*(i+1),occurred_at:''}))}] as Game[]
}));
vi.mock('../../lib/store',()=>({useStore:()=>store}));
vi.mock('../../lib/profile',()=>({useProfile:()=>'drew'}));
afterEach(cleanup);
const click=(name:string|RegExp)=>fireEvent.click(screen.getByRole('button',{name}));
it('shows the selected side first and shows cumulative playing time on Matchday',()=>{
  const games=[...store.games,{...store.games[0],id:'prior',ended_at:'2026-11-02T17:05:00Z'}, {...store.games[0],id:'live',ended_at:null}];
  render(<MemoryRouter><RivalryCollection {...store} games={games} profile="drew" layout="matchday"/></MemoryRouter>);
  expect(screen.getByRole('heading',{name:'Matchday'})).toBeTruthy();
  expect(screen.queryByRole('link',{name:/Live/})).toBeNull();
  const ticket=screen.getByText('10 min total').closest('a')!;
  expect(ticket.querySelector('.rv-team b')?.textContent).toBe('Drew');
  expect(within(ticket).getByText('10–0')).toBeTruthy();
});
it('shows nine full Matchday tickets and keeps the complete directory accessible',()=>{
  const rivalries=Array.from({length:10},(_,i)=>({...store.rivalries[0],id:String(i),player_a:'Player '+i}));
  const games=rivalries.map(r=>({...store.games[0],id:'g'+r.id,rivalry_id:r.id}));
  render(<MemoryRouter><RivalryCollection rivalries={rivalries} games={games} profile="drew" layout="matchday"/></MemoryRouter>);
  const tickets=within(screen.getByRole('region',{name:'Featured rivalries'})).getAllByRole('link');
  expect(tickets).toHaveLength(9);
  for(const ticket of tickets){
    expect(within(ticket).getByText('5 min total')).toBeTruthy();
    expect(within(ticket).getByText('W')).toBeTruthy();
    expect(within(ticket).getByText('10–0')).toBeTruthy();
  }
  expect(screen.getByRole('link',{name:/All rivalries · 10/}).getAttribute('href')).toBe('/rivalries/all');
});
it('maps repeat D2 wins to one promotion credit and the full matrix record',({onTestFinished})=>{
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-17T20:00:00Z'));
  const original=store.games;
  onTestFinished(()=>{store.games=original;vi.useRealTimers();});
  store.games=[...original,...Array.from({length:9},(_,i)=>({...original[0],id:'earlier-'+i,ended_at:'2026-11-01T18:00:00Z'}))];
  render(<MemoryRouter><Divisions standalone/></MemoryRouter>);
  expect(screen.getByText('1/4 credits')).toBeTruthy();
  click('Matrix');
  expect(screen.getByText('Latest upset').closest('a')?.getAttribute('href')).toBe('/game/g');
  expect(screen.getByRole('button',{name:/Drew vs Josh/}).textContent).toBe('10–0');
});
it('keeps Scorigami deep links and makes the correct Pacific activity cell accessible',()=>{
  render(<MemoryRouter initialEntries={['/league-stats#scorelines']}><LeagueStats/></MemoryRouter>);
  expect(screen.getByRole('heading',{name:'Scorigami'})).toBeTruthy();
  click('Activity');
  const map=screen.getByRole('slider');
  expect(map.getAttribute('aria-valuetext')).toBe('Mon 10am to 12pm, 1 game');
  expect(map.querySelectorAll('[data-empty]')).toHaveLength(83);
  expect(map.querySelector('.current')?.textContent).toBe('1');
  fireEvent.keyDown(map,{key:'ArrowDown'});
  expect(map.getAttribute('aria-valuetext')).toContain('Tue 10am');
  click('Goals');
  expect(screen.getByRole('heading',{name:'Every kind of goal'})).toBeTruthy();
});
it('links milestones to the earning game and filters the inline cabinet',()=>{
  render(<MemoryRouter initialEntries={['/profile?view=classic']}><PlayerProfile/></MemoryRouter>);
  expect(screen.queryByRole('navigation',{name:'Profile layouts'})).toBeNull();
  expect(screen.getByRole('heading',{name:'Career timeline'})).toBeTruthy();
  expect(screen.getByText(/Debut/).closest('a')?.getAttribute('href')).toBe('/game/g');
  fireEvent.click(screen.getByRole('link',{name:'Achievements'}));
  expect(screen.queryByText('Medal rarity')).toBeNull();
  click(/^Locked /);
  const section=screen.getByRole('group',{name:'Filter badges'}).parentElement!;
  expect(within(section).queryByText('Perfect paper')).toBeNull();
  expect(within(section).getAllByText('Secret badge')).toHaveLength(2);
  click(/^Earned /);
  expect(within(section).getByText('Perfect paper')).toBeTruthy();
});
