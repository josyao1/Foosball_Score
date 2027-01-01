// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { StrictMode } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { Elo } from './Elo';
import { eloRatings, eloNumber } from '../lib/elo';
import { GameEloImpact } from '../components/GameEloImpact';
import type { Game, Rivalry } from '../lib/types';
const fixture=vi.hoisted(()=>({players:[],rivalries:[{id:'solo',player_a:'Josh',player_b:'Chris',created_at:''},{id:'team',player_a:'Josh and Brooks',player_b:'Chris',created_at:''}] as Rivalry[],games:[] as Game[]}));
vi.mock('../lib/store',()=>({useStore:()=>fixture}));
const oldShow=Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype,'showModal');
const oldClose=Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype,'close');
beforeAll(()=>{
 Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function(this:HTMLDialogElement){this.open=true;}});
 Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:function(this:HTMLDialogElement){this.open=false;this.dispatchEvent(new Event('close'));}});
});
afterAll(()=>{for(const [key,value] of [['showModal',oldShow],['close',oldClose]] as const){if(value)Object.defineProperty(HTMLDialogElement.prototype,key,value);else Reflect.deleteProperty(HTMLDialogElement.prototype,key);}});
beforeEach(()=>{
 vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-02T20:00:00Z'));
 fixture.games=[['solo',10,8],['team',6,10]].map(([id,a,b],i)=>({id:String(id),rivalry_id:String(id),revision:1,started_at:`2026-12-01T20:0${i}:00Z`,ended_at:`2026-12-01T20:0${i}:59Z`,goals:[...Array(Number(a)).fill('a'),...Array(Number(b)).fill('b')].map((side,n)=>({id:String(n),actor_side:side,rung:'attacker',flags:[],elapsed_ms:(n+1)*1000,occurred_at:''}))}));
});
function previousTeamGames(count:number) {
 return Array.from({length:count},(_,i)=>({...fixture.games[0],id:`older-team-${i}`,rivalry_id:'team',started_at:'2026-11-01T20:00:00Z',ended_at:'2026-11-01T20:05:00Z'}));
}
afterEach(()=>{cleanup();vi.useRealTimers();vi.restoreAllMocks();});
it('switches independent rankings, shows game counts, and opens a rating history',()=>{
 fixture.games.push(...previousTeamGames(8));
 render(<MemoryRouter><Elo/></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:'Solo · 1v1'}));
 const table=within(screen.getByRole('table'));
 const soloRating=eloNumber(eloRatings(fixture.games,fixture.rivalries,[],'solo',Date.now()).rows.find(r=>r.player.id==='josh')!.rating);
 expect(table.getByText(soloRating)).toBeTruthy();
 expect(table.getByText('1W–0L · 1 game')).toBeTruthy();
 expect(table.getByRole('columnheader',{name:'1v1'})).toBeTruthy();
 expect(table.getByRole('columnheader',{name:'2v2'})).toBeTruthy();
 expect(table.queryByRole('button',{name:/brooks/i})).toBeNull();
 fireEvent.click(table.getByRole('button',{name:/josh/i}));
 const dialog=within(screen.getByRole('dialog',{name:'Josh · Elo'}));
 expect(dialog.getByRole('link',{name:new RegExp('1500.0 →')}).getAttribute('href')).toBe('/game/solo');
 fireEvent.click(dialog.getByRole('button',{name:'Close dialog'}));
 expect(screen.queryByRole('dialog')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Team'}));
 expect(table.queryByText(soloRating)).toBeNull();
 expect(table.queryByText('Not rated yet')).toBeNull();
});
it('shows each participant’s before and after rating for a finished team game',()=>{
 render(<MemoryRouter><GameEloImpact gameId="team"/></MemoryRouter>);
 const region=within(screen.getByRole('region',{name:'Elo changes'}));
 expect(region.getByRole('link',{name:'All-games rating ↗'}).getAttribute('href')).toBe('/elo?mode=all');
 for(const name of ['Josh','Brooks','Chris'])expect(region.getByRole('link',{name:new RegExp(name)}).textContent).toContain('→');
 expect(region.getAllByRole('link')).toHaveLength(4);
});
it('refreshes weekly changes at the next Pacific Monday without resetting Elo',()=>{
 fixture.games.push(...previousTeamGames(8));
 render(<MemoryRouter><Elo/></MemoryRouter>);
 expect(screen.getByRole('navigation',{name:'Elo game format'}).compareDocumentPosition(screen.getByText('Climbing')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
 act(()=>{vi.setSystemTime(new Date('2026-12-07T08:00:00Z'));vi.advanceTimersByTime(60000);});
 expect(screen.queryByText('This week’s movers')).toBeNull();
 expect(screen.getByText('No rating-changing games this week.')).toBeTruthy();
 expect(within(screen.getByRole('table')).queryByText(/provisional/)).toBeNull();
});
it('shows an empty league safely and ignores unknown mode parameters',()=>{
 fixture.games=[];render(<MemoryRouter initialEntries={['/elo?mode=bogus']}><Elo/></MemoryRouter>);
 expect(screen.getByRole('button',{name:'All games'}).getAttribute('aria-pressed')).toBe('true');
 expect(within(screen.getByRole('table')).queryAllByRole('button')).toHaveLength(0);
 expect(screen.getByText(/No players have qualified/)).toBeTruthy();
});
it('shows a newly finished game immediately, before the minute timer fires',()=>{
 const finished={...fixture.games[0],ended_at:'2026-12-02T20:00:05Z'};
 fixture.games=[{...finished,ended_at:null}];
 const view=render(<MemoryRouter><GameEloImpact gameId="solo"/></MemoryRouter>);
 expect(screen.queryByRole('region',{name:'Elo changes'})).toBeNull();
 vi.setSystemTime(new Date('2026-12-02T20:00:06Z'));
 fixture.games=[finished];
 view.rerender(<MemoryRouter><GameEloImpact gameId="solo"/></MemoryRouter>);
 expect(screen.getByRole('region',{name:'Elo changes'})).toBeTruthy();
});
it('shows indirect weekly movement in the ranking cell, even with no new personal game',()=>{
 const original=[...fixture.rivalries];
 try {
  fixture.rivalries.push({id:'cb',player_a:'Chris',player_b:'Brooks',created_at:''});
  const sunday={...fixture.games[0],started_at:'2026-11-29T20:00:00Z',ended_at:'2026-11-29T20:01:00Z'};
  const monday={...fixture.games[0],id:'cb',rivalry_id:'cb',started_at:'2026-11-30T20:00:00Z',ended_at:'2026-11-30T20:01:00Z'};
  fixture.games=[...previousTeamGames(9),sunday,monday];render(<MemoryRouter><Elo/></MemoryRouter>);
  const row=within(screen.getByRole('table')).getByRole('button',{name:/josh/i}).closest('tr')!;
  expect(row.lastElementChild!.textContent).toMatch(/^\+/);
  expect(screen.getByText('Opponent results')).toBeTruthy();
 } finally {fixture.rivalries.splice(0,fixture.rivalries.length,...original);}
});
it('links weekly impact games and switches them with the rating format',()=>{
 render(<StrictMode><MemoryRouter><Elo/></MemoryRouter></StrictMode>);
 expect(screen.getByRole('button',{name:'All games'}).getAttribute('aria-pressed')).toBe('true');
 const section=within(screen.getByRole('region',{name:'Biggest swings this week'}));
 expect(section.getAllByRole('link')).toHaveLength(2);
 expect(section.getAllByRole('link').map(link=>link.getAttribute('href')).sort()).toEqual(['/game/solo','/game/team']);
 fireEvent.click(screen.getByRole('button',{name:'Solo · 1v1'}));
 expect(section.getAllByRole('link')).toHaveLength(1);
 expect(section.getByRole('link').getAttribute('href')).toBe('/game/solo');
 fireEvent.click(screen.getByRole('button',{name:'All games'}));
 expect(section.getAllByRole('link')).toHaveLength(2);
 act(()=>{vi.setSystemTime(new Date('2026-12-07T08:00:00Z'));vi.advanceTimersByTime(60000);});
 expect(section.queryAllByRole('link')).toHaveLength(0);
 expect(section.getByText('No rating-changing games this week.')).toBeTruthy();
});

it('defaults to the viewed player’s games before limiting history and resets on reopening',()=>{
 const original=[...fixture.rivalries];
 try {
  fixture.rivalries.push({id:'cb',player_a:'Chris',player_b:'Brooks',created_at:''});
  const personal=fixture.games[0];
  fixture.games=[...previousTeamGames(9),personal,...Array.from({length:9},(_,i)=>({...personal,id:`indirect-${i}`,rivalry_id:'cb',started_at:`2026-12-02T10:${String(i).padStart(2,'0')}:00Z`,ended_at:`2026-12-02T10:${String(i).padStart(2,'0')}:59Z`}))];
  render(<MemoryRouter initialEntries={['/elo?mode=solo']}><Elo/></MemoryRouter>);
  const open=()=>fireEvent.click(within(screen.getByRole('table')).getByRole('button',{name:/josh/i}));
  open();
  let dialog=within(screen.getByRole('dialog',{name:'Josh · Elo'}));
  const history=()=>within(screen.getByRole('dialog').querySelector('.elo-changes')!);
  expect(dialog.getByRole('button',{name:'Own games'}).getAttribute('aria-pressed')).toBe('true');
  expect(history().getAllByRole('link').map(a=>a.getAttribute('href'))).toEqual(['/game/solo']);
  expect(history().queryByText(/opponent result/)).toBeNull();
  fireEvent.click(dialog.getByRole('button',{name:'All games'}));
  expect(history().getAllByRole('link')).toHaveLength(8);
  expect(history().getAllByRole('link')[0].getAttribute('href')).toBe('/game/indirect-8');
  expect(history().getAllByText(/opponent result/)).toHaveLength(8);
  fireEvent.click(dialog.getByRole('button',{name:'Own games'}));
  expect(history().getAllByRole('link')).toHaveLength(1);
  fireEvent.click(dialog.getByRole('button',{name:'All games'}));
  fireEvent.click(dialog.getByRole('button',{name:'Close dialog'}));
  open();
  dialog=within(screen.getByRole('dialog',{name:'Josh · Elo'}));
  expect(dialog.getByRole('button',{name:'Own games'}).getAttribute('aria-pressed')).toBe('true');
  expect(history().getAllByRole('link')[0].getAttribute('href')).toBe('/game/solo');
 } finally {fixture.rivalries.splice(0,fixture.rivalries.length,...original);}
});
it('explains actual historical factors under the post-game change without inventing additive bonuses',()=>{
 render(<MemoryRouter><GameEloImpact gameId="team"/></MemoryRouter>);
 const region=within(screen.getByRole('region',{name:'Elo changes'}));
 const details=screen.getByRole('region',{name:'Elo changes'}).querySelector('details')!;
 fireEvent.click(details.querySelector('summary')!);
 expect(details.open).toBe(true);
 expect(within(details).getByText('25% format weight')).toBeTruthy();
 expect(within(details).getByText('1.25× margin weight')).toBeTruthy();
 expect(within(details).getByText(/100-point advantage/)).toBeTruthy();
 expect(region.getAllByText(/aren’t separate point bonuses/)).toHaveLength(3);
});

it('keeps singles SOS in the record line on overall and solo standings',()=>{
 fixture.games.push(...previousTeamGames(8));
 const page=render(<MemoryRouter initialEntries={['/elo?mode=all']}><Elo/></MemoryRouter>);
 expect(within(screen.getByRole('table')).getByRole('button',{name:/josh/i})).toBeTruthy();
 expect(document.querySelector('.elo-sos')).toBeNull();
 fixture.games=[...fixture.games,...Array.from({length:9},(_,i)=>({...fixture.games[0],id:`solo-${i}`}))];
 page.rerender(<MemoryRouter initialEntries={['/elo?mode=all']}><Elo/></MemoryRouter>);
 const check=()=>{
   expect(screen.queryByRole('columnheader',{name:'SOS'})).toBeNull();
   const labels=Array.from(document.querySelectorAll('.elo-player small .elo-sos'),el=>el.textContent?.trim());
   expect(labels.sort()).toEqual(['· SOS #1','· SOS #2']);
 };
 check();
 fireEvent.click(screen.getByRole('button',{name:'Solo · 1v1'}));
 check();
 fireEvent.click(screen.getByRole('button',{name:"Team"}));
 expect(document.querySelector('.elo-sos')).toBeNull();
});

it('qualifies a player at ten completed games across formats',()=>{
 fixture.games.push(...previousTeamGames(7));
 const page=render(<MemoryRouter><Elo/></MemoryRouter>);
 const table=within(screen.getByRole('table'));
 expect(table.queryByRole('button',{name:/josh/i})).toBeNull();
 expect(screen.queryByText('Climbing')).toBeNull();
 fixture.games=[...fixture.games,{...fixture.games[1],id:'tenth'}];
 page.rerender(<MemoryRouter><Elo/></MemoryRouter>);
 for(const mode of ['Solo · 1v1','Team','All games']){
   fireEvent.click(screen.getByRole('button',{name:mode}));
   expect(table.getByRole('button',{name:/josh/i})).toBeTruthy();
 }
});

it('tracks the nearest Elo change by mouse, captured touch and keyboard from a rating cell',()=>{
 fixture.games.push(...previousTeamGames(8));
 render(<MemoryRouter initialEntries={['/elo?mode=solo']}><Elo/></MemoryRouter>);
 fireEvent.click(screen.getByRole('table').querySelector('.elo-rating')!);
 const chart=screen.getByRole('slider',{name:'Explore Elo history'});
 vi.spyOn(chart,'getBoundingClientRect').mockReturnValue(new DOMRect(40,0,320,104));
 const position=()=>chart.getAttribute('aria-valuenow');
 expect(position()).toBe('1');
 fireEvent.pointerMove(chart,{pointerType:'mouse',clientX:48});
 expect(position()).toBe('0');
 fireEvent.pointerDown(chart,{pointerId:7,pointerType:'touch',button:0,clientX:48,isPrimary:true});
 fireEvent.pointerMove(chart,{pointerId:7,pointerType:'touch',clientX:420});
 fireEvent.pointerUp(chart,{pointerId:7,pointerType:'touch',clientX:420});
 expect(position()).toBe('1');
 expect(chart.getAttribute('aria-valuetext')).toMatch(/(Win 10–8|Loss 8–10) vs/);
 fireEvent.keyDown(chart,{key:'ArrowLeft'});
 expect(position()).toBe('0');
 fireEvent.keyDown(chart,{key:'End'});
 expect(position()).toBe('1');
});

it('clears the live weekly standings at kickoff and shows only Season 1 swings afterward',()=>{
 fixture.games.push(...previousTeamGames(8));
 const eve={...fixture.games[0],id:'eve',started_at:'2027-01-01T07:57:00Z',ended_at:'2027-01-01T07:59:00Z'};
 fixture.games.push(eve,{...eve,id:'first',started_at:'2027-01-01T07:59:30Z',ended_at:'2027-01-01T08:00:30Z'});
 vi.setSystemTime(new Date('2027-01-01T07:59:59Z'));
 render(<MemoryRouter><Elo/></MemoryRouter>);
 expect(screen.getByText('This week’s movers')).toBeTruthy();
 expect(screen.getByRole('link',{name:/View rating swing/}).getAttribute('href')).toBe('/game/eve');
 act(()=>vi.advanceTimersByTime(1000));
 expect(screen.queryByText('This week’s movers')).toBeNull();
 expect(screen.getByText('No rating-changing games this week.')).toBeTruthy();
 const rows=within(screen.getByRole('table')).getAllByRole('row').slice(1);
 expect(rows.length).toBeGreaterThan(0);
 for(const row of rows)expect(row.lastElementChild?.textContent).toBe('—');
 act(()=>vi.advanceTimersByTime(60000));
 expect(screen.getByText('Since Season 1 kickoff · Pacific time')).toBeTruthy();
 expect(screen.getByRole('link',{name:/View rating swing/}).getAttribute('href')).toBe('/game/first');
});

it('shows one weekly Elo caption and updates it on Sunday',()=>{
 fixture.games.push(...previousTeamGames(8));
 for (const day of [19,20]) fixture.games.push({...fixture.games[0],id:'solo-'+day,
   started_at:'2026-12-'+day+'T08:00:00Z',ended_at:'2026-12-'+day+'T08:00:10Z'});
 vi.setSystemTime(new Date('2026-12-20T07:59:30Z'));
 render(<MemoryRouter><Elo/></MemoryRouter>);
 expect(screen.getByText('Since Monday · Pacific time')).toBeTruthy();
 act(()=>vi.advanceTimersByTime(60000));
 expect(screen.getByText('Since Sunday · Pacific time')).toBeTruthy();
 act(()=>{vi.setSystemTime(new Date('2026-12-21T08:00:00Z'));vi.advanceTimersByTime(60000);});
 expect(screen.getByText('Since Sunday · Pacific time')).toBeTruthy();
});

it('shows all three projected ratings and retires the strip at midnight without another game',()=>{
  vi.setSystemTime(new Date('2027-01-01T07:59:59Z'));
  localStorage.setItem('tabletalk.profile.v1','josh');
  try {
    fixture.games.push(...previousTeamGames(8));
    render(<MemoryRouter><Elo/></MemoryRouter>);
    fireEvent.click(screen.getByRole('button',{name:/1 day to .*reset.*Learn more/}));
    const dialog=screen.getByRole('dialog');
    expect(within(dialog).getAllByRole('row')).toHaveLength(4);
    for(const [label,value] of [['Andrew','1,650'],['Other D1','1,500'],['Division 2','1,400']]){
      expect(within(dialog).getByText(label).nextElementSibling?.textContent).toBe(value);
    }
    expect(dialog.textContent).not.toContain('Each rate');
    const overall=within(dialog).getByRole('row',{name:/All games/});
    const opening=within(overall).getAllByRole('cell')[2].textContent;
    act(()=>{vi.advanceTimersByTime(1000);});
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('Learn more')).toBeNull();
    const standings=screen.getByRole('table');
    expect(opening).toBe('1500.0');
    expect(within(standings).getAllByText(opening!)).toHaveLength(2);
    fireEvent.click(within(standings).getByRole('button',{name:/Josh/i}));
    expect(screen.getByText('Season 0 final')).toBeTruthy();
    expect(screen.getByText('Season 1 reset')).toBeTruthy();
  } finally {
    localStorage.removeItem('tabletalk.profile.v1');
  }
});

it('opens the ranked league preview on the current board and switches boards without changing the Elo page',()=>{
 fixture.games.push(...previousTeamGames(8));
 fixture.rivalries.push({id:'extra',player_a:'Drew',player_b:'Frank',created_at:''});
 fixture.games.push({...fixture.games[0],id:'unranked',rivalry_id:'extra'});
 try {
   render(<MemoryRouter initialEntries={['/elo?mode=team']}><Elo/></MemoryRouter>);
   fireEvent.click(screen.getByRole('button',{name:/Learn more/}));
   fireEvent.click(screen.getByRole('button',{name:'Preview league Elo'}));
   const dialog=within(screen.getByRole('dialog',{name:'Season 1 Elo'}));
   expect(dialog.getByRole('button',{name:'Team'}).getAttribute('aria-pressed')).toBe('true');
   for(const name of ['Solo','All games','Team']) {
     fireEvent.click(dialog.getByRole('button',{name}));
     expect(dialog.getByText('Josh')).toBeTruthy();
     expect(dialog.queryByText(/Drew|Frank|Unranked/)).toBeNull();
   }
   fireEvent.click(dialog.getByRole('button',{name:'Reset details'}));
   expect(screen.getByRole('dialog',{name:'Season 1 reset'})).toBeTruthy();
 } finally {
   fixture.rivalries.pop();
 }
});

it('keeps final rankings, player history and schedule strength in Season 0 across board changes',()=>{
  vi.setSystemTime(new Date('2027-01-12T08:00:00Z'));
  const before=[...fixture.games,...Array.from({length:8},(_,i)=>({...fixture.games[0],id:'prior-'+i}))];
  fixture.games=[...before,{...fixture.games[0],id:'later',started_at:'2027-01-01T07:59:00Z',ended_at:'2027-01-01T08:00:00Z'}];
  render(<MemoryRouter><Elo/></MemoryRouter>);
  const click=(name:string)=>fireEvent.click(screen.getByRole('button',{name}));
  const josh=()=>within(screen.getByRole('table')).getByRole('button',{name:/Josh/});
  expect(josh().textContent).toContain('11 games');
  expect(josh().textContent).toContain('SOS');
  click('Season 0');
  expect(screen.queryByText('This week’s movers')).toBeNull();
  for(const [mode,name] of [['all','All games'],['team','Team'],['solo','Solo · 1v1']] as const) {
    click(name);
    expect(screen.getByText('Final rankings')).toBeTruthy();
    const closing=eloRatings(before,fixture.rivalries,[],mode,Date.parse('2027-01-01T07:59:59Z'));
    expect(josh().closest('tr')!.querySelector('.elo-rating')?.textContent).toBe(eloNumber(closing.fit.ratings.josh));
    expect(josh().textContent).not.toContain('SOS');
  }
  fireEvent.click(josh());
  expect(screen.getByText(/Solo · 1v1 · Season 0 final/)).toBeTruthy();
  expect(screen.getByRole('dialog').querySelector('a[href="/game/later"]')).toBeNull();
  click('Close dialog');
  click('Season 1');
  expect(screen.getByRole('button',{name:'Solo · 1v1'}).getAttribute('aria-pressed')).toBe('true');
  expect(josh().textContent).toContain('10 games');
  expect(josh().textContent).toContain('SOS');
});

it('announces the hold instead of projecting D2 promotion credits',()=>{
  vi.setSystemTime(new Date('2026-12-31T21:00:00Z'));
  localStorage.setItem('tabletalk.profile.v1','max');
  fixture.rivalries.push({id:'upset',player_a:'Max',player_b:'Andrew',created_at:''});
  fixture.games=Array.from({length:10},(_,i)=>({...fixture.games[0],id:'upset-'+i,rivalry_id:'upset'}));
  try {
    render(<MemoryRouter><Elo/></MemoryRouter>);
    fireEvent.click(screen.getByRole('button',{name:/Jan 1.*Learn more/}));
    const dialog=screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Jan 1, 2027 · Midnight Pacific');
    expect(dialog.textContent).toContain('Promotion and relegation are on hold');
    expect(dialog.textContent).toContain('Season 0 on Elo or Divisions');
    expect(dialog.textContent).toContain('Season 0 Wrapped opens Jan 1 on Home for 12 days');
    expect(dialog.textContent).not.toContain('Your D2 promotion credits');
    expect(dialog.textContent).not.toMatch(/oldest|expires/);
  } finally {
    localStorage.removeItem('tabletalk.profile.v1');
    fixture.rivalries.pop();
  }
});


it('sorts the preview by opening Elo, shares ranks and shows gains as well as cuts',()=>{
  const original=[...fixture.rivalries];
  fixture.rivalries.push({id:'flip',player_a:'Max',player_b:'Andrew',created_at:''});
  fixture.games=Array.from({length:20},(_,i)=>({...fixture.games[0],id:String(i),rivalry_id:i<10?'solo':'flip'}));
  try {
    render(<MemoryRouter><Elo/></MemoryRouter>);
    fireEvent.click(screen.getByRole('button',{name:/Learn more/}));
    fireEvent.click(screen.getByRole('button',{name:'Preview league Elo'}));
    const table=within(screen.getByRole('table',{name:'Projected league standings'}));
    const rows=table.getAllByRole('row').slice(1);
    expect(rows.map(r=>r.querySelector('small')?.textContent)).toEqual(['1','2','2','4']);
    ['Andrew','Chris','Josh','Max'].forEach((name,i)=>expect(within(rows[i]).getByText(name)).toBeTruthy());
    expect(rows.map(r=>within(r).getAllByRole('cell')[2].textContent)).toEqual(['1650.0','1500.0','1500.0','1400.0']);
    expect(within(rows[0]).getAllByRole('cell')[1].textContent).toMatch(/^\+/);
    expect(within(rows[3]).getAllByRole('cell')[1].textContent).toMatch(/^−/);
  } finally {
    fixture.rivalries.splice(0,fixture.rivalries.length,...original);
  }
});

it('starts Aiden at the D1 rate without a series result',()=>{
  localStorage.setItem('tabletalk.profile.v1','aiden');
  fixture.rivalries.push({id:'upset',player_a:'Aiden',player_b:'Andrew',created_at:''});
  fixture.games=Array.from({length:10},(_,i)=>({...fixture.games[0],id:'upset-'+i,rivalry_id:'upset'}));
  try {
    render(<MemoryRouter><Elo/></MemoryRouter>);
    fireEvent.click(screen.getByRole('button',{name:/Learn more/}));
    const dialog=within(screen.getByRole('dialog'));
    expect(dialog.getByText('Aiden and Frank both join Division 1.')).toBeTruthy();
    expect(dialog.queryByText('Your D2 promotion credits')).toBeNull();
    for(const name of [/Solo/,/All games/]){
      expect(within(dialog.getByRole('row',{name})).getAllByRole('cell')[2].textContent).toBe('1500.0');
    }
  } finally {
    localStorage.removeItem('tabletalk.profile.v1');
    fixture.rivalries.pop();
  }
});
