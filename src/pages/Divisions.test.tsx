// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterAll, afterEach, beforeEach, beforeAll, expect, it, vi } from 'vitest';
import { Divisions } from './Divisions';
import type { Game } from '../lib/types';
const state=vi.hoisted(()=>({games:[] as Game[],rivalries:[{id:'r',player_a:'andrew',player_b:'max',created_at:''},{id:'d1',player_a:'andrew',player_b:'josh',created_at:''},{id:'d2',player_a:'max',player_b:'alex',created_at:''}],players:[
  {id:'josh',name:'josh',created_at:''},{id:'max',name:'max',created_at:''},{id:'andrew',name:'andrew',created_at:''}
]}));
vi.mock('../lib/store',()=>({useStore:()=>state}));
vi.mock('../lib/profile',()=>({useProfile:()=> 'josh'}));
const originalShowModal=Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype,'showModal');
const originalClose=Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype,'close');
beforeAll(()=>{
  Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function(this:HTMLDialogElement){this.open=true;}});
  Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:function(this:HTMLDialogElement){this.open=false;this.dispatchEvent(new Event('close'));}});
});
afterAll(()=>{
  if(originalShowModal)Object.defineProperty(HTMLDialogElement.prototype,'showModal',originalShowModal);
  else Reflect.deleteProperty(HTMLDialogElement.prototype,'showModal');
  if(originalClose)Object.defineProperty(HTMLDialogElement.prototype,'close',originalClose);
  else Reflect.deleteProperty(HTMLDialogElement.prototype,'close');
});
const qualifiers=['d1','d2'].flatMap(rivalry_id=>Array.from({length:10},(_,i):Game=>({
  id:rivalry_id+i,rivalry_id,revision:1,started_at:'2025-12-01T00:00:00Z',ended_at:'2025-12-01T00:10:00Z',
  goals:[{id:'goal',actor_side:'a',rung:'middle',flags:[],elapsed_ms:1000,occurred_at:''}],
})));
beforeEach(()=>{
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2027-01-01T07:59:59Z'));
  state.games=qualifiers;
});
afterEach(()=>{cleanup();vi.useRealTimers();});
it('shows both rosters, the selected player and honest empty records',()=>{
  render(<MemoryRouter><Divisions/></MemoryRouter>);
  const d1=within(screen.getByRole('region',{name:'Division 1 roster'}));
  const d2=within(screen.getByRole('region',{name:'Division 2 roster'}));
  expect(d1.getByText('josh')).toBeTruthy();expect(d1.getByText('You')).toBeTruthy();
  expect(d2.getByText('max')).toBeTruthy();expect(d2.getByText('Yet to play')).toBeTruthy();
  expect(d2.getByText('0/4 credits')).toBeTruthy();
  expect(screen.queryByText(/Beat 4 unique Division 1 players/)).toBeNull();
  expect(screen.queryByText(/career solo games to qualify|0 cross-division games/)).toBeNull();
  expect(screen.queryByText(/NaN|Infinity/)).toBeNull();
  fireEvent.click(d1.getByRole('button',{name:'View josh’s cross-division matches'}));
  const popup=within(screen.getByRole('dialog',{name:'josh · Cross-division matches'}));
  expect(popup.getByText('No cross-division games yet.')).toBeTruthy();
  fireEvent.click(popup.getByRole('button',{name:'Close dialog'}));
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('removes Andrew’s temporary note after his first cross-division finish',()=>{
  const view=render(<MemoryRouter><Divisions/></MemoryRouter>);
  expect(screen.getByText('(hes not allowed to)')).toBeTruthy();
  state.games=[...qualifiers,{id:'g',rivalry_id:'r',revision:1,started_at:'2026-01-01T20:00:00Z',ended_at:'2026-01-01T20:10:00Z',goals:[]}];
  try {
    view.rerender(<MemoryRouter><Divisions/></MemoryRouter>);
    expect(screen.queryByText('(hes not allowed to)')).toBeNull();
    expect(screen.getAllByText('1 game · 1 draw')).toHaveLength(2);
  } finally {state.games=[];}
});
it('links a near upset to its game with the Division 2 player and score first',()=>{
  state.games=[...qualifiers,{id:'near-upset',rivalry_id:'r',revision:1,started_at:'2026-01-01T20:00:00Z',ended_at:'2026-01-01T20:10:00Z',
    goals:[...('a'.repeat(10)+'b'.repeat(8))].map((side,i)=>({id:String(i),actor_side:side as 'a'|'b',rung:'attacker',flags:[],elapsed_ms:i*1000,occurred_at:''}))}];
  try {
    render(<MemoryRouter><Divisions/></MemoryRouter>);
    const watch=within(screen.getByRole('region',{name:'Closest to a first upset'}));
    expect(watch.queryByText(/Each D2 player’s closest loss/)).toBeNull();
    expect(watch.getByRole('link').getAttribute('href')).toBe('/game/near-upset');
    expect(watch.getByText('8–10')).toBeTruthy();
    expect(watch.getByText('Lost by 2 goals')).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'View max’s cross-division matches'}));
    const popup=within(screen.getByRole('dialog',{name:'max · Cross-division matches'}));
    expect(popup.getByText('vs andrew')).toBeTruthy();
    expect(popup.getByText('8–10')).toBeTruthy();
    expect(popup.getByText('Loss')).toBeTruthy();
    expect(popup.getByRole('link').getAttribute('href')).toBe('/game/near-upset');
    fireEvent.click(popup.getByRole('link'));
    expect(screen.queryByRole('dialog')).toBeNull();
  } finally {state.games=[];}
});


