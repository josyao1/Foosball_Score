// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Dashboard } from './Dashboard';
import { selectProfile } from '../lib/profile';
import { DEFAULT_WEEKLY_SETTINGS } from '../lib/weeklyFeature';
import type { Game, Rivalry } from '../lib/types';
const first:Rivalry={id:'first',player_a:'Ada',player_b:'Bea',created_at:''};
const second:Rivalry={...first,id:'second',player_a:'Cy'};
const games:Game[]=[first,second].map(r=>({id:r.id,rivalry_id:r.id,revision:1,started_at:'2026-11-24T18:00:00Z',ended_at:'2026-11-24T18:10:00Z',
 goals:[...('ab'.repeat(8)+'aa')].map((side,i)=>({id:String(i),actor_side:side==='a'?'a':'b',rung:'attacker',flags:[],elapsed_ms:(i+1)*30000,occurred_at:'2026-11-24T18:00:00Z'}))}));
const state={games,rivalries:[first,second],players:[],weekly_settings:{...DEFAULT_WEEKLY_SETTINGS},loading:false};
vi.mock('../lib/store',()=>({useStore:()=>state}));
vi.mock('../components/NewGameDialog',()=>({NewGameDialog:({onClose}:{onClose:()=>void})=><button onClick={onClose}>Close rivalry picker</button>}));
beforeEach(()=>{vi.useFakeTimers();vi.setSystemTime(new Date('2026-11-24T20:00:00Z'));localStorage.clear();selectProfile(null);state.weekly_settings={...DEFAULT_WEEKLY_SETTINGS};});
afterEach(()=>{cleanup();selectProfile(null);vi.useRealTimers();});
it('keeps Home personal without duplicating League stats and updates player shortcuts',()=>{
 render(<MemoryRouter><Dashboard/></MemoryRouter>);
 expect(within(screen.getByRole('region',{name:'Game of the week'})).getByText('All-time #1')).toBeTruthy();
 expect(screen.queryByRole('tab',{name:'Play next'})).toBeNull();
 expect(screen.queryByRole('link',{name:'Open matchup'})).toBeNull();
 expect(screen.getByRole('region',{name:'Around the table'})).toBeTruthy();
 expect(screen.getByRole('button',{name:'Choose your player'})).toBeTruthy();
 act(()=>selectProfile('cy'));
 expect(screen.getByRole('link',{name:/Game of the week.*All-time #1/})).toBeTruthy();
 expect(screen.getByRole('heading',{name:'Cy'})).toBeTruthy();
 expect(screen.getByRole('link',{name:'Last game'}).getAttribute('href')).toBe('/players/cy/games');
 expect(screen.getByRole('region',{name:'Your home'})).toBeTruthy();
 expect(screen.queryByRole('region',{name:'League overview'})).toBeNull();
 act(()=>selectProfile(null));
 expect(screen.queryByRole('link',{name:'Last game'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'New game'}));
 expect(screen.getByRole('button',{name:'Close rivalry picker'})).toBeTruthy();
});
it.each(['2026-12-30','2027-01-15'])('links Home to the same division board on %s',day=>{
 vi.setSystemTime(new Date(day+'T20:00:00Z'));
 render(<MemoryRouter><Dashboard/></MemoryRouter>);
 expect(screen.getByRole('link',{name:/Division rework ideas/}).getAttribute('href')).toBe('/divisions?view=discussion');
});
it('still shows the personal summary and history when the shared weekly feature is off',()=>{
 state.weekly_settings.enabled=false;
 render(<MemoryRouter><Dashboard/></MemoryRouter>);
 expect(screen.queryByRole('tab')).toBeNull();
 expect(screen.getByRole('region',{name:'Your home'})).toBeTruthy();
 expect(screen.getByRole('link',{name:'See all'})).toBeTruthy();
});

it('does not display a future-dated game as live',()=>{
 const future:Game={...games[0],id:'future-live',started_at:'2026-11-25T20:00:00Z',ended_at:null,goals:[]};
 state.games=[...games,future];
 try {
  render(<MemoryRouter><Dashboard/></MemoryRouter>);
  expect(screen.queryByRole('region',{name:'Live games'})).toBeNull();
 } finally { state.games=games; }
});

it('keeps spectator and scoring links separate',()=>{
 state.games=[...games,{...games[0],id:'live',started_at:'2026-11-24T19:55:00Z',ended_at:null}];
 try {
  render(<MemoryRouter><Dashboard/></MemoryRouter>);
  const live=within(screen.getByRole('region',{name:'Live games'}));
  expect(live.getByRole('link',{name:'Watch live: Ada vs Bea'}).getAttribute('href')).toBe('/game/live/watch');
  expect(live.getByRole('link',{name:'Score game'}).getAttribute('href')).toBe('/game/live');
  act(()=>selectProfile('ada'));
  const row=screen.getByRole('region',{name:'Live games'});
  const recent=screen.getByRole('region',{name:'Your recent games'});
  const activity=screen.getByRole('region',{name:'Around the table'});
  expect(recent.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(row.compareDocumentPosition(activity) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
 } finally {state.games=games;}
});

it('flags an hour without scoring for review without ending or discarding the game',()=>{
 const idle={...games[0],id:'idle',goals:[],ended_at:null};
 state.games=[...games,idle];
 try {
   render(<MemoryRouter><Dashboard/></MemoryRouter>);
   expect(screen.getByText('No scoring · 2h')).toBeTruthy();
   expect(screen.getByRole('link',{name:'Review game'}).getAttribute('href')).toBe('/game/idle');
   expect(idle.ended_at).toBeNull();
 } finally {state.games=games;}
});

it('previews the Wrapped link only for qualified players and follows the selected player',()=>{
  const old=state.games;
  state.games=Array.from({length:10},(_,i)=>({...games[0],id:'game-'+i}));
  try {
    render(<MemoryRouter initialEntries={['/?wrappedPreview=1']}><Dashboard/></MemoryRouter>);
    const link=()=>screen.queryByRole('link',{name:/Your Season 0 Wrapped/});
    expect(link()).toBeNull();
    act(()=>selectProfile('ada'));
    expect(link()?.getAttribute('href')).toContain('wrapped.html?player=Ada');
    act(()=>selectProfile('bea'));
    expect(link()?.getAttribute('href')).toContain('wrapped.html?player=Bea');
    act(()=>selectProfile('cy'));
    expect(link()).toBeNull();
  } finally {state.games=old;}
});

it('counts down to Pacific midnight in whole seconds and catches up when visible',()=>{
  vi.setSystemTime(new Date('2026-12-30T08:00:00.250Z'));
  render(<MemoryRouter><Dashboard/></MemoryRouter>);
  const timer=()=>screen.getByRole('timer',{name:'Time until Season 1 kickoff'}).textContent;
  expect(timer()).toBe('02d00h00m00s');
  act(()=>{vi.advanceTimersByTime(750);});
  expect(timer()).toBe('01d23h59m59s');
  vi.setSystemTime(new Date('2027-01-01T07:58:57Z'));
  act(()=>document.dispatchEvent(new Event('visibilitychange')));
  expect(timer()).toBe('00d00h01m03s');
});

it('retires the promotion banner at midnight Pacific on January 1',()=>{
  Object.assign(state,{players:['aiden','frank'].map(name=>({id:name,name,created_at:''}))});
  try {
    vi.setSystemTime(new Date('2027-01-01T07:59:59Z'));
    render(<MemoryRouter><Dashboard/></MemoryRouter>);
    expect(screen.getByRole('link',{name:/Aiden vs Frank/})).toBeTruthy();
    act(()=>vi.advanceTimersByTime(1000));
    expect(screen.queryByRole('link',{name:/Aiden vs Frank/})).toBeNull();
  } finally {state.players=[];state.games=games;}
});

it('shows Wrapped for exactly the first 12 days of Season 1 in Pacific time',()=>{
  state.games=Array.from({length:10},(_,i)=>({...games[0],id:'game-'+i}));
  try {
    vi.setSystemTime(new Date('2027-01-01T07:59:59Z'));
    render(<MemoryRouter><Dashboard/></MemoryRouter>);
    const teaser=()=>screen.queryByRole('link',{name:/Jan 1.*Season 0 Wrapped.*Season 1 kickoff.*Learn more/i});
    expect(teaser()?.getAttribute('href')).toBe('/elo');
    expect(within(teaser()!).getByRole('timer').textContent).toBe('00d00h00m01s');
    act(()=>selectProfile('ada'));
    expect(teaser()).toBeTruthy();
    const link=()=>screen.queryByRole('link',{name:/Your Season 0 Wrapped/});
    const league=()=>screen.queryByRole('link',{name:/League Wrapped/});
    expect(link()).toBeNull();
    expect(league()).toBeNull();
    act(()=>{vi.advanceTimersByTime(1000);});
    expect(teaser()).toBeNull();
    expect(league()?.getAttribute('href')).toBe('/wrapped.html?league');
    expect(link()?.getAttribute('href')).toBe('/wrapped.html?id=ada');
    vi.setSystemTime(new Date('2027-01-13T07:59:00Z'));
    act(()=>{vi.advanceTimersByTime(59000);});
    expect(link()).toBeTruthy();
    act(()=>selectProfile(null));
    expect(link()).toBeNull();
    expect(league()).toBeTruthy();
    act(()=>selectProfile('ada'));
    act(()=>{vi.advanceTimersByTime(1000);});
    expect(teaser()).toBeNull();
    expect(league()).toBeNull();
    expect(link()).toBeNull();
  } finally {state.games=games;}
});

it('clears the opening week at midnight Pacific and fills each feed with Season 1 finishes only',()=>{
 const old={...games[0],id:'dec',started_at:'2027-01-01T07:49:00Z',ended_at:'2027-01-01T07:59:59Z'};
 const crossing={...games[0],id:'jan',started_at:'2027-01-01T07:55:00Z',ended_at:'2027-01-01T08:01:00Z'};
 state.games=[old,crossing];
 try{
   vi.setSystemTime(new Date(old.ended_at));
   selectProfile('ada');
   render(<MemoryRouter><Dashboard/></MemoryRouter>);
   expect(screen.getByRole('region',{name:'Your recent games'})).toBeTruthy();
   act(()=>vi.advanceTimersByTime(1000));
   expect(screen.getByText('Ready for kickoff')).toBeTruthy();
   expect(screen.getByRole('link',{name:/1300 Starting Elo/})).toBeTruthy();
   expect(screen.queryByRole('region',{name:'Your recent games'})).toBeNull();
   expect(screen.queryByRole('region',{name:'Around the table'})).toBeNull();
   act(()=>selectProfile(null));
   expect(screen.queryByRole('region',{name:'Game of the week'})).toBeNull();
   act(()=>vi.advanceTimersByTime(60000));
   expect(screen.getByRole('link',{name:'View game'}).getAttribute('href')).toBe('/game/jan');
   act(()=>selectProfile('cy'));
   expect(screen.getByText('Ready for kickoff')).toBeTruthy();
   const activity=screen.getByRole('region',{name:'Around the table'});
   expect(within(activity).getAllByRole('listitem')).toHaveLength(1);
   act(()=>selectProfile('ada'));
   expect(screen.queryByText('Ready for kickoff')).toBeNull();
   expect(screen.getByLabelText('Weekly record').textContent).toContain('1W–0L');
   const recent=screen.getByRole('region',{name:'Your recent games'});
   expect(within(recent).getByRole('link').getAttribute('href')).toBe('/game/jan');
   expect(screen.getByTitle('20 recorded career goals')).toBeTruthy();
 }finally{state.games=games;}
});
