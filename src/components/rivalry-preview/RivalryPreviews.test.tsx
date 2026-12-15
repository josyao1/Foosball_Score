// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import type { Game, Player, Rivalry, Side } from '../../lib/types';
import RivalryPreviews from './RivalryPreviews';
import { buildEntries, sortEntries } from './model';

const { data } = vi.hoisted(() => ({ data: { profile: 'josh' as string | null, rivalries: [] as Rivalry[], games: [] as Game[] } }));
vi.mock('../../lib/store', () => ({ useStore: () => data }));
vi.mock('../../lib/profile', async importOriginal => ({ ...await importOriginal<typeof import('../../lib/profile')>(), useProfile: () => data.profile }));
const player = (name: string): Player => ({ id: name, name, created_at: '2026-12-01' });
const josh = player('josh'), brooks = player('brooks'), chris = player('chris');
const rivalry = (id: string, a: Player[], b: Player[]): Rivalry => ({ id, player_a: a.map(p => p.name).join(' & '), player_b: b.map(p => p.name).join(' & '), members: { a, b }, created_at: '2026-12-01' });
const game = (id: string, rivalry_id: string, side: Side): Game => ({ id, rivalry_id, started_at: '2026-12-01T12:00:00Z', ended_at: '2026-12-01T12:10:00Z', revision: 1, goals: [{ id, actor_side: side, flags: [], rung: 'attacker', elapsed_ms: 600000, occurred_at: '2026-12-01T12:10:00Z' }] });
afterEach(() => { cleanup(); data.profile = 'josh'; });
function fixture() {
  data.rivalries = [rivalry('r', [josh], [brooks]), rivalry('team', [josh, chris], [brooks])];
  data.games = [game('a', 'r', 'a'), game('b', 'r', 'b'), game('c', 'r', 'b'), game('d', 'team', 'a')];
}
it('limits closest sorting to established series and ignores deleted games', () => {
  const rs = [rivalry('long', [josh], [brooks]), rivalry('short', [josh], [chris])];
  const games = [...Array.from({ length: 47 }, (_, i) => game(`l${i}`, 'long', i < 23 ? 'a' : 'b')), ...Array.from({ length: 4 }, (_, i) => game(`s${i}`, 'short', i < 2 ? 'a' : 'b')), { ...game('deleted', 'long', 'a'), deleted_at: '2026-12-02' }];
  const entries = buildEntries(rs, games);
  expect(entries[0].stats.wins).toEqual({ a: 23, b: 24 });
  expect(sortEntries(entries, 'closest').map(e => e.rivalry.id)).toEqual(['long']);
});
it('defaults old preview links to the complete matchup directory with only two view options', () => {
  fixture();
  render(<MemoryRouter initialEntries={['/?preview=headlines']}><RivalryPreviews /></MemoryRouter>);
  expect(screen.getByRole('button', { name: 'Matchups' }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.queryByRole('button', { name: 'Headlines' })).toBeNull();
  const links = screen.getAllByRole('link').filter(e => e.getAttribute('href')?.startsWith('/rivalry/'));
  expect(links).toHaveLength(2);
  expect(links[0].textContent).toContain('1–2');
  expect(links[0].textContent).toContain('30 min total');
  expect(links[1].textContent).toContain('10 min total');
  expect(links[1].textContent).toContain('josh & chris');
  fireEvent.click(screen.getByRole('button', { name: 'H2H grid' }));
  expect(screen.queryByLabelText('Search matchups')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Matchups' }));
  expect(screen.getByLabelText('Search matchups')).toBeTruthy();
});
it('uses full tickets beyond the featured nine and shows the selected side’s last five finished results', () => {
  data.rivalries = Array.from({length:11}, (_,i) => rivalry('r'+i,[player('other'+i)],[josh]));
  data.games = [...'aabbab'].map((side,i) => game(String(i),'r10',side as Side));
  data.games.push({...game('live','r10','a'),ended_at:null});
  render(<MemoryRouter><RivalryPreviews /></MemoryRouter>);
  const tickets = screen.getByRole('region',{name:'Rivalry matchups'}).querySelectorAll('a.rv-ticket');
  expect(tickets).toHaveLength(11);
  const first = tickets[0];
  expect(first.getAttribute('href')).toBe('/rivalry/r10');
  expect(first.querySelector('.rv-team b')?.textContent).toBe('josh');
  expect(first.querySelector('.rv-form')?.textContent).toBe('LWWLW');
  expect(first.querySelector('.rv-last b')?.textContent).toBe('1–0');
  expect(tickets[10].textContent).toContain('First meeting');
});
it('mirrors records in the singles grid and excludes team games', () => {
  fixture();
  render(<MemoryRouter initialEntries={['/?preview=grid']}><RivalryPreviews /></MemoryRouter>);
  expect(screen.getByRole('link', { name: 'josh vs brooks: 1 wins, 2 losses' }).getAttribute('href')).toBe('/rivalry/r');
  expect(screen.getByRole('link', { name: 'brooks vs josh: 2 wins, 1 losses' })).toBeTruthy();
  expect(screen.queryByRole('columnheader', { name: 'chris' })).toBeNull();
  expect(screen.queryByRole('searchbox')).toBeNull();
  expect(screen.queryByRole('heading', { name: 'The league, head to head.' })).toBeNull();

});
it('combines search and team filtering and shows an empty result', () => {
  fixture();
  render(<MemoryRouter><RivalryPreviews /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Teams' }));
  expect(screen.getAllByRole('link').filter(e => e.getAttribute('href') === '/rivalry/r')).toHaveLength(0);
  fireEvent.change(screen.getByLabelText('Search matchups'), { target: { value: 'nobody' } });
  expect(screen.getByText('No rivalries match these filters.')).toBeTruthy();
});

it('prioritizes the selected player in solo and team rivalries while preserving the selected sort within each group', () => {
  const rs = [rivalry('other', [brooks], [chris]), rivalry('solo', [josh], [brooks]), rivalry('team', [chris], [josh, brooks])];
  const entries = buildEntries(rs, [game('s', 'solo', 'a'), game('t1', 'team', 'b'), game('t2', 'team', 'b'), ...Array.from({length: 8}, (_, i) => game(`o${i}`, 'other', 'a'))]);
  expect(sortEntries(entries, 'played', 'josh').map(e => e.rivalry.id)).toEqual(['team', 'solo', 'other']);
  expect(sortEntries(entries, 'played', 'chris').map(e => e.rivalry.id)).toEqual(['other', 'team', 'solo']);
  expect(sortEntries(entries, 'played', null).map(e => e.rivalry.id)).toEqual(['other', 'team', 'solo']);
  expect(sortEntries(entries, 'played', 'missing').map(e => e.rivalry.id)).toEqual(['other', 'team', 'solo']);
  const {rerender} = render(<MemoryRouter><RivalryPreviews /></MemoryRouter>);
  data.rivalries = rs;
  data.games = entries.flatMap(e => e.history);
  rerender(<MemoryRouter><RivalryPreviews /></MemoryRouter>);
  expect(screen.getAllByRole('link').filter(e => e.getAttribute('href')?.startsWith('/rivalry/')).map(e => e.getAttribute('href'))).toEqual(['/rivalry/team', '/rivalry/solo', '/rivalry/other']);
});

it('moves the selected player first on both axes and restores the original order when cleared', () => {
  fixture();
  data.rivalries.push(rivalry('extra', [brooks], [chris]));
  const grid = () => <MemoryRouter initialEntries={['/?view=grid']}><RivalryPreviews /></MemoryRouter>;
  const { rerender } = render(grid());
  function expectOrder(names: string[]) {
    expect(screen.getAllByRole('rowheader').map(h => h.querySelector('b')?.textContent)).toEqual(names);
    expect(screen.getAllByRole('columnheader').slice(1).map(h => h.querySelector('b')?.textContent)).toEqual(names);
  }
  expectOrder(['josh', 'brooks', 'chris']);
  data.profile = 'chris';
  rerender(grid());
  expectOrder(['chris', 'brooks', 'josh']);
  data.profile = null;
  rerender(grid());
  expectOrder(['brooks', 'josh', 'chris']);
});

it('distinguishes teammates from opponents on both sides of a matchup', () => {
  fixture();
  data.rivalries.push(rivalry('duo',[chris],[josh,brooks]));
  render(<MemoryRouter><RivalryPreviews /></MemoryRouter>);
  function results(value:string) {
    fireEvent.change(screen.getByLabelText('Search matchups'), { target:{value} });
    return Array.from(document.querySelectorAll('.rv-ticket'), a=>a.getAttribute('href')).sort();
  }
  expect(results('josh vs brooks')).toEqual(['/rivalry/r','/rivalry/team']);
  expect(results('BROOKS vs. Josh')).toEqual(['/rivalry/r','/rivalry/team']);
  expect(results('josh & brooks')).toEqual(['/rivalry/duo']);
  expect(results('brooks and josh vs chris')).toEqual(['/rivalry/duo']);
  expect(results('josh brooks')).toHaveLength(3);
  expect(results('josh & josh')).toHaveLength(0);
});
