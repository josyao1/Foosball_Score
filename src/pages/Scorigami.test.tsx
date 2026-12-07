// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Scorigami } from './Scorigami';
import { selectProfile } from '../lib/profile';
import { App } from '../App';
import type { RecordChoice } from '../lib/scorigamiDiscoveries';
import type { Game } from '../lib/types';

const fixture=vi.hoisted(()=>({games:[] as Game[],record_choices:[] as RecordChoice[]}));
vi.mock('../lib/store',()=>({useStore:()=>({games:fixture.games,record_choices:fixture.record_choices,rivalries:[{id:'r',player_a:'Josh',player_b:'Brooks',created_at:'2026-01-01Z'},{id:'other',player_a:'Andrew',player_b:'Alex',created_at:'2026-01-01Z'}],cloud:true,loading:false,error:null})}));
const game=(id:string,a:number,b:number,rivalry='r',ended='2026-11-01T19:00:00Z'):Game=>({id,rivalry_id:rivalry,revision:1,started_at:'2026-11-01T18:00:00Z',ended_at:ended,goals:Array.from({length:a+b},(_,i)=>({id:`${id}-${i}`,actor_side:i<a?'a':'b',rung:'attacker',flags:[],elapsed_ms:(i+1)*1000,occurred_at:'2026-11-01T18:00:01Z'}))});
afterEach(()=>{cleanup();vi.restoreAllMocks();fixture.games=[];fixture.record_choices=[];});
it('opens score counts, latest game and empty squares; filters across rivalries',()=>{
 fixture.games=[game('old',10,8),game('new',8,10,'other','2026-11-02T19:00:00Z')];
 const {container}=render(<MemoryRouter><Scorigami/></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:'10–8: 2 games'}));
 expect(screen.getByRole('heading',{name:'10–8'})).toBeTruthy();
 fireEvent.click(screen.getByRole('tab',{name:'First / latest'}));
 expect(within(screen.getByRole('dialog')).getByRole('link',{name:/Andrew 8, Alex 10/}).getAttribute('href')).toBe('/game/new');
 expect(within(screen.getByRole('dialog')).getByText('2 games · 100% of finishes')).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Rivalry'),{target:{value:'r'}});
 expect(screen.getByRole('button',{name:'10–8: 1 game'})).toBeTruthy();
 expect(screen.queryByRole('link',{name:/Andrew/})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'10–0: 0 games'}));
 expect(within(screen.getByRole('dialog')).getByText('Not played yet')).toBeTruthy();
 expect(screen.queryByRole('heading',{name:'Latest game'})).toBeNull();
 expect(container.querySelector('a a')).toBeNull();
});
it('pages overtime finishes and opens a distant most-common score',()=>{
 fixture.games=[game('long',48,46)];
 const {container}=render(<MemoryRouter><Scorigami/></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:/Most common/}));
 expect(screen.getByRole('dialog',{name:'48–46 score details'})).toBeTruthy();
 expect(screen.getByRole('button',{name:'48–46: 1 game'})).toBeTruthy();
 expect(container.querySelectorAll('.sc-bar-button').length).toBeLessThanOrEqual(14);
 fireEvent.click(screen.getByRole('button',{name:'Close score details'}));
 fireEvent.click(screen.getByRole('button',{name:'Previous overtime scores'}));
 expect(screen.queryByRole('button',{name:'48–46: 1 game'})).toBeNull();
 expect(screen.queryByRole('dialog')).toBeNull();
});
it('shows regular and overtime distributions with one shared frequency scale',()=>{
 fixture.games=[game('regular1',10,8),game('regular2',8,10),game('deuce',12,10)];
 render(<MemoryRouter><Scorigami/></MemoryRouter>);
 const regular=screen.getByRole('region',{name:'Regular finishes'});
 const overtime=screen.getByRole('region',{name:'Overtime'});
 expect(within(regular).getAllByRole('button')).toHaveLength(9);
 expect(within(overtime).getAllByRole('button')).toHaveLength(2);
 expect(screen.getByRole('button',{name:'10–8: 2 games'}).style.getPropertyValue('--bar-share')).toBe('100%');
 expect(screen.getByRole('button',{name:'12–10: 1 game'}).style.getPropertyValue('--bar-share')).toBe('50%');
 expect(screen.getByRole('button',{name:'10–0: 0 games'}).style.getPropertyValue('--bar-share')).toBe('0%');
 expect(screen.queryByRole('grid')).toBeNull();
});
it('adds a working second navigation tab with only the active tab marked',()=>{
 vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 render(<MemoryRouter initialEntries={['/rivalries']}><App/></MemoryRouter>);
 const nav=screen.getByRole('navigation',{name:'Main navigation'});
 const rivalry=within(nav).getByRole('link',{name:'Rivalries'}), sc=within(nav).getByRole('link',{name:'Record book'});
 expect(rivalry.getAttribute('aria-current')).toBe('page');expect(sc.hasAttribute('aria-current')).toBe(false);
 fireEvent.click(sc);
 expect(screen.getByRole('heading',{name:'Record book.'})).toBeTruthy();
 expect(sc.getAttribute('aria-current')).toBe('page');expect(rivalry.hasAttribute('aria-current')).toBe(false);
 expect(screen.getAllByText('Waiting for its first chapter').length).toBeGreaterThan(0);
});

