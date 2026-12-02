// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Dashboard } from './Dashboard';
import { selectProfile } from '../lib/profile';
import { DEFAULT_WEEKLY_SETTINGS } from '../lib/weeklyFeature';
import type { Game, Rivalry } from '../lib/types';
const first:Rivalry={id:'first',player_a:'Ada',player_b:'Bea',created_at:''};
const second:Rivalry={...first,id:'second',player_a:'Cy'};
const games:Game[]=[first,second].map(r=>({id:r.id,rivalry_id:r.id,revision:1,started_at:'2026-11-24T18:00:00Z',ended_at:'2026-11-24T18:10:00Z',
 goals:[...('ab'.repeat(8)+'aa')].map((side,i)=>({id:String(i),actor_side:side==='a'?'a':'b',rung:'attacker',flags:[],elapsed_ms:(i+1)*30000,occurred_at:'2026-11-24T18:00:00Z'}))}));
const state={games,rivalries:[first,second],players:[],weekly_settings:{...DEFAULT_WEEKLY_SETTINGS},loading:false};
vi.mock('../lib/store',()=>({useStore:()=>state}));
vi.mock('./Home',()=>({NewRivalry:({onClose}:{onClose:()=>void})=><button onClick={onClose}>Close rivalry picker</button>}));
beforeEach(()=>{vi.useFakeTimers();vi.setSystemTime(new Date('2026-11-24T20:00:00Z'));localStorage.clear();selectProfile(null);state.weekly_settings={...DEFAULT_WEEKLY_SETTINGS};});
afterEach(()=>{cleanup();selectProfile(null);vi.useRealTimers();});
it('puts personal information before clearly labeled league totals and updates shortcuts with the selected player',()=>{
 render(<MemoryRouter><Dashboard/></MemoryRouter>);
 expect(screen.getByRole('region',{name:'Game of the week'})).toBeTruthy();
 expect(screen.queryByRole('tab',{name:'Play next'})).toBeNull();
 expect(screen.queryByRole('link',{name:'Open matchup'})).toBeNull();
 expect(screen.getByRole('region',{name:'Around the table'})).toBeTruthy();
 expect(screen.getByRole('button',{name:'Choose your player'})).toBeTruthy();
 act(()=>selectProfile('cy'));
 expect(screen.getByRole('heading',{name:'Cy'})).toBeTruthy();
 expect(screen.getByRole('link',{name:'My games'}).getAttribute('href')).toBe('/players/cy/games');
 const personal=screen.getByRole('region',{name:'Your home'}), league=screen.getByRole('region',{name:'League overview'});
 expect(personal.compareDocumentPosition(league)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
 expect(within(league).getByText('League goals')).toBeTruthy();
 act(()=>selectProfile(null));
 expect(screen.queryByRole('link',{name:'My games'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'New game'}));
 expect(screen.getByRole('button',{name:'Close rivalry picker'})).toBeTruthy();
});
it('still shows the personal summary and history when the shared weekly feature is off',()=>{
 state.weekly_settings.enabled=false;
 render(<MemoryRouter><Dashboard/></MemoryRouter>);
 expect(screen.queryByRole('tab')).toBeNull();
 expect(screen.getByRole('region',{name:'Your home'})).toBeTruthy();
 expect(screen.getByRole('link',{name:'See all'})).toBeTruthy();
});

it('does not display a future-dated game as live or include it in league totals',()=>{
 const future:Game={...games[0],id:'future-live',started_at:'2026-11-25T20:00:00Z',ended_at:null,goals:[]};
 state.games=[...games,future];
 try {
  render(<MemoryRouter><Dashboard/></MemoryRouter>);
  expect(screen.queryByRole('region',{name:'Live games'})).toBeNull();
  const league=within(screen.getByRole('region',{name:'League overview'}));
  expect(league.getByText('League games').parentElement?.textContent).toContain('2');
 } finally { state.games=games; }
});

it('switches only the league scope and excludes deleted, live and orphaned records',()=>{
 const older={...games[0],id:'older',ended_at:'2026-11-10T18:10:00Z'};
 state.games=[...games,older,{...games[0],id:'deleted',deleted_at:'2026-11-24'}, {...games[0],id:'orphan',rivalry_id:'missing'}];
 try {
  selectProfile('ada');render(<MemoryRouter><Dashboard/></MemoryRouter>);
  const league=within(screen.getByRole('region',{name:'League overview'}));
  expect(league.getByText('League games').parentElement?.textContent).toContain('2');
  fireEvent.click(league.getByRole('button',{name:'All time'}));
  expect(league.getByText('League games').parentElement?.textContent).toContain('3');
  expect(screen.getByLabelText('Weekly record').textContent).toContain('1W–0L');
 } finally {state.games=games;}
});

it('keeps spectator and scoring links separate and live games out of completed totals',()=>{
 state.games=[...games,{...games[0],id:'live',ended_at:null}];
 try {
  render(<MemoryRouter><Dashboard/></MemoryRouter>);
  const live=within(screen.getByRole('region',{name:'Live games'}));
  expect(live.getByRole('link',{name:'Watch live: Ada vs Bea'}).getAttribute('href')).toBe('/game/live/watch');
  expect(live.getByRole('link',{name:'Score game'}).getAttribute('href')).toBe('/game/live');
  const league=within(screen.getByRole('region',{name:'League overview'}));
  expect(league.getByText('League games').parentElement?.textContent).toContain('2');
 } finally {state.games=games;}
});
