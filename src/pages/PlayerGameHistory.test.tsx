// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { PlayerGameHistory } from './PlayerGameHistory';
import type { Game, Rivalry } from '../lib/types';

const member=(name:string)=>({id:name,name,created_at:'2026-11-01'});
const rivalries:Rivalry[]=['solo','teams'].map(id=>({
  id,player_a:'Ada',player_b:'Bea',created_at:'2026-11-01',
  members:{a:[member('Ada')],b:id==='solo'?[member('Bea')]:[member('Bea'),member('Cy')]}
}));
const games:Game[]=rivalries.map(({id},i)=>({
  id,rivalry_id:id,revision:1,started_at:'2026-11-01T22:00:00Z',
  ended_at:i?'2026-11-10T01:30:00Z':'2026-11-01T22:01:00Z',
  goals:[{id:'goal',actor_side:'b',rung:'attacker',flags:[],elapsed_ms:1000,occurred_at:'2026-11-01T22:00:01Z'}],
  tournament:i?{id:'cup',match:'final',a:'Ada',b:'Bea',start:{a:0,b:0},number:1}:undefined
}));
vi.mock('../lib/store',()=>({useStore:()=>({games,rivalries,players:[]})}));
vi.mock('../lib/useElo',()=>({useElo:()=>({impacts:new Map([['teams',{changes:[
  {player:member('Ada'),delta:-9},{player:member('Bea'),delta:4.5}
]}]])})}));
afterEach(cleanup);
it('combines tournament and week filters and uses the viewed player’s Elo and Pacific day',()=>{
  render(<MemoryRouter initialEntries={['/players/Bea/games']}><Routes>
    <Route path="/players/:playerId/games" element={<PlayerGameHistory/>}/>
  </Routes></MemoryRouter>);
  expect(screen.getByText('Elo +4.5')).toBeTruthy();
  expect(screen.getByRole('heading',{name:/Mon, Nov 9/})).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Tournament'}));
  expect(screen.getByText('with Cy')).toBeTruthy();
  expect(screen.getByText('vs Ada').closest('a')?.getAttribute('href')).toBe('/game/teams');
  expect(screen.getByRole('button',{name:'Tournament'}).getAttribute('aria-pressed')).toBe('true');
  fireEvent.change(screen.getByLabelText('Week of play'),{target:{value:'2026-10-26'}});
  expect(screen.getByText('No games match these filters.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Show all games'}));
  expect(document.querySelectorAll('a.personal-game')).toHaveLength(2);
});