it('updates a D2 player progress after beating Andrew without promoting the player automatically',()=>{
  state.games=[...qualifiers,{id:'andrew-upset',rivalry_id:'r',revision:1,started_at:'2026-01-01T20:00:00Z',ended_at:'2026-01-01T20:10:00Z',
    goals:[{id:'goal',actor_side:'b',rung:'attacker',flags:[],elapsed_ms:1000,occurred_at:''}]}];
  try {
    render(<MemoryRouter><Divisions/></MemoryRouter>);
    const d2=within(screen.getByRole('region',{name:'Division 2 roster'}));
    expect(d2.getByText('3/4 credits')).toBeTruthy();
    fireEvent.click(d2.getByRole('button',{name:'View max’s cross-division matches'}));
    const credits=within(screen.getByRole('region',{name:'Promotion credits'}));
    expect(credits.getByText('✓ Earned · 3')).toBeTruthy();
    expect(credits.getByText('andrew')).toBeTruthy();
    expect(d2.getByText('max')).toBeTruthy();
  } finally {state.games=[];}
});

it('puts Season 1 on hold at midnight, retaining the series and Season 0 archive',()=>{
  state.players.push(...['aiden','frank'].map(name=>({id:name,name,created_at:''})));
  state.games=[...qualifiers,{...qualifiers[0],id:'upset',rivalry_id:'r',goals:[{...qualifiers[0].goals[0],actor_side:'b'}]}];
  const click=(name:string)=>fireEvent.click(screen.getByRole('button',{name}));
  try {
    render(<MemoryRouter initialEntries={['/divisions?view=discussion']}><Divisions standalone/></MemoryRouter>);
    expect(screen.queryByText('Rework ideas')).toBeNull();
    expect(screen.queryByRole('navigation',{name:'Season'})).toBeNull();
    expect(screen.getByRole('button',{name:'Matrix'})).toBeTruthy();
    expect(screen.getByRole('link',{name:/Aiden vs Frank/}).getAttribute('href')).toBe('/promotion');
    act(()=>vi.advanceTimersByTime(1000));
    expect(screen.getByRole('heading',{name:'ON HOLD'})).toBeTruthy();
    expect(screen.queryByRole('region',{name:'Division 1 roster'})).toBeNull();
    expect(screen.queryByRole('button',{name:'Matrix'})).toBeNull();
    expect(screen.getByRole('link',{name:/Best of seven/}).getAttribute('href')).toBe('/promotion');
    click('Season 0');
    expect(screen.queryByText('ON HOLD')).toBeNull();
    expect(screen.getByText('3/4 credits')).toBeTruthy();
    click('Matrix');
    click('max vs andrew · 1 win, 0 losses');
    expect(within(screen.getByRole('dialog')).getByRole('link').getAttribute('href')).toBe('/game/upset');
    click('Close dialog');
    click('Season 1');
    expect(screen.getByText('ON HOLD')).toBeTruthy();
    expect(screen.queryByText('Latest upset')).toBeNull();
  } finally {state.players.splice(-2);}
});
