// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import TheCrown from './TheCrown';

vi.mock('../lib/store', () => ({useStore: () => ({
  rivalries:[{id:'r',player_a:'josh',player_b:'chris'}],
  games:['a','a','b','a'].map((side,i)=>({
    id:String(i),rivalry_id:'r',ended_at:new Date(i*60000).toISOString(),goals:[{actor_side:side,flags:[]}]
  })),
})}));

it('opens newest first, preserves first holds when reversed and expands the right games', async () => {
  const {container} = render(<MemoryRouter initialEntries={['/the-crown?crown=non-andrew']}><TheCrown/></MemoryRouter>);
  expect(screen.getByRole('button',{name:'Non-Andrew'}).getAttribute('aria-pressed')).toBe('true');
  const rows = () => screen.getAllByRole('listitem');
  expect(rows()[0].querySelector('.peg')?.textContent).toBe('3');
  expect(within(rows()[0]).queryByText('First hold')).toBeNull();
  expect(screen.getAllByText('First hold')).toHaveLength(2);
  fireEvent.click(screen.getByRole('button',{name:'Show oldest first'}));
  expect(within(rows()[0]).getByText('First hold')).toBeTruthy();
  expect(container.querySelectorAll('.result-line')).toHaveLength(0);
  fireEvent.click(rows()[0].querySelector('summary')!);
  const links = await screen.findAllByRole('link');
  expect(links.map(a=>a.getAttribute('href'))).toEqual(['/game/0','/game/1']);
  fireEvent.click(screen.getByRole('button',{name:'D2'}));
  expect(screen.getByText('No qualifying games yet.')).toBeTruthy();
});
