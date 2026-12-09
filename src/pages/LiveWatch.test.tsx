// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LiveWatch } from './LiveWatch';
import type { Game, Rivalry } from '../lib/types';
const rivalry:Rivalry={id:'r',player_a:'Josh',player_b:'Brooks',created_at:'2026-01-01'};
const game:Game={id:'g',rivalry_id:'r',revision:1,started_at:'2026-12-01T20:00:00Z',ended_at:null,goals:[
  {id:'goal',actor_side:'a',rung:'attacker',flags:[],elapsed_ms:20000,occurred_at:'2026-12-01T20:00:20Z'}
]};
let activeGame=game;
vi.mock('../lib/store',()=>({useStore:()=>({games:[activeGame],tournaments:[{id:'cup',name:'Winter Doubles Championship'}],rivalries:[rivalry],players:[]})}));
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

it('renders separate approach, impact and rebound legs for a new dunk',()=>{
  const {rerender}=render(route);
  activeGame={...game,goals:[...game.goals,{
    id:'dunk',actor_side:'a',rung:'attacker',flags:['dunk'],
    elapsed_ms:40000,occurred_at:'2026-12-01T20:00:40Z'
  }]};
  rerender(<MemoryRouter initialEntries={['/game/g/watch']}><Routes><Route path="/game/:id/watch" element={<LiveWatch/>}/></Routes></MemoryRouter>);
  const table=screen.getByRole('img',{name:'attacker rung Dunk animation'});
  expect(table.querySelector('.watch-shot-incoming')?.getAttribute('d')).toBe('M 930 80 L 760 80');
  expect(table.querySelector('.watch-shot-trail')?.getAttribute('d')).toBe('M 760 80 L 995 80');
  expect(table.querySelector('.watch-shot-impact')).toBeTruthy();
  expect(table.querySelector('animateMotion')?.getAttribute('keyTimes')).toBe('0;0.58;1');
});

it('opens Elo stakes on demand without game controls, and updates the projected finishes',async()=>{
 const {rerender}=render(route);
 expect(screen.queryByRole('region',{name:'If Josh wins'})).toBeNull();
 const details=document.querySelector('.watch-stakes')!;
 details.setAttribute('open','');fireEvent(details,new Event('toggle'));
 await waitFor(()=>expect(screen.getByRole('region',{name:'If Josh wins'})).toBeTruthy());
 expect(screen.getByText('10–5')).toBeTruthy();
 activeGame={...game,goals:Array.from({length:17},(_,i)=>({...game.goals[0],id:String(i),actor_side:i<9?'a':'b'}))};
 rerender(<MemoryRouter initialEntries={['/game/g/watch']}><Routes><Route path="/game/:id/watch" element={<LiveWatch/>}/></Routes></MemoryRouter>);
 expect(screen.getByText('10–8')).toBeTruthy();expect(screen.getByText('9–11')).toBeTruthy();
 expect(document.querySelector('.watch-team-a.is-match-point')).toBeTruthy();
 activeGame={...activeGame,ended_at:'2026-12-01T20:10:00Z'};rerender(<MemoryRouter initialEntries={['/game/g/watch']}><Routes><Route path="/game/:id/watch" element={<LiveWatch/>}/></Routes></MemoryRouter>);
 expect(document.querySelector('.watch-stakes')).toBeNull();
 expect(document.querySelector('.watch-match-point')).toBeNull();
});
it('keeps every credited goal type on the rail, including own goals and overtime',()=>{
 activeGame={...game,goals:Array.from({length:12},(_,i)=>({...game.goals[0],id:String(i),actor_side:i===11?'b':'a',flags:i===11?['own_goal']:i===1?['bank']:i===2?['dunk']:i===3?['dunk','bank']:[]}))};
 render(route);
 const rail=document.querySelector('.watch-team-a .watch-goal-progress')!;
 expect(rail.querySelectorAll('.goal-ball')).toHaveLength(12);
 for(const kind of ['regular','bank','dunk','combo','own'])expect(rail.querySelector('.goal-ball-'+kind)).toBeTruthy();
 expect(document.querySelectorAll('.watch-team-b .watch-goal-progress .goal-ball')).toHaveLength(0);
});

it.each([
  ['cup',null,'Winter Doubles Championship'],
  ['missing',null,'Live scoreboard'],
  ['cup','2026-12-01T20:15:00Z','Final scoreboard'],
] as const)('shows the correct spectator heading for %s ending at %s',(id,ended_at,heading)=>{
  activeGame={...game,ended_at,tournament:{id,match:'W1-0',a:'a',b:'b',start:{a:0,b:0},number:1}};
  render(route);
  expect(screen.getByRole('heading',{level:1,name:heading})).toBeTruthy();
});
