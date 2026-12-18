// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Players } from './Players';
import { selectProfile } from '../lib/profile';
import { App } from '../App';
import type { Game, Rivalry } from '../lib/types';
const fixture=vi.hoisted(()=>({games:[] as Game[],rivalries:[] as Rivalry[]}));
vi.mock('../lib/store',()=>({useStore:()=>({...fixture,cloud:true,loading:false,error:null})}));
const rivalry: Rivalry={id:'r',player_a:'Josh',player_b:'Brooks',created_at:'2026-01-01'};
const game: Game={id:'g',rivalry_id:'r',revision:1,started_at:'2026-11-03T18:00:00Z',ended_at:'2026-11-03T18:10:00Z',goals:Array.from({length:10},(_,i)=>({id:`g${i}`,actor_side:'a',rung:'goalie',flags:[],elapsed_ms:(i+1)*10000,occurred_at:'2026-11-03T18:00:00Z'}))};
afterEach(()=>{cleanup();vi.restoreAllMocks();fixture.games=[];fixture.rivalries=[];});
it('pins the selected player ahead of the wins ranking even when they have no wins',()=>{
  fixture.rivalries=[rivalry,{...rivalry,id:'second',player_a:'Andrew'}];
  fixture.games=[game,{...game,id:'g2'},{...game,id:'g3',rivalry_id:'second',started_at:'2026-11-04T18:00:00Z',ended_at:'2026-11-04T18:10:00Z'}];
  selectProfile('Brooks');
  try {
    render(<MemoryRouter><Players/></MemoryRouter>);
    expect(screen.getAllByRole('article').map(card=>within(card).getByRole('heading',{level:2}).textContent))
      .toEqual(['Brooks','Josh','Andrew']);
  } finally {
    cleanup();
    selectProfile(null);
  }
});
it('links the whole summary to another player without switching the selected profile', async () => {
  vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
  fixture.games=[game]; fixture.rivalries=[rivalry];
  selectProfile('Brooks');
  try {
    render(<MemoryRouter initialEntries={['/players']}><App/></MemoryRouter>);
    const card=within(await screen.findByRole('article',{name:'Josh passport'}));
    const link=card.getByRole('link',{name:'View Josh’s profile'});
    expect(link.contains(card.getByRole('heading',{name:'Josh'}))).toBe(true);
    expect(link.contains(card.getByText('Goals scored'))).toBe(true);
    fireEvent.click(card.getByRole('tab',{name:'Scoring'}));
    fireEvent.click(card.getByText('Goals scored'));
    expect(await screen.findByRole('heading',{level:1,name:'Josh'})).toBeTruthy();
    expect(screen.queryByRole('link',{name:'Manage profile'})).toBeNull();
    expect(screen.getByRole('button',{name:/Your profile: Brooks/})).toBeTruthy();
    fireEvent.click(within(screen.getByRole('main')).getByRole('link',{name:'Players'}));
    const restored=within(await screen.findByRole('article',{name:'Josh passport'}));
    expect(restored.getByRole('tab',{name:'Scoring'}).getAttribute('aria-selected')).toBe('true');
  } finally {
    cleanup();
    selectProfile(null);
  }
});
it('renders style, result and best-game links without a search box',()=>{
  fixture.games=[game]; fixture.rivalries=[rivalry];
  const {container}=render(<MemoryRouter><Players/></MemoryRouter>);
  const passport=screen.getByRole('article',{name:'Josh passport'});
  expect(passport.querySelector('.passport-winrate strong')?.textContent).toBe('100%');
  expect(within(passport).getByRole('link',{name:/Won 10–0 against Brooks/}).getAttribute('href')).toBe('/game/g');
  expect(screen.queryByRole('link',{name:'Manage profile'})).toBeNull();
  expect(within(passport).queryByRole('link',{name:/Quickest win/})).toBeNull();
  fireEvent.click(within(passport).getByRole('button',{name:/Personal bests/}));
  expect(within(passport).getByRole('link',{name:/Quickest win, 1:40/}).getAttribute('href')).toBe('/game/g');
  expect(passport.querySelector('.passport-rungs .passport-specialty')?.textContent).toBe('Goalie 100%');
  expect(passport.querySelector('.passport-finishes .passport-specialty')?.textContent).toBe('Not set yet');
  expect(within(passport).queryByText('Most played rivalry')).toBeNull();
  expect(container.querySelector('a a, a button')).toBeNull();
  expect(screen.queryByRole('searchbox')).toBeNull();
  expect(screen.getByRole('button',{name:'New player'})).toBeTruthy();
});
it('handles empty and unplayed profiles without made-up favorites or percentages',()=>{
  const view=render(<MemoryRouter><Players/></MemoryRouter>);
  expect(screen.getByText('No players yet')).toBeTruthy();
  fixture.rivalries=[rivalry];
  view.rerender(<MemoryRouter><Players/></MemoryRouter>);
  const passport=screen.getByRole('article',{name:'Josh passport'});
  expect(within(passport).getAllByText('Not set yet')).toHaveLength(2);
  expect(within(passport).getByText('No finished games')).toBeTruthy();
  expect(within(passport).getByRole('link',{name:'View Josh’s profile'}).getAttribute('href')).toBe('/players/josh');
});
it.each(['/players','/Players/'])('selects only the Players tab at %s',async path=>{
  vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
  render(<MemoryRouter initialEntries={[path]}><App/></MemoryRouter>);
  const nav=screen.getByRole('navigation',{name:'Main navigation'});
  expect(within(nav).getAllByRole('link')).toHaveLength(13);
  expect(within(nav).getByRole('link',{name:'Players'}).getAttribute('aria-current')).toBe('page');
  expect(nav.querySelectorAll('[aria-current]')).toHaveLength(1);
  fireEvent.click(within(nav).getByRole('link',{name:'Archive'}));
  fireEvent.click(within(await screen.findByRole('navigation',{name:'Archive'})).getByRole('link',{name:'Hall of Fame'}));
  await screen.findByRole('heading',{name:'Archive · Hall of Fame'});
  expect(within(nav).getByRole('link',{name:'Players'}).hasAttribute('aria-current')).toBe(false);
});

