// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { PlayerProfile } from './PlayerProfile';
import { selectProfile, useProfile } from '../lib/profile';
import type { Game, Rivalry } from '../lib/types';
const fixture=vi.hoisted(()=>({players:[],rivalries:[{id:'r',player_a:'Josh',player_b:'Andrew',created_at:''}] as Rivalry[],games:[{id:'g',rivalry_id:'r',revision:1,started_at:'2026-01-01T12:00:00Z',ended_at:'2026-01-01T12:01:00Z',goals:[...'aaaaaabbbb'].map((side,i)=>({id:String(i),actor_side:side as 'a'|'b',rung:'attacker',flags:[],elapsed_ms:(i+1)*6000,occurred_at:''}))}] as Game[]}));
vi.mock('../lib/store',()=>({useStore:()=>fixture}));
afterEach(()=>{cleanup();selectProfile(null);});
function Identity(){return <span data-testid="selected">{useProfile()}</span>;}
function open(path='/profile') {
 return render(<MemoryRouter initialEntries={[path]}><Identity/><Routes><Route path="/profile" element={<PlayerProfile/>}/><Route path="/players/:playerId" element={<PlayerProfile/>}/></Routes></MemoryRouter>);
}
it('follows the selected player on My profile and links to the complete game history',()=>{
 selectProfile('josh');open();
 expect(screen.getByRole('link',{name:'Manage profile'}).getAttribute('href')).toBe('/profile/manage');
 expect(screen.getByRole('heading',{name:'Josh',level:1})).toBeTruthy();
 expect(screen.getByRole('link',{name:'All games'}).getAttribute('href')).toBe('/players/josh/games');
 act(()=>selectProfile('andrew'));
 expect(screen.getByRole('heading',{name:'Andrew',level:1})).toBeTruthy();
 expect(screen.getByRole('link',{name:'All games'}).getAttribute('href')).toBe('/players/andrew/games');
});
it('shows the viewed player’s form without changing the selected identity',()=>{
 selectProfile('josh');open('/players/andrew?tab=form');
 expect(screen.queryByRole('link',{name:'Manage profile'})).toBeNull();
 expect(screen.getByRole('heading',{name:'Andrew',level:1})).toBeTruthy();
 expect(screen.getByTestId('selected').textContent).toBe('josh');
 expect(within(screen.getByRole('region',{name:'Recent form'})).getByText('4.00')).toBeTruthy();
 fireEvent.click(screen.getByRole('link',{name:'Matchups'}));
 expect(screen.getByRole('heading',{name:'Partners & opponents'})).toBeTruthy();
 fireEvent.click(screen.getByRole('link',{name:'Achievements'}));
 expect(screen.getByRole('region',{name:'IXL mastery badges'})).toBeTruthy();
 expect(screen.getByTestId('selected').textContent).toBe('josh');
});
it('gives an explicit chooser with no selection and a safe unknown-player page',()=>{
 selectProfile(null);const view=open();
 expect(screen.getByRole('button',{name:'Choose player'})).toBeTruthy();
 view.unmount();open('/players/missing');
 expect(screen.getByRole('heading',{name:'Player not found'})).toBeTruthy();
});
it('paginates long rivalry lists without dropping access to later matchups',()=>{
 const originalRivalries=[...fixture.rivalries],originalGames=[...fixture.games];
 try {
  for(let i=0;i<7;i++){
   fixture.rivalries.push({id:`r${i}`,player_a:'Josh',player_b:`Opponent ${i}`,created_at:''});
   fixture.games.push({...fixture.games[0],id:`g${i}`,rivalry_id:`r${i}`});
  }
  open('/players/josh?tab=matchups');
  expect(document.querySelectorAll('.profile-rivalries li')).toHaveLength(3);
  expect((screen.getByRole('button',{name:'Previous rivalries'}) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button',{name:'Next rivalries'}));
  expect(screen.getByText('4–6 of 8')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Next rivalries'}));
  expect(document.querySelectorAll('.profile-rivalries li')).toHaveLength(2);
  expect((screen.getByRole('button',{name:'Next rivalries'}) as HTMLButtonElement).disabled).toBe(true);
 } finally {fixture.rivalries.splice(0,fixture.rivalries.length,...originalRivalries);fixture.games.splice(0,fixture.games.length,...originalGames);}
});
it('shows the solo rating trail and links the last earned career marker to the right game',()=>{
 open('/players/josh');
 expect(screen.getByRole('img',{name:/Career Elo from/}).closest('button')?.getAttribute('aria-haspopup')).toBe('dialog');
 expect(screen.getByRole('link',{name:/First win/}).getAttribute('href')).toBe('/game/g');
});

it('keeps the Season 0 bookmark on My profile after the Home promotion ends',()=>{
 const original=fixture.games;
 fixture.games=Array.from({length:10},(_,i)=>({...original[0],id:String(i)}));
 vi.useFakeTimers();
 try {
  selectProfile('josh');
  vi.setSystemTime(new Date('2027-01-06T08:00:00Z'));
  const early=open();
  const bookmark=()=>screen.queryByRole('link',{name:'Season 0 Wrapped'});
  expect(bookmark()).toBeNull();
  early.unmount();
  vi.setSystemTime(new Date('2027-02-15T08:00:00Z'));
  const mine=open();
  expect(bookmark()?.getAttribute('href')).toBe('/wrapped.html?id=josh');
  act(()=>selectProfile('andrew'));
  expect(bookmark()?.getAttribute('href')).toBe('/wrapped.html?id=andrew');
  mine.unmount();
  open('/players/josh');
  expect(bookmark()).toBeNull();
 } finally {fixture.games=original; vi.useRealTimers();}
});
