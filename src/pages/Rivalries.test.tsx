// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { Rivalries } from './Rivalries';

vi.mock('../lib/profile', () => ({useProfile: () => null}));
vi.mock('../lib/store', () => ({useStore: () => ({games: [], rivalries: [
  {id: 'singles', player_a: 'Josh', player_b: 'Frank', created_at: ''},
  {id: 'team', player_a: 'Josh and Brooks', player_b: 'Andrew', created_at: ''},
  {id: 'other', player_a: 'Max', player_b: 'Frank', created_at: ''},
]})}));
afterEach(cleanup);

function cards() {
  return screen.getAllByRole('link').filter(link=>link.getAttribute('href')?.startsWith('/rivalry/'));
}

it('matches names case-insensitively across teammates and combines search with format', () => {
  render(<MemoryRouter><Rivalries/></MemoryRouter>);
  const search = screen.getByRole('searchbox');
  expect(cards()).toHaveLength(3);
  fireEvent.change(search, {target: {value: '  JOSH  broo  '}});
  expect(cards().map(card => card.getAttribute('href'))).toEqual(['/rivalry/team']);
  fireEvent.click(screen.getByRole('button', {name:'1v1'}));
  expect(screen.getByText('No rivalries match these filters.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name: 'Clear search'}));
  fireEvent.click(screen.getByRole('button', {name: 'All'}));
  expect(cards()).toHaveLength(3);
  expect((search as HTMLInputElement).value).toBe('');
});

it('includes uneven teams and preserves the format when clearing the name search', () => {
  render(<MemoryRouter><Rivalries/></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', {name:'Teams'}));
  expect(cards()).toHaveLength(1);
  fireEvent.change(screen.getByRole('searchbox'), {target: {value: 'Max'}});
  expect(cards()).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', {name: 'Clear search'}));
  expect(cards().map(card => card.getAttribute('href'))).toEqual(['/rivalry/team']);
  expect(screen.getByRole('button', {name:'Teams'}).getAttribute('aria-pressed')).toBe('true');
});