it('shows own-goal frequency against all actor goals without showing regular as a finish',()=>{
  fixture.rivalries=[rivalry];
  fixture.games=[{...game,goals:game.goals.map((g,i)=>({...g,flags:i===0 ? ['own_goal'] : []}))}];
  render(<MemoryRouter><Players/></MemoryRouter>);
  const passport=screen.getByRole('article',{name:'Josh passport'});
  fireEvent.click(within(passport).getByRole('tab',{name:'Scoring'}));
  const finishes=within(passport).getByRole('region',{name:'Goal type profile'});
  expect(within(finishes).queryByText('Regular')).toBeNull();
  expect(within(finishes).getByText('10%')).toBeTruthy();
  expect(passport.querySelector('.passport-finishes .passport-specialty')?.textContent).toBe('Own goal');
});

it('links an earned mastery tier to the game that earned it and exposes its requirement',()=>{
  fixture.rivalries=[rivalry];fixture.games=[game];
  render(<MemoryRouter><Players/></MemoryRouter>);
  const passport=screen.getByRole('article',{name:'Josh passport'});
  fireEvent.click(within(passport).getByRole('tab',{name:/Badges/}));
  fireEvent.click(within(passport).getByRole('button',{name:/Goalie proficiency/}));
  const badge=within(passport).getByRole('region',{name:/Goalie proficiency/});
  expect(within(badge).getByText('10 goalie goals')).toBeTruthy();
  expect(within(badge).getByRole('link',{name:/Goalie proficiency: Bronze/}).getAttribute('href')).toBe('/game/g');
  expect(within(badge).getByText('15 to go')).toBeTruthy();
});

it('defaults to a short overview and switches every passport together by keyboard and tap',()=>{
 fixture.games=[game];fixture.rivalries=[rivalry];
 render(<MemoryRouter><Players/></MemoryRouter>);
 const josh=within(screen.getByRole('article',{name:'Josh passport'}));
 const brooks=within(screen.getByRole('article',{name:'Brooks passport'}));
 expect(josh.getByRole('tab',{name:'Overview'}).getAttribute('aria-selected')).toBe('true');
 expect(josh.queryByRole('region',{name:'IXL mastery badges'})).toBeNull();
 expect(josh.queryByRole('region',{name:'Rung profile'})).toBeNull();
 fireEvent.keyDown(josh.getByRole('tab',{name:'Overview'}),{key:'ArrowRight'});
 expect(josh.getByRole('region',{name:'Rung profile'})).toBeTruthy();
 expect(josh.queryByRole('region',{name:'Personal bests'})).toBeNull();
 expect(brooks.getByRole('region',{name:'Rung profile'})).toBeTruthy();
 expect(brooks.queryByRole('region',{name:'Personal bests'})).toBeNull();
 fireEvent.click(josh.getByRole('tab',{name:/Badges/}));
 expect(josh.getByRole('region',{name:'IXL mastery badges'})).toBeTruthy();
 expect(josh.queryByRole('region',{name:'Rung profile'})).toBeNull();
 expect(screen.getByRole('article',{name:'Josh passport'}).querySelector('.passport-winrate strong')?.textContent).toBe('100%');
 fireEvent.keyDown(josh.getByRole('tab',{name:/Badges/}),{key:'Home'});
 expect(josh.getByRole('region',{name:'Recent form'})).toBeTruthy();
 fireEvent.keyDown(josh.getByRole('tab',{name:'Overview'}),{key:'End'});
 expect(josh.getByRole('tab',{name:'Recent games'}).getAttribute('aria-selected')).toBe('true');
 fireEvent.keyDown(josh.getByRole('tab',{name:'Recent games'}),{key:'ArrowRight'});
 expect(josh.getByRole('tab',{name:'Overview'}).getAttribute('aria-selected')).toBe('true');
});

