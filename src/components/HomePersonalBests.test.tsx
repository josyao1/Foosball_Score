// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { HomePersonalBests } from './HomePersonalBests';
import { selectProfile } from '../lib/profile';
import type { Game, Rivalry } from '../lib/types';
const now=Date.parse('2026-12-02T20:00:00Z');
const solo:Rivalry={id:'solo',player_a:'Josh',player_b:'Brooks',created_at:''};
const uneven:Rivalry={id:'uneven',player_a:'Josh and Brooks',player_b:'Chris',created_at:''};
const state={players:[],rivalries:[solo,uneven],games:[] as Game[]};
vi.mock('../lib/store',()=>({useStore:()=>state}));
function game(id:string,seq:string,rivalry_id='solo',minutes=5):Game {
  return {id,rivalry_id,revision:1,started_at:'2026-12-01T19:00:00Z',ended_at:'2026-12-01T20:00:00Z',goals:[...seq].map((side,i)=>({id:String(i),actor_side:side==='a'?'a':'b',rung:'attacker',flags:[],elapsed_ms:(i+1)/seq.length*minutes*60000,occurred_at:'2026-12-01T19:00:00Z'}))};
}
afterEach(()=>{cleanup();selectProfile(null);state.games=[];});
it('shows three linked solo bests and excludes teammate, deleted and future results',()=>{
  selectProfile('josh');
  state.games=[game('comeback','bbbbbaaaaaaaaaa'),game('team','aaaaaaaaaaaaaaaaaaaa','uneven'),
    {...game('deleted','aaaaaaaaaaaaaaaaaaaa'),deleted_at:'yes'},
    {...game('future','aaaaaaaaaaaaaaaaaaaa'),ended_at:'2026-12-03T20:00:00Z'}];
  render(<MemoryRouter><HomePersonalBests now={now}/></MemoryRouter>);
  expect(screen.getAllByRole('link')).toHaveLength(3);
  expect(screen.getByRole('link',{name:/Biggest run 10 straight/}).getAttribute('href')).toBe('/game/comeback');
  expect(screen.getByRole('link',{name:/Best comeback 5 goals down/})).toBeTruthy();
  expect(screen.getByRole('link',{name:/Quickest win 5:00/})).toBeTruthy();
  expect(screen.queryByText('Highest-rated game')).toBeNull();
});
it('includes the solo side of 1v2 and updates when the selected player changes',()=>{
  selectProfile('chris');state.games=[game('uneven-win','aabbbbbbbbbb','uneven',3)];
  render(<MemoryRouter><HomePersonalBests now={now}/></MemoryRouter>);
  expect(screen.getByRole('link',{name:/Quickest win 3:00.*10–2 vs Josh & Brooks/})).toBeTruthy();
  act(()=>selectProfile('josh'));
  expect(screen.queryAllByRole('link')).toHaveLength(0);
  expect(screen.getAllByText('No qualifying game yet')).toHaveLength(3);
  act(()=>selectProfile(null));
  expect(screen.queryByRole('region',{name:'Your best games'})).toBeNull();
});
