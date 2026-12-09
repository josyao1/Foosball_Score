// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TournamentGameScore } from './TournamentGameScore';
import type { Game } from '../lib/types';

afterEach(cleanup);
it('keeps scores aligned with players when game sides swap, including starting points', () => {
  const game: Game = { id:'game', rivalry_id:'r', revision:1, started_at:'2026-12-08', ended_at:'2026-12-08',
    tournament:{id:'t',match:'W1-0',number:2,a:'max',b:'jeremy',start:{a:2,b:0}},
    goals:(['a','b','b'] as const).map((actor_side,i)=>({id:String(i),actor_side,flags:[],rung:'attacker',elapsed_ms:i*1000,occurred_at:'2026-12-08'})) };
  render(<MemoryRouter><TournamentGameScore game={game} index={1} players={[{id:'jeremy',name:'jeremy'},{id:'max',name:'max'}]} /></MemoryRouter>);
  const link = screen.getByRole('link', {name:'Game 2, jeremy 2, max 3'});
  expect(link.getAttribute('href')).toBe('/game/game');
  expect([...link.children].map(el=>el.textContent)).toEqual(['2','3']);
  expect(link.children[1].className).toBe('leading');
});