it('keeps extra records aligned across cards and medals in the shared Badges tab',()=>{
 fixture.games=[game];fixture.rivalries=[rivalry];
 render(<MemoryRouter><Players/></MemoryRouter>);
 const passport=within(screen.getByRole('article',{name:'Josh passport'}));
 const toggle=passport.getByRole('button',{name:/Personal bests/});
 fireEvent.click(toggle);
 expect(screen.getAllByRole('button',{name:/Personal bests/,expanded:true})).toHaveLength(2);
 fireEvent.click(toggle);
 expect(screen.getAllByRole('button',{name:/Personal bests/,expanded:false})).toHaveLength(2);
 fireEvent.click(passport.getByRole('tab',{name:'Badges'}));
 for(const card of screen.getAllByRole('article'))expect(within(card).getByRole('region',{name:'IXL mastery badges'})).toBeTruthy();
});

it('keeps the viewport and selected player in place when a tab change causes a browser scroll adjustment',()=>{
 fixture.games=[game];fixture.rivalries=[rivalry];
 render(<MemoryRouter><Players/></MemoryRouter>);
 const passport=screen.getByRole('article',{name:'Josh passport'});
 const list=screen.getByRole('list',{name:'Players'});
 list.scrollLeft=320;
 // Model a browser layout adjustment between the click and the committed panel.
 const tabs=within(passport).getByRole('tablist');
 vi.spyOn(tabs,'getBoundingClientRect').mockReturnValueOnce({top:100} as DOMRect).mockReturnValue({top:700} as DOMRect);
 vi.spyOn(window,'scrollY','get').mockReturnValueOnce(600).mockReturnValue(0);
 vi.spyOn(window,'scrollX','get').mockReturnValue(0);
 const scroll=vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 fireEvent.click(within(passport).getByRole('tab',{name:/Badges/}));
 expect(scroll).toHaveBeenCalledWith({left:0,top:600,behavior:'instant'});
 expect(list.scrollLeft).toBe(320);
 expect(within(passport).getByRole('region',{name:'IXL mastery badges'})).toBeTruthy();
});
it('anchors the clicked tab row when shorter panels move a later desktop row upward',()=>{
 fixture.games=[game];fixture.rivalries=[rivalry];
 render(<MemoryRouter><Players/></MemoryRouter>);
 const passport=screen.getByRole('article',{name:'Josh passport'});
 vi.spyOn(window,'scrollY','get').mockReturnValue(600);
 vi.spyOn(window,'scrollX','get').mockReturnValue(0);
 const tabs=within(passport).getByRole('tablist');
 vi.spyOn(tabs,'getBoundingClientRect').mockReturnValueOnce({top:100} as DOMRect).mockReturnValue({top:40} as DOMRect);
 const scroll=vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 fireEvent.click(within(passport).getByRole('tab',{name:'Scoring'}));
 expect(scroll).toHaveBeenCalledWith({left:0,top:540,behavior:'instant'});
});
it('shows each player’s latest five finished games newest first alongside the chemistry tab',()=>{
 fixture.rivalries=[rivalry];
 fixture.games=Array.from({length:7},(_,i)=>({...game,id:`recent-${i}`,started_at:new Date(Date.parse(game.started_at)+i*86400000).toISOString(),ended_at:new Date(Date.parse(game.ended_at!)+i*86400000).toISOString()}));
 fixture.games.push({...game,id:'live',ended_at:null});
 render(<MemoryRouter><Players/></MemoryRouter>);
 const josh=within(screen.getByRole('article',{name:'Josh passport'}));
 fireEvent.click(josh.getByRole('tab',{name:'Recent games'}));
 const rows=within(josh.getByRole('list',{name:'Recent games'})).getAllByRole('link');
 expect(rows.map(link=>link.getAttribute('href'))).toEqual(['6','5','4','3','2'].map(i=>`/game/recent-${i}`));
 expect(rows[0].textContent).toContain('Brooks');
 expect(rows[0].textContent).toContain('10:00');
 expect(josh.getAllByRole('tab')).toHaveLength(5);
 const brooks=within(screen.getByRole('article',{name:'Brooks passport'}));
 expect(within(brooks.getByRole('list',{name:'Recent games'})).getAllByRole('link')[0].textContent).toContain('Loss');
});
it('moves keyboard focus between tabs without requesting a scroll',()=>{
 fixture.games=[game];fixture.rivalries=[rivalry];
 render(<MemoryRouter><Players/></MemoryRouter>);
 const passport=screen.getByRole('article',{name:'Josh passport'});
 const scoring=within(passport).getByRole('tab',{name:'Scoring'});
 const focus=vi.spyOn(scoring,'focus');
 fireEvent.keyDown(within(passport).getByRole('tab',{name:'Overview'}),{key:'ArrowRight'});
 expect(focus).toHaveBeenCalledWith({preventScroll:true});
});

