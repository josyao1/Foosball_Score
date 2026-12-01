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
let activeGame=game;
vi.mock('../lib/store',()=>({useStore:()=>({games:[activeGame],rivalries:[rivalry],players:[]})}));
afterEach(()=>{cleanup();activeGame=game;});
const route=<MemoryRouter initialEntries={['/game/g/watch']}><Routes><Route path="/game/:id/watch" element={<LiveWatch/>}/></Routes></MemoryRouter>;
it('reuses the exact live scoring goal feed, without recording controls or sidebar copy',()=>{
  render(route);
  expect(screen.getByRole('heading',{name:'Live scoreboard'})).toBeTruthy();
  expect(screen.getByRole('group',{name:'Score: Josh 1, Brooks 0'})).toBeTruthy();
  expect(document.querySelectorAll('.watch-table-rod')).toHaveLength(8);
  expect(screen.getByRole('region',{name:'Goal feed'})).toBeTruthy();
  expect(screen.getByText('Latest goal first.')).toBeTruthy();
  expect(screen.queryByText('From the sidelines')).toBeNull();
  expect(screen.queryByText('Just watch the game.')).toBeNull();
  expect(screen.queryByRole('button',{name:/add goal|undo goal|finish game|edit goal/i})).toBeNull();
});
it('highlights the scoring rod and bank special when a new goal arrives',()=>{
  const {rerender}=render(route);
  activeGame={...game,goals:[...game.goals,{
    id:'bank',actor_side:'b',rung:'defender',flags:['bank'],
    elapsed_ms:30000,occurred_at:'2026-12-01T20:00:30Z'
  }]};
  rerender(<MemoryRouter initialEntries={['/game/g/watch']}><Routes><Route path="/game/:id/watch" element={<LiveWatch/>}/></Routes></MemoryRouter>);
  expect(screen.getByRole('img',{name:'defender rung Bank animation'})).toBeTruthy();
  expect(document.querySelector('.watch-table-rod.is-lit[data-rung="defender"][data-side="b"]')).toBeTruthy();
  expect(screen.getByText('BANK!')).toBeTruthy();
  expect(document.querySelector('.watch-table-plan.watch-point-b')).toBeTruthy();
});

it('colors an own-goal trajectory for the team receiving the point',()=>{
  const {rerender}=render(route);
  activeGame={...game,goals:[...game.goals,{
    id:'own',actor_side:'b',rung:'goalie',flags:['own_goal'],
    elapsed_ms:32000,occurred_at:'2026-12-01T20:00:32Z'
  }]};
  rerender(<MemoryRouter initialEntries={['/game/g/watch']}><Routes><Route path="/game/:id/watch" element={<LiveWatch/>}/></Routes></MemoryRouter>);
  expect(document.querySelector('.watch-table-plan.watch-point-a.watch-table-own')).toBeTruthy();
  expect(screen.getByText('OWN GOAL!')).toBeTruthy();
});
