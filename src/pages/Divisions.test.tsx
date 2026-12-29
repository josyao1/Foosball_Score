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

it('shows Andrew’s seasonal value in the roster and credit breakdown',()=>{
  const upset={...qualifiers[0],rivalry_id:'r',goals:[{...qualifiers[0].goals[0],actor_side:'b' as const}]};
  state.games=[...qualifiers,{...upset,id:'old'},{...upset,id:'new',ended_at:'2027-01-01T08:00:00Z'}];
  vi.setSystemTime(new Date('2027-01-01T08:00:01Z'));
  render(<MemoryRouter><Divisions/></MemoryRouter>);
  for(const [season,earned,target] of [[1,2,5],[0,3,4]] as const){
    fireEvent.click(screen.getByRole('button',{name:'Season '+season}));
    const roster=within(screen.getByRole('region',{name:'Division 2 roster'}));
    expect(roster.getByText(/Each D1 opponent/).textContent).toContain('Andrew is worth '+earned+' credits.');
    expect(roster.getByText(earned+'/'+target+' credits')).toBeTruthy();
    fireEvent.click(roster.getByRole('button',{name:'View max’s cross-division matches'}));
    expect(within(screen.getByRole('dialog')).getByText('✓ Earned · '+earned)).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Close dialog'}));
  }
});

it('switches records, rates, matrix and match links together at Pacific midnight',()=>{
  state.games=[...qualifiers,{...qualifiers[0],id:'upset',rivalry_id:'r',goals:[{...qualifiers[0].goals[0],actor_side:'b'}]}];
  render(<MemoryRouter><Divisions standalone/></MemoryRouter>);
  const click=(name:string)=>fireEvent.click(screen.getByRole('button',{name}));
  const max=()=>screen.getByRole('button',{name:'View max’s cross-division matches'});
  expect(screen.queryByRole('navigation',{name:'Season'})).toBeNull();
  expect(max().textContent).toContain('100% against own division');
  expect(screen.queryByText(/career wins? vs D1/)).toBeNull();
  act(()=>vi.advanceTimersByTime(1000));
  expect(max().textContent).toContain('1 career win vs D1');
  expect(screen.getAllByText(/career wins? vs D1/)).toHaveLength(1);
  expect(max().textContent).toContain('— against own division');
  expect(max().textContent).toContain('0/5 credits');
  expect(screen.getByText('The first cross-division win is still to come.')).toBeTruthy();
  click('Season 0');
  expect(screen.queryByText(/career wins? vs D1/)).toBeNull();
  expect(max().textContent).toContain('3/4 credits');
  expect(max().textContent).toContain('100% against own division');
  click('Matrix');
  click('max vs andrew · 1 win, 0 losses');
  expect(within(screen.getByRole('dialog')).getByRole('link').getAttribute('href')).toBe('/game/upset');
  click('Close dialog');
  click('Season 1');
  expect(screen.getByRole('button',{name:'Matrix'}).getAttribute('aria-pressed')).toBe('true');
  expect(screen.queryByText('Latest upset')).toBeNull();
  expect(screen.queryByRole('button',{name:/max vs andrew/})).toBeNull();
});

it('shows an advisory on the current D1 roster only and clears it when the rate recovers',()=>{
  const current=qualifiers.slice(0,10).map((g,i)=>({...g,id:'current'+i,rivalry_id:'r',
    ended_at:'2027-01-01T08:00:00Z',goals:[{...g.goals[0],actor_side:i<5?'a' as const:'b' as const}]}));
  state.games=[...qualifiers,...current];
  const view=render(<MemoryRouter><Divisions/></MemoryRouter>);
  expect(screen.queryByText(/Demotion risk/)).toBeNull();
  act(()=>vi.advanceTimersByTime(1000));
  const d1=within(screen.getByRole('region',{name:'Division 1 roster'}));
  const andrew=d1.getByRole('button',{name:'View andrew’s cross-division matches'});
  const risk=within(andrew).getByText('Demotion risk · vs D2');
  expect(andrew.getAttribute('aria-describedby')).toBe(risk.id);
  expect(screen.getAllByText(/Demotion risk/)).toHaveLength(1);
  fireEvent.click(screen.getByRole('button',{name:'Season 0'}));
  expect(screen.queryByText(/Demotion risk/)).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Season 1'}));
  expect(screen.getByText('Demotion risk · vs D2')).toBeTruthy();
  state.games=state.games.map(g=>g.id==='current5'?{...g,goals:current[0].goals}:g);
  view.rerender(<MemoryRouter><Divisions/></MemoryRouter>);
  expect(screen.queryByText(/Demotion risk/)).toBeNull();
});

