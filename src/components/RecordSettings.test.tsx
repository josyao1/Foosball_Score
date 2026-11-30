// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { StoreProvider } from '../lib/store';
import { STORAGE_KEY } from '../lib/storage';
import { Backlog } from '../pages/Backlog';
import type { Game } from '../lib/types';
vi.mock('../lib/supabase',()=>({cloudConfigured:false,createCloudRepository:vi.fn()}));
const game=(id:string):Game=>({id,rivalry_id:'r',revision:1,started_at:'2026-11-01T18:00:00Z',ended_at:'2026-11-01T18:10:00Z',goals:Array.from({length:10},(_,i)=>({id:`${id}-${i}`,actor_side:'a',rung:'attacker',flags:i<2?['dunk']:[],elapsed_ms:i*1000,occurred_at:'2026-11-01T18:00:00Z'}))});
afterEach(()=>{cleanup();localStorage.clear();});
it('opens Records in Backlog, saves a tied game and restores automatic selection',async()=>{
 localStorage.setItem(STORAGE_KEY,JSON.stringify({rivalries:[{id:'r',player_a:'josh',player_b:'brooks',created_at:'2026-11-01T18:00:00Z'}],games:[game('a'),game('b')]}));
 render(<StoreProvider><MemoryRouter initialEntries={['/backlog?tab=records']}><Backlog/></MemoryRouter></StoreProvider>);
 await screen.findByText('Dunks in a game');
 expect(screen.getByRole('button',{name:'Records'}).getAttribute('aria-current')).toBe('page');
 const record=screen.getByText('Dunks in a game').closest('details')!;
 fireEvent.click(record.querySelector('summary')!);
 const candidates=within(record).getAllByRole('listitem');
 expect(candidates).toHaveLength(2);
 fireEvent.click(within(candidates[1]).getByRole('button',{name:'Show this game'}));
 await screen.findByText('Dunks in a game: featured game updated for everyone.');
 expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).record_choices[0].game_id).toBe('a');
 expect(within(record).getByRole('button',{name:'Selected'})).toBeTruthy();
 fireEvent.click(within(record).getByRole('button',{name:'Use automatic selection'}));
 await waitFor(()=>expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).record_choices[0].game_id).toBeNull());
});
