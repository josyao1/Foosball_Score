// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { AppNavigation } from './AppNavigation';
import type { Game, Rivalry } from '../lib/types';
const state=vi.hoisted(()=>({rivalries:[] as Rivalry[],players:[],games:[] as Game[]}));
vi.mock('../lib/store', () => ({ useStore: () => state }));
vi.mock('./ProfilePicker', () => ({ ProfilePicker: () => <button>Choose player</button> }));
vi.mock('./NewGameDialog', () => ({ NewGameDialog: () => <div>Start a game</div> }));
const originalShow = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
const originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close');
beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function(this:HTMLDialogElement) { this.open = true; } });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function(this:HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); } });
});
afterAll(() => {
  for (const [key, descriptor] of [['showModal', originalShow], ['close', originalClose]] as const) {
    if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, key, descriptor);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, key);
  }
});
let desktop = false;
let resize: (() => void) | undefined;
beforeEach(() => {
  state.rivalries=[];state.games=[];
  desktop = false;
  resize = undefined;
  vi.stubGlobal('matchMedia', () => ({ get matches() { return desktop; }, addEventListener: (_:string, listener:()=>void) => { resize = listener; }, removeEventListener: () => { resize = undefined; } }));
});

it('shows a live header score, links to watch, and disappears when the game finishes',()=>{
 state.rivalries=[{id:'r',player_a:'Josh',player_b:'Brooks',created_at:''}];
 const game:Game={id:'live',rivalry_id:'r',revision:1,started_at:'2026-01-01T00:00:00Z',ended_at:null,goals:[]};
 state.games=[game];
 const view=open('/elo');
 expect(screen.getByRole('link',{name:'Watch live: Josh vs Brooks, 0–0'}).getAttribute('href')).toBe('/game/live/watch');
 state.games=[{...game,goals:[{id:'g',actor_side:'a',rung:'attacker',flags:[],elapsed_ms:1000,occurred_at:''}]}];
 view.rerender(<MemoryRouter><AppNavigation><h1>Page content</h1></AppNavigation></MemoryRouter>);
 expect(screen.getByRole('link',{name:'Watch live: Josh vs Brooks, 1–0'})).toBeTruthy();
 state.games=[{...game,ended_at:'2026-01-01T00:01:00Z'}];
 view.rerender(<MemoryRouter><AppNavigation><h1>Page content</h1></AppNavigation></MemoryRouter>);
 expect(screen.queryByRole('link',{name:/Watch live:/})).toBeNull();
});