it.each(['/scorigami/', '/Scorigami'])('matches the active tab to router matching at %s', path => {
 vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 render(<MemoryRouter initialEntries={[path]}><App/></MemoryRouter>);
 const nav=screen.getByRole('navigation',{name:'Main navigation'});
 expect(within(nav).getByRole('link',{name:'Record book'}).getAttribute('aria-current')).toBe('page');
 expect(within(nav).getByRole('link',{name:'Rivalries'}).hasAttribute('aria-current')).toBe(false);
});

it('only renders possible finishes and clips overtime to the latest valid maximum', () => {
 fixture.games=[game('ten',10,8),game('twelve',12,10),game('continued',18,0),game('early',4,2),game('tie',15,15)];
 render(<MemoryRouter><Scorigami/></MemoryRouter>);
 expect(screen.getByRole('button',{name:'11–9: 0 games'})).toBeTruthy();
 expect(screen.getByRole('button',{name:'12–10: 1 game'})).toBeTruthy();
 expect(screen.queryByRole('button',{name:/11–0:/})).toBeNull();
 expect(screen.queryByRole('button',{name:/10–9:/})).toBeNull();
 expect(screen.queryByRole('button',{name:/13–11:/})).toBeNull();
});
it('opens and dismisses a small score popup with latest game, count and focus restoration', () => {
 fixture.games=[game('latest',10,8)];
 render(<MemoryRouter><Scorigami/></MemoryRouter>);
 const cell=screen.getByRole('button',{name:'10–8: 1 game'});
 fireEvent.click(cell);
 const popup=screen.getByRole('dialog',{name:'10–8 score details'});
 expect(within(popup).getByText('1 game · 100% of finishes')).toBeTruthy();
 fireEvent.click(within(popup).getByRole('tab',{name:'First / latest'}));
 expect(within(popup).getByRole('link',{name:/Josh 10, Brooks 8/}).getAttribute('href')).toBe('/game/latest');
 fireEvent.keyDown(document,{key:'Escape'});
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(document.activeElement).toBe(cell);
 fireEvent.click(cell);
 fireEvent.pointerDown(document.body);
 expect(screen.queryByRole('dialog')).toBeNull();
 fireEvent.click(cell);
 fireEvent.click(screen.getByRole('button',{name:'Close score details'}));
 expect(screen.queryByRole('dialog')).toBeNull();
});

it('shows only the earliest and latest games with date, Pacific time and game duration', () => {
 fixture.games=Array.from({length:6},(_,i)=>({...game(`match-${i}`,10,8,'r',`2026-11-0${i+1}T19:00:00Z`),started_at:`2026-11-0${i+1}T18:00:00Z`}));
 render(<MemoryRouter><Scorigami/></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:'10–8: 6 games'}));
 const popup=screen.getByRole('dialog');
 fireEvent.click(within(popup).getByRole('tab',{name:'First / latest'}));
 const links=within(popup).getAllByRole('link');
 expect(links.map(link=>link.getAttribute('href'))).toEqual(['/game/match-5','/game/match-0']);
 expect(within(popup).getByText('First game')).toBeTruthy();
 expect(within(popup).getByText('Latest game')).toBeTruthy();
 expect(within(popup).getAllByText('Game time 0:18')).toHaveLength(2);
 expect(within(popup).getByText(/Nov 1, 2026 · 10:00 AM PST/)).toBeTruthy();
 expect(within(popup).queryByText(/Previous games/)).toBeNull();
});
it('shows a single occurrence once as the first and latest game',()=>{
 fixture.games=[game('only',10,6)];
 render(<MemoryRouter><Scorigami/></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:'10–6: 1 game'}));
 const popup=screen.getByRole('dialog');
 fireEvent.click(within(popup).getByRole('tab',{name:'First / latest'}));
 expect(within(popup).getByText('First & latest game')).toBeTruthy();
 expect(within(popup).getAllByRole('link')).toHaveLength(1);
});

