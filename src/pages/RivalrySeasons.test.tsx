// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Home } from './Home';
import { Rivalries } from './Rivalries';
import { RivalryPage } from './Rivalry';

const rivalries = ['Max', 'Frank', 'Drew', 'Kevin'].map(name => ({
  id:name, player_a:'Josh', player_b:name, created_at:'2026-12-01',
}));
const game = (name:string, ended_at:string|null) => ({
  id:name+ended_at, rivalry_id:name, started_at:'2027-01-01T07:50:00Z', ended_at, goals:[], revision:1,
});
const kickoff = '2027-01-01T08:00:00Z';
const games = [
  game('Max','2027-01-01T07:59:59.999Z'), game('Frank',kickoff),
  game('Drew',null), {...game('Kevin',kickoff),deleted_at:kickoff},
];
vi.mock('../lib/store',()=>({useStore:()=>({rivalries,games,players:[],training:[]})}));
beforeEach(() => { vi.useFakeTimers().setSystemTime(new Date(kickoff)); });
afterEach(() => {cleanup();vi.useRealTimers();});

it('keeps the original view until the reset, including on direct links',()=>{
  vi.setSystemTime(Date.parse(kickoff)-1);
  render(<MemoryRouter initialEntries={['/rivalries?season=1']}><Home/></MemoryRouter>);
  expect(screen.queryByRole('combobox',{name:'Season'})).toBeNull();
  expect(screen.getByRole('link',{name:/All rivalries/}).getAttribute('href')).toBe('/rivalries/all');
});

it('filters the totals, tickets, grid and individual history using the same completed matchups',()=>{
  render(<MemoryRouter initialEntries={['/rivalries']}><Routes>
    <Route path="/rivalries" element={<Home/>}/>
    <Route path="/rivalries/all" element={<Rivalries/>}/>
    <Route path="/rivalry/:id" element={<RivalryPage/>}/>
  </Routes></MemoryRouter>);
  const menu = screen.getByRole('combobox',{name:'Season'}) as HTMLSelectElement;
  expect(menu.value).toBe('all');
  fireEvent.change(menu,{target:{value:'1'}});
  expect(screen.getByLabelText('Season 1 league totals').textContent).toContain('1rivalry');
  const tickets = () => Array.from(document.querySelectorAll('.rv-ticket'), a=>a.getAttribute('href'));
  expect(tickets()).toEqual(['/rivalry/Frank?season=1']);
  fireEvent.click(screen.getByRole('link',{name:/All rivalries/}));
  expect(tickets()).toEqual(['/rivalry/Frank?season=1']);
  const choose = (value:string) => fireEvent.change(screen.getByRole('combobox',{name:'Season'}),{target:{value}});
  choose('all');
  expect(tickets()).toHaveLength(4);
  choose('0');
  expect(tickets()).toEqual(['/rivalry/Max?season=0']);
  fireEvent.click(screen.getByRole('button',{name:'H2H grid'}));
  expect(screen.getByRole('link',{name:/Josh vs Max/}).getAttribute('href')).toBe('/rivalry/Max?season=0');
  choose('1');
  expect(screen.queryByRole('link',{name:/Josh vs Max/})).toBeNull();
  fireEvent.click(screen.getByRole('link',{name:/Josh vs Frank/}));
  expect(screen.getByText(/Season 1 · 1 completed game/)).toBeTruthy();
  expect(screen.queryByText('Delete rivalry')).toBeNull();
  choose('0');
  expect(screen.getByText('No completed games in Season 0.')).toBeTruthy();
  choose('all');
  expect(screen.getByText('Delete rivalry')).toBeTruthy();
});

it.each([320, 390, 768, 1280])('keeps the compact season menu under the title on phones and inline on laptops at %ipx', width => {
  const sheet = document.createElement('style');
  const rules = postcss.parse(readFileSync('src/components/season-switch.css', 'utf8'));
  rules.walkAtRules('media', rule => {
    const max = rule.params.match(/max-width:\s*(\d+)px/);
    if (max && width <= Number(max[1])) rule.replaceWith(...rule.nodes!);
    else rule.remove();
  });
  sheet.textContent = rules.toString();
  document.head.append(sheet);
  document.documentElement.dataset.design = 'clay';
  try {
    render(<MemoryRouter><Home/></MemoryRouter>);
    const menu = screen.getByRole('combobox', {name:'Season'});
    const title = menu.closest('.rivalries-title')!;
    expect(title.querySelector('h1')?.textContent).toBe('Rivalries');
    expect(getComputedStyle(menu).width).toBe('auto');
    expect(getComputedStyle(menu).appearance).toBe('none');
    expect(title.querySelector('.rivalries-season svg')).toBeTruthy();
    if (width < 600) {
      expect(getComputedStyle(title).flexDirection).toBe('column');
      expect(getComputedStyle(menu).minHeight).toBe('44px');
    } else {
      expect(getComputedStyle(title).alignItems).toBe('center');
      expect(getComputedStyle(menu).minHeight).toBe('40px');
    }
  } finally { sheet.remove(); delete document.documentElement.dataset.design; }
});