it('excludes deleted, orphaned and future games from the live header',()=>{
 state.rivalries=[{id:'r',player_a:'Josh',player_b:'Brooks',created_at:''},{id:'deleted-r',player_a:'A',player_b:'B',created_at:'',deleted_at:'2026-01-01'}];
 const game:Game={id:'live',rivalry_id:'r',revision:1,started_at:'2026-01-01T00:00:00Z',ended_at:null,goals:[]};
 state.games=[{...game,deleted_at:'2026-01-01'},{...game,id:'orphan',rivalry_id:'missing'},{...game,id:'future',started_at:'2099-01-01T00:00:00Z'},{...game,id:'deleted-parent',rivalry_id:'deleted-r'}];
 open();
 expect(screen.queryByRole('link',{name:/Watch live:/})).toBeNull();
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function open(path = '/') {
  return render(<MemoryRouter initialEntries={[path]}><AppNavigation><Routes><Route path="*" element={<h1>Page content</h1>}/></Routes></AppNavigation></MemoryRouter>);
}
it('opens the complete phone menu and closes it after navigating to Divisions', () => {
  vi.useFakeTimers({now:new Date('2026-12-19T12:00:00Z')});
  open();
  fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }));
  const sheet = within(screen.getByRole('dialog', { name: 'Navigation' }));
  expect(sheet.queryByRole('link', { name: 'Backlog' })).toBeNull();
  expect(sheet.getAllByRole('link')).toHaveLength(16);
  expect(sheet.getByRole('link',{name:'The Crown'}).getAttribute('href')).toBe('/the-crown');
  const daily=sheet.getByRole('link',{name:'Daily Shot'});
  expect(daily.getAttribute('href')).toBe('/daily-shot');
  expect(within(daily).getByText('New')).toBeTruthy();
  expect(sheet.getAllByRole('link').at(-1)?.getAttribute('href')).toBe('/changelog');
  expect(sheet.getByRole('link',{name:'Forum'}).getAttribute('href')).toBe('/forum');
  expect(sheet.getByRole('link',{name:'League stats'}).getAttribute('href')).toBe('/league-stats');
  fireEvent.click(sheet.getByRole('link', { name: 'Divisions' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(within(screen.getByRole('navigation', { name: 'Main navigation' })).getByRole('link', { name: 'Divisions' }).getAttribute('aria-current')).toBe('page');
  expect(screen.getByRole('button', { name: 'Open navigation menu' }).classList.contains('is-active')).toBe(true);
});
it('can close the phone menu and closes it when switching to desktop', () => {
  open();
  const menu = screen.getByRole('button', { name: 'Open navigation menu' });
  fireEvent.click(menu);
  fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(menu);
  desktop = true;
  act(() => resize?.());
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('always labels desktop destinations without a collapse toggle', () => {
  open();
  const sidebar = within(screen.getByRole('complementary', { name: 'Sidebar' }));
  expect(sidebar.queryByRole('button', {name:/collapse|expand/i})).toBeNull();
  expect(sidebar.getByRole('link', {name:'Archive'}).textContent).toBe('Archive');
  expect(sidebar.getByRole('button', {name:'New game'})).toBeTruthy();
});
it.each(['/game/abc', '/game/abc/watch'])('keeps game history active on %s', path => {
  open(path);
  const nav = screen.getByRole('navigation', { name: 'Main navigation' });
  expect(within(nav).getByRole('link', { name: 'Game history' }).getAttribute('aria-current')).toBe('page');
  expect(nav.querySelectorAll('[aria-current]')).toHaveLength(1);
});
it('groups game history with matchups, keeps changelog last in the archive, and distinguishes division/player icons',()=>{
 open();
 const nav=screen.getByRole('navigation',{name:'Main navigation'});
 const games=within(nav).getByRole('link',{name:'Game history'});
 expect(games.closest('.shell-nav-group')?.querySelector('.shell-group-label')?.textContent).toBe('Matchups');
 expect(games.previousElementSibling?.getAttribute('href')).toBe('/tournaments');
 const archive=within(nav).getByRole('link',{name:'League stats'}).closest('.shell-nav-group');
 expect(archive?.querySelector('.shell-group-label')?.textContent).toBe('League');
 expect(archive?.querySelector('a:last-child')?.getAttribute('href')).toBe('/changelog');
 const divisions=within(nav).getByRole('link',{name:'Divisions'}).querySelector('svg')!;
 const players=within(nav).getByRole('link',{name:'Players'}).querySelector('svg')!;
 expect(divisions.getAttribute('class')).not.toBe(players.getAttribute('class'));
});

it('shows new posts on the sidebar, phone menu icon and Forum row and clears them across tabs',()=>{
  const key='tabletalk.forum.v1';
  const seenKey=key+'.seen.local.guest';
  const entry={id:'one',authorId:'other',createdAt:'2026-12-17T19:00:00.123+00:00',replies:[]};
  localStorage.setItem(key,JSON.stringify([entry]));
  try {
    open();
    const menu=screen.getByRole('button',{name:'Open navigation menu'});
    expect(menu.getAttribute('aria-description')).toBe('New forum posts');
    fireEvent.click(menu);
    const links=screen.getAllByRole('link',{name:'Forum'});
    expect(links).toHaveLength(2);
    for(const link of links) expect(link.querySelector('.forum-dot')).toBeTruthy();
    localStorage.setItem(seenKey,'2026-12-17T19:00:00.123000|one');
    fireEvent(window,new StorageEvent('storage',{key:seenKey}));
    expect(document.querySelector('.forum-dot')).toBeNull();
    localStorage.setItem(key,JSON.stringify([{...entry,editedAt:'2026-12-19',replies:[{createdAt:'2026-12-19'}]}]));
    fireEvent(window,new StorageEvent('storage',{key}));
    expect(document.querySelector('.forum-dot')).toBeNull();
    localStorage.setItem(key,JSON.stringify([{...entry,id:'next',createdAt:'2026-12-17T19:00:00.123001+00:00'},entry]));
    fireEvent(window,new StorageEvent('storage',{key}));
    expect(menu.querySelector('.forum-dot')).toBeTruthy();
  } finally {
    localStorage.removeItem(key);
    localStorage.removeItem(seenKey);
  }
});

it('retires the Daily Shot badge in both open menus 72 hours after launch',()=>{
  vi.useFakeTimers({now:new Date('2026-12-21T06:54:41.753Z')});
  open('/daily-shot');
  const nav=within(screen.getByRole('navigation',{name:'Main navigation'}));
  const daily=nav.getByRole('link',{name:'Daily Shot'});
  expect(daily.getAttribute('aria-current')).toBe('page');
  expect(within(daily).getByText('New')).toBeTruthy();
  expect(nav.getByRole('link',{name:'My profile'}).hasAttribute('aria-current')).toBe(false);
  fireEvent.click(screen.getByRole('button',{name:'Open navigation menu'}));
  const mobile=within(screen.getByRole('dialog',{name:'Navigation'})).getByRole('link',{name:'Daily Shot'});
  expect(within(mobile).getByText('New')).toBeTruthy();
  act(()=>vi.advanceTimersByTime(1));
  for(const link of [daily,mobile]){
    expect(link.getAttribute('href')).toBe('/daily-shot');
    expect(link.hasAttribute('aria-description')).toBe(false);
    expect(within(link).queryByText('New')).toBeNull();
  }
});

it('leaves Daily Shot available without a badge on a later first visit',()=>{
  vi.useFakeTimers({now:new Date('2026-12-22T12:00:00Z')});
  open();
  const daily=screen.getByRole('link',{name:'Daily Shot'});
  expect(daily.getAttribute('href')).toBe('/daily-shot');
  expect(within(daily).queryByText('New')).toBeNull();
});