it('shows a compact overtime empty state and resets it when rivalry changes', () => {
 fixture.games=[game('overtime',12,10,'other'),game('regular',10,6)];
 render(<MemoryRouter><Scorigami/></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:'12–10: 1 game'}));
 fireEvent.change(screen.getByLabelText('Rivalry'),{target:{value:'r'}});
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(screen.queryByRole('button',{name:'12–10: 1 game'})).toBeNull();
 expect(screen.getByText('No overtime finishes yet.')).toBeTruthy();
});

it('dismisses the popup when a live refresh removes its overtime bar', () => {
 fixture.games=[game('long',48,46),game('short',11,9)];
 const view=render(<MemoryRouter><Scorigami/></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:/Most common/}));
 // Navigate explicitly to the final overtime page.
 fireEvent.click(screen.getByRole('button',{name:'Close score details'}));
 while(!(screen.getByRole('button',{name:'Next overtime scores'}) as HTMLButtonElement).disabled) fireEvent.click(screen.getByRole('button',{name:'Next overtime scores'}));
 fireEvent.click(screen.getByRole('button',{name:'48–46: 1 game'}));
 fixture.games=[game('short',11,9)];
 view.rerender(<MemoryRouter><Scorigami/></MemoryRouter>);
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(screen.getByRole('button',{name:'11–9: 1 game'})).toBeTruthy();
});

it('shows win percentages only for participants in the selected score and rivalry', () => {
 fixture.games=[game('win',10,6),game('loss',6,10),game('other-score',10,8,'other')];
 render(<MemoryRouter><Scorigami/></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:'10–6: 2 games'}));
 const rates=screen.getByRole('region',{name:'Player win rates at this score'});
 expect(within(rates).getAllByText('50%')).toHaveLength(2);
 expect(within(rates).getByText('Josh')).toBeTruthy();
 expect(within(rates).getByText('Brooks')).toBeTruthy();
 expect(within(rates).queryByText('Andrew')).toBeNull();
 fireEvent.change(screen.getByLabelText('Rivalry'),{target:{value:'other'}});
 fireEvent.click(screen.getByRole('button',{name:'10–8: 1 game'}));
 const filtered=screen.getByRole('region',{name:'Player win rates at this score'});
 expect(within(filtered).getByText('100%')).toBeTruthy();
 expect(within(filtered).getByText('0%')).toBeTruthy();
 expect(within(filtered).queryByText('Josh')).toBeNull();
});

it('keeps players and game details separate with keyboard tabs and resets for another score',()=>{
 fixture.games=[game('a',10,8),game('b',10,6)];
 render(<MemoryRouter><Scorigami/></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:'10–8: 1 game'}));
 expect(screen.getByRole('tab',{name:'Players'}).getAttribute('aria-selected')).toBe('true');
 expect(within(screen.getByRole('dialog')).queryByRole('link')).toBeNull();
 fireEvent.keyDown(screen.getByRole('tab',{name:'Players'}),{key:'ArrowRight'});
 expect(screen.getByRole('tab',{name:'First / latest'}).getAttribute('aria-selected')).toBe('true');
 expect(screen.queryByRole('region',{name:'Player win rates at this score'})).toBeNull();
 expect(within(screen.getByRole('dialog')).getAllByRole('link')).toHaveLength(1);
 fireEvent.click(screen.getByRole('button',{name:'10–6: 1 game'}));
 expect(screen.getByRole('tab',{name:'Players'}).getAttribute('aria-selected')).toBe('true');
});

it('lists the selected player’s rivalries first and keeps the filter tied to its rivalry ID', () => {
  selectProfile('Brooks');
  try {
    fixture.games = [game('mine',10,8), game('theirs',10,4,'other')];
    render(<MemoryRouter><Scorigami/></MemoryRouter>);
    const filter = screen.getByRole('combobox',{name:'Rivalry'});
    expect(within(filter).getAllByRole('option').map(option=>option.textContent)).toEqual([
      'All rivalries','Brooks vs Josh','Andrew vs Alex',
    ]);
    fireEvent.change(filter,{target:{value:'r'}});
    expect(screen.getByRole('button',{name:'10–8: 1 game'})).toBeTruthy();
  } finally {
    cleanup();
    selectProfile(null);
  }
});

