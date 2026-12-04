// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LiveScoringLayout } from './LiveScoringLayout';
afterEach(cleanup);
it('places the spectator count above the far player, pluralizes, and removes it at zero',()=>{
  const props={rivalry:{id:'r',player_a:'Josh',player_b:'Brooks',created_at:''},scores:{a:0,b:0},near:'a' as const,disabled:false,onGoal:vi.fn()};
  const {rerender,container}=render(<LiveScoringLayout {...props} spectatorCount={1}/>);
  expect(screen.getByRole('status').textContent).toBe('1 spectator');
  expect(container.querySelector('.live-spectator-count')?.nextElementSibling?.textContent).toBe('Brooks');
  rerender(<LiveScoringLayout {...props} spectatorCount={2}/>);
  expect(screen.getByRole('status').textContent).toBe('2 spectators');
  rerender(<LiveScoringLayout {...props} spectatorCount={0}/>);
  expect(container.querySelector('.live-spectator-count')).toBeNull();
  expect(container.querySelector('.live-layout-table')?.firstElementChild?.textContent).toBe('Brooks');
});
