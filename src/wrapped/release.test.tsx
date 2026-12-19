// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Data } from '../lib/types';

const load=vi.hoisted(()=>vi.fn<()=>Promise<Data>>());
vi.mock('../lib/supabase',()=>({cloudConfigured:true,createCloudRepository:()=>({load})}));

async function open(date:string){
  vi.spyOn(Date,'now').mockReturnValue(Date.parse(date));
  history.replaceState(null,'','/wrapped.html?id=max');
  document.body.innerHTML='<div id="root"></div>';
  await act(async()=>{await import('./main');await vi.dynamicImportSettled();});
}
afterEach(()=>{vi.restoreAllMocks();vi.resetModules();});

it('keeps direct bookmarks closed before the reset without loading the league',async()=>{
  await open('2027-01-01T07:59:59Z');
  expect(screen.getByText(/opens Jan 1, 2027/)).toBeTruthy();
  expect(load).not.toHaveBeenCalled();
});

it('replays the bookmarked player after the Home banner expires with one league read across chapters',async()=>{
  load.mockResolvedValue({
    rivalries:[{id:'duel',player_a:'max',player_b:'drew',created_at:''}],
    games:Array.from({length:10},(_,i)=>({
      id:String(i),revision:1,rivalry_id:'duel',started_at:'2026-12-31T09:00:00Z',ended_at:'2026-12-31T09:01:00Z',
      goals:Array.from({length:10},(_,j)=>({id:String(j),actor_side:i%2?'a':'b',rung:'middle',flags:[],elapsed_ms:1000*j,occurred_at:''})),
    })),
  });
  await open('2027-02-15T08:00:00Z');
  expect(document.title).toMatch(/^max · Season 0 Wrapped/);
  expect(screen.queryByLabelText('Preview player')).toBeNull();
  expect(screen.getByRole('link',{name:'My profile'}).getAttribute('href')).toBe('/profile');
  fireEvent.click(screen.getByRole('button',{name:'Signature'}));
  expect(location.search).toBe('?id=max&chapter=5');
  expect(load).toHaveBeenCalledTimes(1);
});