it('opens the new pressure records and keeps a zero-duration three-goal record accessible', () => {
 Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function(this:HTMLDialogElement){this.open=true;}});
 Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:function(this:HTMLDialogElement){this.open=false;this.dispatchEvent(new Event('close'));}});
 const comeback=game('escape',11,9);
 comeback.goals.forEach((goal,i)=>{goal.actor_side=i<9?'b':'a';});
 const instant=game('instant',10,0);
 instant.goals.forEach(goal=>{goal.elapsed_ms=0;});
 fixture.games=[comeback,instant];
 render(<MemoryRouter><Scorigami/></MemoryRouter>);
 for(const name of ['Biggest winning comeback: 9. 1 record games','Most lead changes: 1. 1 record games','Fastest three goals: 0s. 1 record games','Most match points saved: 9. 1 record games']) {
   fireEvent.click(screen.getByRole('button',{name}));
   const dialog=within(screen.getByRole('dialog'));
   expect(dialog.getAllByRole('link').map(a=>a.getAttribute('href'))).toEqual([name.startsWith('Fastest')?'/game/instant':'/game/escape']);
   fireEvent.click(dialog.getByRole('button',{name:'Close dialog'}));
 }
});

it('opens tied oddity games, updates broken records live, and scopes discoveries to the rivalry', () => {
 Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function(this:HTMLDialogElement){this.open=true;}});
 Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:function(this:HTMLDialogElement){this.open=false;this.dispatchEvent(new Event('close'));}});
 const old=game('odd-old',10,8), tied=game('odd-tied',10,8), newer=game('odd-new',10,8,'other');
 old.goals[0].flags=tied.goals[0].flags=['bank'];
 newer.goals[0].flags=newer.goals[1].flags=['bank'];
 fixture.games=[old,tied];
 const view=render(<MemoryRouter><Scorigami/></MemoryRouter>);
 expect(within(screen.getByRole('region',{name:'Still missing'})).getByText('10–0')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Banks in a game: 1. 2 record games'}));
 expect(within(screen.getByRole('dialog',{name:'Banks in a game'})).getAllByRole('link')).toHaveLength(2);
 fixture.games=[old,tied,newer];
 view.rerender(<MemoryRouter><Scorigami/></MemoryRouter>);
 expect(within(screen.getByRole('dialog')).getAllByRole('link').map(a=>a.getAttribute('href'))).toEqual(['/game/odd-new']);
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'Close dialog'}));
 expect(screen.queryByRole('dialog')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Banks in a game: 2. 1 record games'}));
 fireEvent.change(screen.getByLabelText('Rivalry'),{target:{value:'r'}});
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(screen.getByRole('button',{name:'Banks in a game: 1. 2 record games'})).toBeTruthy();
 expect(screen.getByRole('button',{name:'Own goals in a game: none yet. 0 record games'}).hasAttribute('disabled')).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'Biggest run: 10. 2 record games'}));
 const runs=within(screen.getByRole('dialog',{name:'Biggest run'}));
 expect(runs.getAllByRole('link')).toHaveLength(2);
 expect(runs.getAllByText(/unanswered in 0:09/)).toHaveLength(2);
});

it('shows the chosen tied record globally and retains independent rivalry filtering',()=>{
 const old=game('old',10,6,'r'),latest=game('latest',10,8,'other','2026-11-02T19:00:00Z');
 old.goals[0].flags=latest.goals[0].flags=['bank'];
 fixture.games=[old,latest];
 fixture.record_choices=[{id:'banks',game_id:'old',record_value:1,revision:1}];
 render(<MemoryRouter><Scorigami/></MemoryRouter>);
 const card=screen.getByRole('button',{name:'Banks in a game: 1. 2 record games'});
 expect(within(card).getByText('Josh vs Brooks')).toBeTruthy();
 expect(within(card).getByText('10–6')).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Rivalry'),{target:{value:'other'}});
 expect(within(screen.getByRole('button',{name:'Banks in a game: 1. 1 record games'})).getByText('Andrew vs Alex')).toBeTruthy();
});