it('identifies each player’s teammate in recent team games and uses result balls',()=>{
 const player=(name:string)=>({id:name.toLowerCase(),name,created_at:'2026-01-01'});
 fixture.rivalries=[{...rivalry,player_a:'Josh and Brooks',player_b:'Andrew and Max',members:{a:[player('Josh'),player('Brooks')],b:[player('Andrew'),player('Max')]}}];
 fixture.games=[game];
 render(<MemoryRouter><Players/></MemoryRouter>);
 const josh=within(screen.getByRole('article',{name:'Josh passport'}));
 fireEvent.click(josh.getByRole('tab',{name:'Recent games'}));
 const row=josh.getByRole('list',{name:'Recent games'});
 expect(row.textContent).toContain('vs Andrew and Max');
 expect(row.textContent).toContain('with Brooks');
 const time=row.querySelector('time')!;
 expect(time.dateTime).toBe(game.started_at);
 expect(time.title).toBe('Nov 3, 2026 · 10:00 AM PST');
 expect(time.parentElement?.textContent).toContain('with Brooks');
 expect(row.querySelector('.result-W .goal-ball')).toBeTruthy();
 const andrew=within(screen.getByRole('article',{name:'Andrew passport'})).getByRole('list',{name:'Recent games'});
 expect(andrew.textContent).toContain('with Max');
 expect(andrew.querySelector('.result-L .goal-ball')).toBeTruthy();
});
it('puts favorites before recent form and keeps record links without scouting notes',()=>{
 fixture.games=[game];fixture.rivalries=[rivalry];
 render(<MemoryRouter><Players/></MemoryRouter>);
 const card=screen.getByRole('article',{name:'Josh passport'});
 const josh=within(card);
 expect(josh.queryByRole('button',{name:/Scouting note/})).toBeNull();
 const headings=josh.getAllByRole('heading').map(h=>h.textContent);
 expect(headings.indexOf('Signature finish')).toBeLessThan(headings.indexOf('Recent form'));
 fireEvent.click(josh.getByRole('button',{name:/Personal bests/}));
 expect(josh.getByRole('link',{name:/Biggest run/}).getAttribute('href')).toBe('/game/g');
 expect(card.querySelectorAll('.passport-records dt')).toHaveLength(3);
});

it('shows full passports directly even with a previous preview URL',()=>{
  fixture.games=[game];fixture.rivalries=[rivalry];
  render(<MemoryRouter initialEntries={['/players?layout=roster']}><Players/></MemoryRouter>);
  expect(screen.queryByRole('navigation',{name:'Preview player layouts'})).toBeNull();
  const roster=within(screen.getByRole('list',{name:'Players'}));
  expect(roster.getAllByRole('article')).toHaveLength(2);
  const josh=within(roster.getByRole('article',{name:'Josh passport'}));
  expect(josh.getAllByRole('tab')).toHaveLength(5);
  fireEvent.click(josh.getByRole('tab',{name:'Recent games'}));
  expect(josh.getByRole('link',{name:/Win\s*vs Brooks/}).getAttribute('href')).toBe('/game/g');
});

it('keeps both tied finishes and rungs visible with their shared percentages beside the headings',()=>{
  fixture.rivalries=[{...rivalry,player_a:'Senara',player_b:'Frank'}];
  fixture.games=[{...game,goals:game.goals.slice(0,9).map((goal,i)=>({
    ...goal,rung:i<4?'middle':'attacker',flags:i===0?['dunk']:i===8?['own_goal']:[]
  }))}];
  render(<MemoryRouter><Players/></MemoryRouter>);
  const card=screen.getByRole('article',{name:'Senara passport'});
  expect(card.querySelector('.passport-rungs .passport-specialty-heading')?.textContent).toContain('50% each');
  expect(card.querySelector('.passport-rungs .passport-specialty')?.textContent).toBe('Middle / Attacker');
  expect(card.querySelector('.passport-finishes .passport-specialty-heading')?.textContent).toContain('11% each');
  const finishes=within(card.querySelector<HTMLElement>('.passport-finishes .passport-specialty')!);
  expect(finishes.getByText('Dunk',{selector:'span'})).toBeTruthy();
  expect(finishes.getByText('Own goal',{selector:'span'})).toBeTruthy();
  expect(screen.getByRole('article',{name:'Frank passport'}).querySelector('.passport-portrait image')).toBeTruthy();
});