it('moves Aiden and changes the target on an open page and restores both on the archive',()=>{
  state.rivalries.push({id:'aid',player_a:'aiden',player_b:'andrew',created_at:''});
  state.games=[...qualifiers,...qualifiers.slice(0,10).map(g=>({...g,id:'aid'+g.id,rivalry_id:'aid'}))];
  try {
    render(<MemoryRouter><Divisions/></MemoryRouter>);
    const roster=(n:number)=>within(screen.getByRole('region',{name:'Division '+n+' roster'}));
    expect(roster(2).getByText('aiden')).toBeTruthy();
    expect(roster(2).getByText('3/4 credits')).toBeTruthy();
    act(()=>vi.advanceTimersByTime(1000));
    expect(roster(1).getByText('aiden')).toBeTruthy();
    expect(roster(2).queryByText('aiden')).toBeNull();
    expect(roster(2).getByText('0/5 credits')).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Season 0'}));
    expect(roster(2).getByText('3/4 credits')).toBeTruthy();
    fireEvent.click(roster(2).getByRole('button',{name:'View aiden’s cross-division matches'}));
    expect(screen.getByRole('dialog').textContent).toContain('vs Division 1 · 10W–0L');
  } finally {state.rivalries.pop();}
});

it('retires the promotion panel at kickoff, including when viewing Season 0',()=>{
  state.rivalries.push({id:'clinching-pair',player_a:'aiden',player_b:'andrew',created_at:''});
  const id='24203d3c-9aa3-407b-bd8a-def8d9304da6';
  const matches=qualifiers.slice(0,10).map((g,i)=>({...g,id:'loss'+i,rivalry_id:'clinching-pair',
    goals:[{...g.goals[0],actor_side:'b' as const}]}));
  const win={...qualifiers[0],id,rivalry_id:'clinching-pair',started_at:'2026-12-23T23:06:00Z',ended_at:'2026-12-23T23:14:00Z'};
  state.games=[...qualifiers,...matches,win,{...win,id:'rematch',started_at:'2026-12-23T23:17:00Z',ended_at:'2026-12-23T23:24:00Z'}];
  try {
    render(<MemoryRouter><Divisions/></MemoryRouter>);
    const panel=()=>screen.getByRole('region',{name:'Aiden’s promotion'});
    expect(within(panel()).getByRole('heading',{name:'SMELLS LIKE PROMOTION'})).toBeTruthy();
    expect(panel().textContent).toContain('claude + andrew win in 24hrs');
    expect(within(panel()).getByRole('link').getAttribute('href')).toBe('/game/'+id);
    act(()=>vi.advanceTimersByTime(1000));
    expect(screen.queryByRole('region',{name:'Aiden’s promotion'})).toBeNull();
    const d1=screen.getByRole('region',{name:'Division 1 roster'});
    const note=within(d1).getByText('60% against D2').closest('p')!;
    expect(note.previousElementSibling).toBe(within(d1).getByRole('list'));
    expect(note.textContent).toContain('at risk of demotion below 60% against D2 or 30% against D1. Each cutoff requires 10 singles against that division.');
    expect(note.textContent).toContain('Games against Andrew don’t count toward the D1 win rate or minimum.');
    expect(within(d1).getByRole('button',{name:'View aiden’s cross-division matches'}).textContent).toContain('— vs D1 excluding Andrew');
    fireEvent.click(screen.getByRole('button',{name:'Season 0'}));
    expect(screen.queryByRole('region',{name:'Aiden’s promotion'})).toBeNull();
    expect(screen.queryByText('60% against D2')).toBeNull();
  } finally {state.rivalries.pop();}
});
