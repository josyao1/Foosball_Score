// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MatchClock } from './MatchClock';
import type { Game } from '../lib/types';

const game:Game = {id:'match',rivalry_id:'r',revision:1,started_at:'2026-12-01T12:00:00Z',ended_at:null,goals:[]};
afterEach(() => {cleanup();vi.restoreAllMocks();vi.useRealTimers();});

it('only ticks the time display during visible live play', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(game.started_at));
  let hidden=false;
  vi.spyOn(document,'hidden','get').mockImplementation(()=>hidden);
  const parent=vi.fn(()=> <MatchClock game={game}/>);
  const Parent=parent;
  const view=render(<Parent/>);
  act(()=>{vi.advanceTimersByTime(5000);});
  expect(screen.getByText('0:05')).toBeTruthy();
  expect(parent).toHaveBeenCalledTimes(1);
  hidden=true;
  act(()=>{document.dispatchEvent(new Event('visibilitychange'));});
  expect(vi.getTimerCount()).toBe(0);
  act(()=>{vi.advanceTimersByTime(7000);});
  hidden=false;
  act(()=>{document.dispatchEvent(new Event('visibilitychange'));});
  expect(screen.getByText('0:12')).toBeTruthy();
  view.rerender(<MatchClock game={{...game,paused_at:'2026-12-01T12:00:10Z'}}/>);
  expect(vi.getTimerCount()).toBe(0);
  expect(screen.getByText('0:10')).toBeTruthy();
  view.rerender(<MatchClock game={game}/>);
  expect(vi.getTimerCount()).toBe(1);
  view.rerender(<MatchClock game={{...game,ended_at:'2026-12-01T12:00:11Z'}}/>);
  expect(vi.getTimerCount()).toBe(0);
  expect(screen.getByText('0:11')).toBeTruthy();
});
