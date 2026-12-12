// @vitest-environment jsdom
import {act, cleanup, render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach, expect, it, vi} from 'vitest';
import {App} from './App';
import {StoreProvider} from './lib/store';
import {readBatch, saveSession, scoringKey} from './lib/scoringSession';
import type {Game, Goal, Rivalry} from './lib/types';

const repo=vi.hoisted(()=>({load:vi.fn(),saveGame:vi.fn()}));
vi.mock('./lib/supabase',()=>({cloudConfigured:true,createCloudRepository:()=>repo}));
vi.mock('./lib/commentsRepository',async importOriginal=>{
  const local=await importOriginal<typeof import('./lib/commentsRepository')>();
  return {...local,createCloudCommentsRepository:()=>local.createLocalCommentsRepository(localStorage,'tester',()=>({game,rivalry}))};
});
const game:Game={id:'g',rivalry_id:'r',revision:4,started_at:'2026-01-01T00:00:00Z',ended_at:null,goals:[]};
const rivalry:Rivalry={id:'r',player_a:'Ada',player_b:'Bea',created_at:game.started_at};
const goal:Goal={actor_side:'a',rung:'middle',id:'queued',flags:[],occurred_at:game.started_at,elapsed_ms:0};
function open(id='g') {
  render(<MemoryRouter initialEntries={['/game/'+id]}><StoreProvider><App/></StoreProvider></MemoryRouter>);
}
afterEach(()=>{cleanup();sessionStorage.clear();vi.restoreAllMocks();vi.resetAllMocks();});

it('recovers the last scorer when the initial cloud read fails and waits for shared data before replaying',async()=>{
  vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
  repo.load.mockResolvedValue({games:[game],rivalries:[rivalry]});
  open();
  await screen.findByRole('heading',{name:'Live game'});
  cleanup();
  saveSession(scoringKey(game),{revision:4,goals:[goal]});
  repo.load.mockRejectedValue(new Error('Failed to fetch'));
  open('different');
  await screen.findByText('Having trouble refreshing');
  expect(screen.queryByRole('heading',{name:'Live game'})).toBeNull();
  cleanup();
  open();
  await screen.findByRole('heading',{name:'Live game'});
  expect(screen.getByText(/1 unsynced goal/)).toBeTruthy();
  expect(repo.saveGame).not.toHaveBeenCalled();
  repo.load.mockResolvedValue({games:[game],rivalries:[rivalry]});
  repo.saveGame.mockResolvedValue({...game,goals:[goal],revision:5});
  await act(async()=>{window.dispatchEvent(new Event('online'));});
  await waitFor(()=>expect(repo.saveGame).toHaveBeenCalledTimes(1));
  expect(repo.saveGame.mock.calls[0][0]).toMatchObject({id:'g',revision:4,goals:[goal]});
  expect(readBatch(scoringKey(game))).toBeNull();
});
