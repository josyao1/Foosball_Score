// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { Tournaments } from './Tournaments';
import type { Tournament } from '../lib/tournaments';

HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };

const state = vi.hoisted(() => ({ tournaments: [] as Tournament[], games: [], rivalries: [], players: [
  { id: 'a', name: 'Josh', created_at: '' }, { id: 'b', name: 'Chris', created_at: '' },
], saveTournament: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../lib/store', () => ({ useStore: () => state }));
vi.mock('../lib/profile', () => ({ useProfile: () => null }));
vi.mock('../lib/useElo', () => ({ useElo: () => ({ rows: [] }) }));
vi.mock('../components/TournamentRecords', () => ({ TournamentRecords: () => null }));
const draw = (id: string, starts_at?: string): Tournament => ({
  id, starts_at, name: id, created: '2026-12-01', revision: 1, double: false, best: 1, rounds: {}, forfeits: {},
  entries: state.players.map(p => ({ ...p, rating: 1500, penalty: 0 })),
});
function show(path = '/tournaments') {
  render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path='/tournaments' element={<Tournaments />} />
    <Route path='/tournaments/:id' element={<Tournaments />} />
  </Routes></MemoryRouter>);
}
afterEach(() => { cleanup(); vi.useRealTimers(); state.tournaments = []; vi.clearAllMocks(); });

it('separates scheduled draws and moves them to Active when due without a reload', () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-10T18:00:00Z'));
  state.tournaments = [draw('Today'), draw('Later', '2026-12-10T18:01:00Z')];
  show();
  const section = (name: string) => within(screen.getByRole('heading', {name}).closest('section')!);
  expect(section('Scheduled tournaments 1').getByRole('link', {name:/Later/})).toBeTruthy();
  expect(section('Active tournaments 1').queryByRole('link', {name:/Later/})).toBeNull();
  act(() => vi.advanceTimersByTime(60_000));
  expect(section('Active tournaments 2').getByRole('link', {name:/Later/})).toBeTruthy();
  expect(screen.getByRole('heading', {name:'Scheduled tournaments 0'})).toBeTruthy();
});
it('shows the future bracket without play controls, then opens them when due', () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-10T18:00:00Z'));
  state.tournaments = [draw('Later', '2026-12-10T18:01:00Z')];
  show('/tournaments/Later');
  expect(screen.getByText(/Games open at the scheduled start/)).toBeTruthy();
  expect(screen.queryByRole('button', {name:'Start game 1'})).toBeNull();
  act(() => vi.advanceTimersByTime(60_000));
  expect(screen.getByRole('button', {name:'Start game 1'})).toBeTruthy();
});
it('preserves the entered local time through review and saves it as UTC', async () => {
  show();
  fireEvent.click(screen.getByRole('button', {name:'New'}));
  fireEvent.input(screen.getByLabelText(/Scheduled start/), {target: {value:'2099-12-15T18:30'}});
  fireEvent.click(screen.getByRole('button', {name:'Review draw'}));
  expect(screen.getByText(/Starts Dec 15, 2099/)).toBeTruthy();
  await act(async () => fireEvent.click(screen.getByRole('button', {name:'Schedule tournament'})));
  expect(state.saveTournament).toHaveBeenCalledWith(expect.objectContaining({ starts_at: new Date('2099-12-15T18:30').toISOString() }));
});
