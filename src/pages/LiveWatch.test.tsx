// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LiveWatch } from './LiveWatch';
import type { Game, Rivalry } from '../lib/types';
const rivalry:Rivalry={id:'r',player_a:'Josh',player_b:'Brooks',created_at:'2026-01-01'};
const game:Game={id:'g',rivalry_id:'r',revision:1,started_at:'2026-12-01T20:00:00Z',ended_at:null,goals:[
  {id:'goal',actor_side:'a',rung:'attacker',flags:[],elapsed_ms:20000,occurred_at:'2026-12-01T20:00:20Z'}
]};
vi.mock('../lib/store',()=>({useStore:()=>({games:[game],rivalries:[rivalry],players:[]})}));
afterEach(cleanup);
it('shows a read-only live score with recorded goal details and no scoring buttons',()=>{
  render(<MemoryRouter initialEntries={['/game/g/watch']}><Routes><Route path="/game/:id/watch" element={<LiveWatch/>}/></Routes></MemoryRouter>);
  expect(screen.getByRole('group',{name:'Score: Josh 1, Brooks 0'})).toBeTruthy();
  expect(document.querySelectorAll('.watch-table-rod')).toHaveLength(8);
  expect(screen.getByRole('region',{name:'Latest goals'})).toBeTruthy();
  expect(screen.getByText('Spectator view · Read only')).toBeTruthy();
  expect(screen.queryByRole('button',{name:/add goal|undo goal|finish game/i})).toBeNull();
});
