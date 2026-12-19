// @vitest-environment jsdom
import { MemoryRouter } from 'react-router-dom';
import { cleanup,fireEvent,render,screen,within } from '@testing-library/react';
import { afterEach,expect,it,vi } from 'vitest';
import { Backlog } from '../pages/Backlog';
import { SEASON_ONE_START } from '../lib/seasons';
import { reviewingFromBacklog } from '../wrapped/backlogPreview';

vi.mock('../lib/store',()=>({useStore:()=>({
  cloud:true,
  rivalries:[{id:'r',player_a:'josh',player_b:'max',created_at:''}],
  players:[{id:'new',name:'new',created_at:''}],
  games:Array.from({length:10},(_,i)=>({id:String(i),rivalry_id:'r',ended_at:'2026-12-01T09:00:00Z',
    goals:[{id:'1',actor_side:'a',flags:[]}]})),
  loadBacklog:async()=>({rivalries:[],games:[]}),
})}));
afterEach(()=>{cleanup();vi.useRealTimers();sessionStorage.clear();});
it('lists all eligible recaps and opens the selected player from Backlog',()=>{
  vi.useFakeTimers().setSystemTime(SEASON_ONE_START-1000);
  render(<MemoryRouter initialEntries={['/backlog?tab=wrapped']}><Backlog/></MemoryRouter>);
  expect(screen.getByRole('button',{name:'Wrapped'}).getAttribute('aria-current')).toBe('page');
  const previews=within(screen.getByRole('heading',{name:'Season 0 Wrapped'}).parentElement!);
  expect(previews.getAllByRole('link')).toHaveLength(3);
  expect(previews.getByRole('link',{name:'League Wrapped'}).getAttribute('href')).toContain('&league');
  const link=previews.getByRole('link',{name:'max'}) as HTMLAnchorElement;
  link.addEventListener('click',event=>event.preventDefault());
  fireEvent.click(link);
  expect(new URL(link.href).searchParams.get('id')).toBe('max');
  expect(reviewingFromBacklog(new URL(link.href).searchParams)).toBe(true);
  expect(reviewingFromBacklog(new URLSearchParams('id=max'))).toBe(false);
  vi.setSystemTime(SEASON_ONE_START);
  expect(reviewingFromBacklog(new URL(link.href).searchParams)).toBe(false);
});
it('retires the preview tab at release',async()=>{
  vi.useFakeTimers().setSystemTime(SEASON_ONE_START);
  render(<MemoryRouter initialEntries={['/backlog?tab=wrapped']}><Backlog/></MemoryRouter>);
  expect(screen.queryByRole('button',{name:'Wrapped'})).toBeNull();
  expect(screen.getByRole('button',{name:'Trash'}).getAttribute('aria-current')).toBe('page');
});
