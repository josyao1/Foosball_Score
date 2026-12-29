import { team } from "../lib/doubles";
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { Tournaments } from './Tournaments';
import type { Tournament } from '../lib/tournaments';
import type { Game, Player } from '../lib/types';

HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
HTMLDialogElement.prototype.close = function () {
  if (!this.open) return;
  this.removeAttribute('open');
  this.dispatchEvent(new Event('close'));
};

const state = vi.hoisted(() => ({ profile: null as string | null, tournaments: [] as Tournament[], games: [] as Game[], rivalries: [], players: [
  { id: 'a', name: 'Josh', created_at: '' }, { id: 'b', name: 'Chris', created_at: '' },
] as Player[], createTeamRivalry: vi.fn(), saveGame: vi.fn(), saveTournament: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../lib/store', () => ({ useStore: () => state }));
vi.mock('../lib/profile', () => ({ useProfile: () => state.profile }));
vi.mock('../lib/useElo', () => ({ useElo: (mode:string) => ({ rows: state.players.filter(p=>p.id!=='guest').map((player,i)=>({
  player, rating:1600-i, rank:i+1, records:{singles:{played:1}, doubles:{played:player.id==='new'?8:9}, uneven:{played:0}},
})), fit: {ratings: mode==='team' ? {a:1900,b:1700,c:1200,d:1400} : {}} }) }));
vi.mock('../components/TournamentRecords', () => ({ TournamentRecords: () => null }));
const draw = (id: string, starts_at?: string): Tournament => ({
  id, starts_at, name: id, created: '2026-12-01', revision: 1, double: false, best: 1, rounds: {}, forfeits: {},
  entries: state.players.map(p => ({ ...p, rating: 1500, penalty: 0 })),
});
function show(path = '/tournaments') {
  render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path='/tournaments' element={<Tournaments />} />
    <Route path='/tournaments/:id' element={<Tournaments />} />
    <Route path='/game/:id' element={<p>Scoreboard</p>} />
  </Routes></MemoryRouter>);
}
afterEach(() => { cleanup(); vi.useRealTimers(); state.profile = null; state.tournaments = []; state.games = []; state.players.forEach(p => delete p.availability); vi.clearAllMocks(); });

it('starts the chosen tournament from Up next even when draws share a match ID', async () => {
  state.tournaments = [draw('Winter'), draw('Cup'), draw('Future','2099-01-01T00:00:00Z'),
    {...draw('Done'),forfeits:{'W1-0':'a'}}, {...draw('Cancelled'),cancelled:true}];
  const [a,b] = state.players;
  state.createTeamRivalry.mockResolvedValueOnce({id:'r',player_a:a.name,player_b:b.name,members:{a:[a],b:[b]}});
  state.saveGame.mockImplementationOnce(async g=>g);
  show();
  const trigger = screen.getByRole('button',{name:'Up next 2 games ready View all'});
  expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
  expect(screen.queryByRole('button',{name:/^Start game/})).toBeNull();
  fireEvent.click(trigger);
  const dialog = within(screen.getByRole('dialog',{name:'Tournament matchups'}));
  expect(dialog.getAllByRole('heading',{level:3}).map(h=>h.textContent)).toEqual(['Winter','Cup']);
  expect(state.saveGame).not.toHaveBeenCalled();
  const cup = within(dialog.getByRole('heading',{name:'Cup'}).closest('section')!);
  fireEvent.click(cup.getByRole('button',{name:'Start game · Josh vs Chris · Cup'}));
  expect(await screen.findByText('Scoreboard')).toBeTruthy();
  expect(state.saveGame).toHaveBeenCalledTimes(1);
  expect(state.saveGame.mock.calls[0][0].tournament).toMatchObject({id:'Cup',match:'W1-0',number:1});
});

it('shows live games only once and links to the existing scoreboard', () => {
  state.tournaments = [draw('Winter')];
  state.games = [{id:'live',rivalry_id:'r',revision:1,started_at:'2026-12-10T18:00:00Z',ended_at:null,goals:[],
    tournament:{id:'Winter',match:'W1-0',a:'a',b:'b',number:1,start:{a:0,b:0}}}];
  show();
  fireEvent.click(screen.getByRole('button',{name:'In progress 1 live View all'}));
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByRole('link',{name:'Resume'}).getAttribute('href')).toBe('/game/live');
  expect(dialog.queryByRole('button',{name:/Start game/})).toBeNull();
});

it('only previews the selected player’s matchup but opens the same full list for any profile', () => {
  const cup = draw('Winter');
  cup.entries = Array.from({length:8}, (_,i) => ({ ...cup.entries[0], id:String(i), name:'Player '+i }));
  state.tournaments = [cup,draw('Summer')];
  for (const profile of [null, 'chris']) {
    state.profile = profile;
    show();
    const winter = within(screen.getByRole('link',{name:/Winter/}));
    expect(winter.queryByText(/^Player /)).toBeNull();
    const summer = within(screen.getByRole('link',{name:/Summer/}));
    expect(!!summer.queryByText('Chris')).toBe(!!profile);
    expect(!!summer.queryByText('Josh')).toBe(!!profile);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'Up next 5 games ready View all'}));
    const dialog = within(screen.getByRole('dialog',{name:'Tournament matchups'}));
    expect(dialog.getAllByRole('heading',{level:3}).map(h=>h.textContent)).toEqual(['Winter','Summer']);
    expect(dialog.queryByText('You')).toBeNull();
    expect(dialog.getAllByRole('button',{name:/^Start game/})).toHaveLength(5);
    expect(state.saveGame).not.toHaveBeenCalled();
    cleanup();
  }
});

it('finds my pairing even when another game comes first in the bracket', () => {
  const cup = draw('Winter');
  cup.entries.push({...cup.entries[0], id:'c', name:'Drew'}, {...cup.entries[1], id:'d', name:'Frank'});
  state.tournaments = [cup];
  state.profile = 'chris';
  show();
  const card = within(screen.getByRole('link',{name:/Winter/}));
  expect(card.getByText('Chris')).toBeTruthy();
  expect(card.getByText('Drew')).toBeTruthy();
  expect(card.queryByText('Josh')).toBeNull();
  expect(card.queryByText(/more/)).toBeNull();
});

it('counts live and playable series separately and labels multi-game starts', () => {
  state.tournaments = [draw('Winter'), {...draw('Spring'),best:3}];
  state.games = [{id:'live',rivalry_id:'r',revision:1,started_at:'2026-12-10T18:00:00Z',ended_at:null,goals:[],
    tournament:{id:'Winter',match:'W1-0',a:'a',b:'b',number:1,start:{a:0,b:0}}}];
  show();
  fireEvent.click(screen.getByRole('button',{name:'Up next 1 game ready · 1 live View all'}));
  expect(screen.getByRole('button',{name:/^Start game 1 .*Spring/})).toBeTruthy();
  expect(screen.queryByRole('button',{name:/^Start game .*Winter/})).toBeNull();
  expect(screen.getByRole('link',{name:'Watch'}).getAttribute('href')).toBe('/game/live/watch');
});

it('does not offer an empty matchups dialog for a future-only schedule', () => {
  state.tournaments = [draw('Later', '2099-01-01T00:00:00Z')];
  show();
  expect(screen.queryByRole('button',{name:/View all/})).toBeNull();
});

it('shows one progress segment per playable series and counts finished series only', () => {
  const cup = draw('Winter');
  cup.entries.push({...cup.entries[0],id:'c',name:'Drew'});
  state.tournaments = [cup];
  show();
  const track = screen.getByRole('progressbar', { name: 'Completed series' });
  expect(track.getAttribute('aria-valuemax')).toBe('2');
  expect(track.children).toHaveLength(2);
  expect(track.getAttribute('aria-valuenow')).toBe('0');
  expect(track.querySelectorAll('.complete')).toHaveLength(0);
});

it('only marks the selected player’s official elimination on active cards', () => {
  const cup = draw('Winter');
  cup.entries.push({...cup.entries[0], id:'c', name:'Drew'}, {...cup.entries[1], id:'d', name:'Frank'});
  const firstLoss = { 'W1-1': 'b' };
  state.tournaments = [
    {...cup, forfeits:firstLoss},
    {...cup, id:'Lower', name:'Lower', double:true, forfeits:firstLoss},
    {...cup, id:'Out', name:'Out', double:true, forfeits:{...firstLoss, 'W1-0':'d', 'L1-0':'b'}},
  ];
  state.profile = 'chris';
  show();
  const order = () => screen.getAllByRole('heading',{level:3}).map(h=>h.textContent);
  expect(order()).toEqual(['Lower','Winter','Out']);
  expect(screen.getAllByText('Eliminated')).toHaveLength(2);
  expect(within(screen.getByRole('link',{name:/Lower/})).queryByText('Eliminated')).toBeNull();
  cleanup();
  state.profile = 'josh';
  show();
  expect(order()).toEqual(['Winter','Lower','Out']);
  expect(screen.queryByText('Eliminated')).toBeNull();
});

it('marks elimination for either member of a doubles entry', () => {
  const cup = draw('Pairs');
  const [a,b] = cup.entries;
  cup.doubles = true;
  cup.entries = [team(a,b), ...['c','e','g'].map(id => team({...a,id,name:id}, {...b,id:id+'2',name:id+'2'}))];
  cup.forfeits = {'W1-0':cup.entries[0].id};
  state.tournaments = [cup];
  for (const profile of ['josh','chris']) {
    state.profile = profile;
    show();
    expect(screen.getByText('Eliminated')).toBeTruthy();
    cleanup();
  }
});

it('marks only the selected player in their upcoming series and bracket', () => {
  state.profile = 'chris';
  state.tournaments = [draw('Winter')];
  show('/tournaments/Winter');
  const markers = screen.getAllByText('You');
  expect(markers).toHaveLength(2);
  for (const marker of markers) expect(marker.parentElement?.textContent).toContain('Chris');
});

it('strikes only the eliminated name in the deciding series, leaving the You badge intact', () => {
  state.profile = 'chris';
  const reset = { ...draw('Winter'), double: true, forfeits: { 'W1-0': 'b', 'G1-0': 'a' } };
  state.tournaments = [reset];
  show('/tournaments/Winter');
  expect(screen.queryByTitle('Eliminated')).toBeNull();
  cleanup();
  state.tournaments = [{ ...reset, forfeits: { ...reset.forfeits, 'G2-0': 'b' } }];
  show('/tournaments/Winter');
  const out = screen.getByTitle('Eliminated');
  expect(out.tagName).toBe('S');
  expect(out.textContent).toBe('Chris, eliminated');
  expect(out.closest('article')?.id).toBe('series-G2-0');
  expect(out.parentElement?.textContent).toContain('You');
});

it('hides cancelled tournaments from the directory but retains their direct links', () => {
  state.tournaments = [{...draw('OldCup'), cancelled:true}, draw('CurrentCup')];
  show();
  expect(screen.queryByText(/Cancelled tournaments/)).toBeNull();
  expect(screen.queryByText('OldCup')).toBeNull();
  expect(screen.getByRole('heading', {name:'Active tournaments 1'})).toBeTruthy();
  cleanup();
  show('/tournaments/OldCup');
  expect(screen.getByRole('heading', {name:'Cancelled'})).toBeTruthy();
});

it('separates scheduled draws and moves them to Active when due without a reload', () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-10T18:00:00Z'));
  state.tournaments = [draw('Today'), draw('Later', '2026-12-10T18:01:00Z')];
  show();
  const section = (name: string) => within(screen.getByRole('heading', {name}).closest('section')!);
  expect(section('Scheduled tournaments 1').getByRole('link', {name:/Later/})).toBeTruthy();
  const scheduled = section('Scheduled tournaments 1').getByRole('link',{name:/Later/});
  expect(scheduled.textContent).toContain('Thursday · 10:01 AM PST');
  expect(within(scheduled).getByLabelText('Dec 10, 2026 · 10:01 AM PST')).toBeTruthy();
  expect(within(scheduled).getByRole('timer').textContent).toContain('00:01:00');
  expect(scheduled.textContent).not.toContain('Dec 1, 2026');
  expect(screen.getByRole('button',{name:'Up next 1 game ready View all'})).toBeTruthy();
  expect(section('Active tournaments 1').queryByRole('link', {name:/Later/})).toBeNull();
  act(() => vi.advanceTimersByTime(60_000));
  expect(screen.getByRole('button',{name:'Up next 2 games ready View all'})).toBeTruthy();
  expect(section('Active tournaments 2').getByRole('link', {name:/Later/})).toBeTruthy();
  expect(screen.getByRole('heading', {name:'Scheduled tournaments 0'})).toBeTruthy();
});
it('shows the future bracket without play controls, then opens them when due', () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-10T18:00:00Z'));
  state.tournaments = [draw('Later', '2026-12-10T18:01:00Z')];
  show('/tournaments/Later');
  expect(screen.queryByText('You')).toBeNull();
  expect(screen.getByRole('timer').textContent).toContain('00:01:00');
  expect(screen.queryByRole('button', {name:/^Start game/})).toBeNull();
  act(() => vi.advanceTimersByTime(60_000));
  expect(screen.getAllByRole('button', {name:'Start game'}).length).toBeGreaterThan(0);
  expect(screen.queryByLabelText('Jump to round')).toBeNull();
  expect(screen.queryByText(/BO1|Best of 1|Game 1/)).toBeNull();
});
it('seeds a future Elo draw by the scheduled season and retains its order through review', async()=>{
  vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-24T19:00:00Z'));
  const extra=['Frank','Aiden','Andrew'].map(name=>({id:name,name,created_at:'',seasonOnePromoted:name==='Aiden'}));
  state.players.push(...extra);
  const random=vi.spyOn(Math,'random').mockReturnValue(0.99);
  try {
    show();
    const click=(name:string)=>fireEvent.click(screen.getByRole('button',{name}));
    click('New');
    const toggle=screen.getByRole('checkbox',{name:'Schedule for later'});
    const seeds=()=>{
      click('Seed order');
      const order=screen.getAllByRole('button',{name:/^Move .* up$/}).map(b=>b.getAttribute('aria-label')!.split(' ')[1]);
      click('Done');
      return order;
    };
    expect(seeds()).toEqual(['Andrew','Josh','Chris','Frank','Aiden']);
    fireEvent.click(toggle);
    fireEvent.input(screen.getByLabelText(/Scheduled start/),{target:{value:'2027-01-02T12:00'}});
    const order=seeds();
    expect(order).toEqual(['Andrew','Josh','Chris','Aiden','Frank']);
    fireEvent.click(toggle);
    expect(seeds()).toEqual(['Andrew','Josh','Chris','Frank','Aiden']);
    fireEvent.click(toggle);
    click('Review draw');
    await act(async()=>{click('Schedule tournament');});
    expect(state.saveTournament.mock.calls[0][0].entries.map((e:{name:string})=>e.name)).toEqual(order);
  } finally {state.players.splice(-extra.length);random.mockRestore();}
});

it('updates an open Elo draft at Pacific midnight and respects manual order across schedule edits',()=>{
  vi.useFakeTimers();vi.setSystemTime(new Date('2027-01-01T07:59:59Z'));
  state.players.push({id:'f',name:'Frank',created_at:''},{id:'aid',name:'Aiden',created_at:'',seasonOnePromoted:true});
  const random=vi.spyOn(Math,'random').mockReturnValue(0.99);
  try {
    show();
    const click=(name:string)=>fireEvent.click(screen.getByRole('button',{name}));
    click('New');
    click('Seed order');
    const order=()=>screen.getAllByRole('button',{name:/^Move .* up$/}).map(b=>b.getAttribute('aria-label')!.split(' ')[1]);
    expect(order()).toEqual(['Josh','Chris','Frank','Aiden']);
    act(()=>vi.advanceTimersByTime(1000));
    expect(order()).toEqual(['Josh','Chris','Aiden','Frank']);
    click('Move Aiden down');
    click('Done');
    vi.setSystemTime(new Date('2026-12-25T19:00:00Z'));
    fireEvent.click(screen.getByRole('checkbox',{name:'Schedule for later'}));
    const date=screen.getByLabelText(/Scheduled start/);
    for(const value of ['2026-12-30T10:00','2027-01-02T10:00'])fireEvent.input(date,{target:{value}});
    click('Seed order');
    expect(order()).toEqual(['Josh','Chris','Frank','Aiden']);
  } finally {state.players.splice(-2);random.mockRestore();}
});

it('preserves the entered local time through review and saves it as UTC', async () => {
  show();
  fireEvent.click(screen.getByRole('button', {name:'New'}));
  fireEvent.click(screen.getByRole('button',{name:/Solos/}));
  fireEvent.click(screen.getByRole('checkbox',{name:'Schedule for later'}));
  fireEvent.input(screen.getByLabelText(/Scheduled start/), {target: {value:'2099-12-15T18:30'}});
  fireEvent.click(screen.getByRole('button', {name:'Review draw'}));
  expect(screen.getByText(/Starts Dec 15, 2099/)).toBeTruthy();
  await act(async () => fireEvent.click(screen.getByRole('button', {name:'Schedule tournament'})));
  expect(state.saveTournament).toHaveBeenCalledWith(expect.objectContaining({ starts_at: new Date('2099-12-15T18:30').toISOString() }));
});

it.each(['', '2026-12-11'])('starts an out player unselected but preserves manual reselection (return %s)', returnDate => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-10T20:00:00Z'));
  state.players[0].availability = { status: 'out', reason: 'Away', returnDate };
  show();
  fireEvent.click(screen.getByRole('button', { name: 'New' }));
  fireEvent.click(screen.getByRole('button',{name:/Solos/}));
  const josh = screen.getByRole('checkbox', { name: 'Josh' }) as HTMLInputElement;
  expect(josh.checked).toBe(false);
  expect(josh.disabled).toBe(false);
  expect((screen.getByRole('checkbox', { name: 'Chris' }) as HTMLInputElement).checked).toBe(true);
  fireEvent.click(josh);
  fireEvent.click(screen.getByRole('button', { name: 'Seed order' }));
  fireEvent.click(screen.getByRole('button', { name: 'Shuffle again' }));
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  expect(josh.checked).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Review draw' }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit settings' }));
  expect((screen.getByRole('checkbox', { name: 'Josh' }) as HTMLInputElement).checked).toBe(true);
});
it('selects a returning player again once the Pacific return date arrives', () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-10T08:00:00Z'));
  state.players[0].availability = { status: 'out', reason: 'Away', returnDate: '2026-12-10' };
  show();
  fireEvent.click(screen.getByRole('button', { name: 'New' }));
  fireEvent.click(screen.getByRole('button',{name:/Solos/}));
  expect((screen.getByRole('checkbox', { name: 'Josh' }) as HTMLInputElement).checked).toBe(true);
});

it('edits a scheduled name and local start together without changing the draw', async () => {
  const t = draw('Later', '2099-12-10T18:30:00Z');
  state.tournaments = [t];
  show('/tournaments/Later');
  fireEvent.click(screen.getByRole('button', {name:/Edit tournament name and start time/}));
  const input = screen.getByLabelText(/Scheduled start/) as HTMLInputElement;
  expect(new Date(input.value).toISOString()).toBe(new Date(t.starts_at!).toISOString());
  fireEvent.change(screen.getByLabelText('Tournament name'), {target:{value:'Friday Cup'}});
  fireEvent.input(input, {target:{value:'2099-12-11T15:45'}});
  await act(async () => fireEvent.click(screen.getByRole('button', {name:'Save changes'})));
  expect(state.saveTournament).toHaveBeenCalledWith({
    ...t, name:'Friday Cup', starts_at:new Date('2099-12-11T15:45').toISOString(),
  });
});

it('rejects a past start and allows explicitly starting now', async () => {
  const t = draw('Later', '2099-12-10T18:30:00Z');
  state.tournaments = [t];
  show('/tournaments/Later');
  fireEvent.click(screen.getByRole('button', {name:/Edit tournament name/}));
  const input = screen.getByLabelText(/Scheduled start/);
  fireEvent.input(input, {target:{value:'2000-01-01T12:00'}});
  fireEvent.click(screen.getByRole('button', {name:'Save changes'}));
  expect(screen.getByRole('alert').textContent).toMatch(/future start/);
  expect(state.saveTournament).not.toHaveBeenCalled();
  fireEvent.input(input, {target:{value:''}});
  await act(async () => fireEvent.click(screen.getByRole('button', {name:'Save and start now'})));
  expect(state.saveTournament).toHaveBeenCalledWith(draw('Later'));
});

it('keeps the pencil rename-only after the scheduled start', () => {
  state.tournaments = [draw('Today', '2000-01-01T12:00:00Z')];
  show('/tournaments/Today');
  fireEvent.click(screen.getByRole('button', {name:'Rename tournament'}));
  expect(screen.queryByLabelText(/Scheduled start/)).toBeNull();
  expect(screen.getByRole('button', {name:'Save name'})).toBeTruthy();
});

it('defaults to the public Elo standings and carries manual roster changes across formats', () => {
  const original=state.players;
  state.players=[...original,{id:'new',name:'Drew',created_at:''},{id:'guest',name:'Frank',created_at:''}];
  try {
    show();
    const click=(name:string)=>fireEvent.click(screen.getByRole('button',{name}));
    const player=(name:string)=>screen.getByRole('checkbox',{name}) as HTMLInputElement;
    click('New');
    expect(player('Josh').checked).toBe(true);
    expect(player('Drew').checked).toBe(false);
    expect(player('Frank').checked).toBe(false);
    expect(screen.queryByText(/handicap/i)).toBeNull();
    fireEvent.click(player('Frank'));
    click('Doubles');
    expect(player('Frank').checked).toBe(true);
    expect(player('Drew').checked).toBe(false);
    expect((screen.getByRole('button',{name:'Pair teams'}) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(player('Drew'));
    click('Pair teams');
    click('Elo balanced');
    click('Edit settings');
    click('Solos');
    expect(player('Drew').checked).toBe(true);
    click('Doubles');
    click('Pair teams');
    expect(document.querySelectorAll('.duo-team')).toHaveLength(2);
  } finally { state.players=original; }
});

it('validates the schedule before review and allows starting now instead',()=>{
  show();
  fireEvent.click(screen.getByRole('button',{name:'New'}));
  const toggle=screen.getByRole('checkbox',{name:'Schedule for later'});
  fireEvent.click(toggle);
  fireEvent.input(screen.getByLabelText(/Scheduled start/),{target:{value:'2020-10-15T18:30'}});
  fireEvent.click(screen.getByRole('button',{name:'Review draw'}));
  expect(screen.getByRole('alert').textContent).toContain('future');
  fireEvent.click(toggle);
  fireEvent.click(screen.getByRole('button',{name:'Review draw'}));
  expect(screen.getByRole('button',{name:'Start tournament'})).toBeTruthy();
});

it('requires complete doubles teams and preserves a manual swap through review', async () => {
  const original=state.players;
  state.players=[...original,{id:'c',name:'Drew',created_at:''},{id:'d',name:'Frank',created_at:''}];
  try {
    show();
    fireEvent.click(screen.getByRole('button',{name:'New'}));
    fireEvent.click(screen.getByRole('button',{name:/Doubles/}));
    fireEvent.click(screen.getByRole('button',{name:'Pair teams'}));
    const review=()=>screen.getByRole('button',{name:'Review draw'}) as HTMLButtonElement;
    expect(review().disabled).toBe(true);
    fireEvent.click(within(screen.getByRole('group',{name:'Pairing'})).getByRole('button',{name:'Random'}));
    expect(review().disabled).toBe(false);
    fireEvent.click(screen.getByRole('button',{name:'Edit settings'}));
    fireEvent.click(screen.getByRole('checkbox',{name:'Josh'}));
    expect((screen.getByRole('button',{name:'Pair teams'}) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox',{name:'Josh'}));
    fireEvent.click(screen.getByRole('button',{name:'Pair teams'}));
    fireEvent.click(screen.getByRole('button',{name:'Elo balanced'}));
    // Team Elo pairs a+c and b+d, including players absent from the public rankings.
    expect([...document.querySelectorAll('.duo-team')].map(el=>el.textContent?.split('· ')[1].split(' combined')[0]).sort()).toEqual(['3100','3100']);
    const chips=()=>document.querySelectorAll<HTMLButtonElement>('.duo-team .duo-chip');
    const names=[chips()[0].textContent,chips()[2].textContent];
    fireEvent.click(chips()[0]);
    fireEvent.click(chips()[2]);
    expect([chips()[0].textContent,chips()[2].textContent]).toEqual(names.reverse());
    fireEvent.click(review());
    await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Start tournament'})));
    expect(state.saveTournament).toHaveBeenCalledWith(expect.objectContaining({doubles:true,pairing:'Manual',seeding:'Random',entries:expect.arrayContaining([expect.objectContaining({members:expect.any(Array)})])}));
  } finally {state.players=original;}
});

it('separates watching from scoring, then keeps the final and standings accessible', () => {
  const t = draw('Winter');
  const time = '2026-12-10T18:00:00Z';
  state.tournaments = [t];
  state.games = [{
    id:'final', rivalry_id:'r', revision:1, started_at:time, ended_at:null,
    tournament:{id:t.id, match:'W1-0', a:'a', b:'b', number:1, start:{a:0,b:0}},
    goals:[{id:'g',actor_side:'a',rung:'goalie',flags:[],elapsed_ms:1000,occurred_at:time}],
  }];
  show('/tournaments/Winter');
  const queue = within(screen.getByRole('heading',{name:'Live now'}).closest('section')!);
  expect(queue.getByRole('link',{name:'Watch'}).getAttribute('href')).toBe('/game/final/watch');
  expect(queue.getByRole('link',{name:'Resume'}).getAttribute('href')).toBe('/game/final');
  expect(screen.queryByRole('button',{name:/^Start game/})).toBeNull();
  cleanup();
  state.games[0].ended_at = '2026-12-10T18:01:00Z';
  show('/tournaments/Winter');
  expect(screen.getByRole('heading',{name:'Josh'})).toBeTruthy();
  expect(screen.getByRole('table',{name:'Final standings'})).toBeTruthy();
  expect(screen.getByRole('link',{name:'Revisit the final'}).getAttribute('href')).toBe('/game/final');
  expect(screen.queryByLabelText('Jump to round')).toBeNull();
  expect(screen.queryByRole('link',{name:'Resume'})).toBeNull();
});

it('keeps round edits through review, resets to Auto and saves only the active draw', async () => {
  show();
  const click = (name: string) => fireEvent.click(screen.getByRole('button', {name}));
  const choice = (group: string, name: string) =>
    within(screen.getByRole('group', {name:group})).getByRole('button', {name});
  click('New');
  fireEvent.keyDown(choice('Best of','1'), {key:'ArrowRight'});
  expect(choice('Best of','3').getAttribute('aria-pressed')).toBe('true');
  expect(document.activeElement).toBe(choice('Best of','3'));
  click('By round');
  fireEvent.click(choice('Final','5'));
  click('Done');
  click('Double');
  click('By round');
  fireEvent.click(choice('Grand final','7'));
  fireEvent.click(choice('Final reset','1'));
  click('Reset all');
  expect(choice('Grand final','Auto').getAttribute('aria-pressed')).toBe('true');
  expect(choice('Final reset','Auto').getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(choice('Grand final','5'));
  fireEvent.click(choice('Final reset','7'));
  fireEvent.click(choice('Final reset','Auto'));
  click('Done');
  click('Review draw');
  expect(screen.getByText(/Grand final BO5/)).toBeTruthy();
  click('Edit settings');
  click('By round · 1');
  expect(choice('Grand final','5').getAttribute('aria-pressed')).toBe('true');
  click('Done');
  click('Review draw');
  await act(async()=>click('Start tournament'));
  expect(state.saveTournament).toHaveBeenCalledWith(expect.objectContaining({
    double:true, best:3, rounds:{'Grand final':5},
  }));
});

it('previews a slide across Random without committing it and cancels a vertical scroll', () => {
  show();
  fireEvent.click(screen.getByRole('button', {name:'New'}));
  const group=screen.getByRole('group', {name:'Seeding'});
  const option=(name:string)=>within(group).getByRole('button',{name});
  group.getBoundingClientRect=()=>new DOMRect(0,0,300,40);
  group.setPointerCapture=option('Elo').setPointerCapture=vi.fn();
  const finger={pointerId:3, isPrimary:true, pointerType:'touch', button:0};
  const random=vi.spyOn(Math,'random');
  try {
    fireEvent.pointerDown(option('Elo'), {...finger,clientX:45});
    fireEvent.pointerMove(group,{...finger,clientX:150});
    expect(option('Random').getAttribute('data-active')).toBe('true');
    expect(option('Elo').getAttribute('aria-pressed')).toBe('true');
    fireEvent.pointerCancel(group,finger);
    expect(option('Elo').getAttribute('data-active')).toBe('true');
    fireEvent.pointerDown(option('Elo'), {...finger,clientX:45});
    fireEvent.pointerMove(group,{...finger,clientX:150});
    fireEvent.pointerUp(group,{...finger,clientX:290});
    expect(option('Manual').getAttribute('aria-pressed')).toBe('true');
    expect(random).not.toHaveBeenCalled();
  } finally { random.mockRestore(); }
});

it('supports cancelled and fast touch drags, arrow moves and manual seed persistence',async()=>{
  show();
  const click = (name:string)=>fireEvent.click(screen.getByRole('button',{name}));
  click('New');
  click('Seed order');
  const rows=()=>screen.getAllByRole('listitem');
  const names=()=>rows().map(r=>r.querySelector('b')!.textContent);
  const before=names();
  const handle=rows()[0].querySelector<HTMLElement>('.cup-handle')!;
  handle.setPointerCapture=vi.fn();
  for(const [i,row] of rows().entries()) row.getBoundingClientRect=()=>new DOMRect(0,i*50,300,50);
  const finger={pointerId:1,isPrimary:true,pointerType:'touch',button:0};
  fireEvent.pointerDown(handle,{...finger,clientY:15});
  fireEvent.pointerMove(handle,{...finger,clientY:83});
  fireEvent.pointerCancel(handle,finger);
  expect(names()).toEqual(before);
  fireEvent.pointerDown(handle,{...finger,clientY:15});
  fireEvent.pointerUp(handle,{...finger,clientY:83});
  expect(names()).toEqual([...before].reverse());
  fireEvent.click(within(rows()[1]).getByRole('button',{name:/ up$/}));
  expect(names()).toEqual(before);
  click('Done');
  expect(within(screen.getByRole('group',{name:'Seeding'})).getByRole('button',{name:'Manual'}).getAttribute('aria-pressed')).toBe('true');
  click('Review draw');
  await act(async()=>click('Start tournament'));
  expect(state.saveTournament).toHaveBeenCalledWith(expect.objectContaining({seeding:'Manual'}));
});

it('shows a countdown only in the last 24 hours, alongside the scheduled time', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-10T17:59:59Z'));
  state.tournaments = [draw('Tomorrow', '2026-12-11T18:00:00Z'), draw('Later', '2026-12-15T18:00:00Z')];
  show();
  expect(screen.queryByRole('timer')).toBeNull();
  act(()=>vi.advanceTimersByTime(1000));
  expect(screen.getByRole('timer').textContent).toContain('24:00:00');
  expect(within(screen.getByRole('link',{name:/Tomorrow/})).getByLabelText('Dec 11, 2026 · 10:00 AM PST')).toBeTruthy();
  act(()=>vi.advanceTimersByTime(1000));
  expect(screen.getByRole('timer').textContent).toContain('23:59:59');
  expect(state.saveTournament).not.toHaveBeenCalled();
});

it('resyncs when the tab returns and unlocks the draw exactly at kickoff', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-10T10:00:00Z'));
  state.tournaments = [draw('Cup','2026-12-10T18:00:00Z')];
  show('/tournaments/Cup');
  expect(screen.getByRole('timer').textContent).toContain('08:00:00');
  vi.setSystemTime(new Date('2026-12-10T17:59:59.500Z'));
  fireEvent(document, new Event('visibilitychange'));
  expect(screen.getByRole('timer').textContent).toContain('00:00:01');
  expect(screen.queryByRole('button',{name:'Start game'})).toBeNull();
  act(()=>vi.advanceTimersByTime(500));
  expect(screen.queryByRole('timer')).toBeNull();
  expect(screen.getAllByRole('button',{name:'Start game'}).length).toBeGreaterThan(0);
});

it('shows only the start date and time before the countdown begins', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-10T18:00:00Z'));
  state.tournaments = [draw('Later', '2026-12-12T18:01:00Z')];
  show('/tournaments/Later');
  expect(screen.getByText(/^Starts /).getAttribute("datetime")).toBe("2026-12-12T18:01:00Z");
  expect(screen.queryByRole('timer')).toBeNull();
  expect(screen.queryByRole('button',{name:'Start game'})).toBeNull();
});

it('shows the waiting opponent only in the relevant Up next matchup', () => {
  const cup = draw('Winter');
  cup.entries.push({...cup.entries[0], id:'c', name:'Drew'});
  state.tournaments = [cup,draw('Summer')];
  show();
  fireEvent.click(screen.getByRole('button',{name:'Up next 2 games ready View all'}));
  const dialog = within(screen.getByRole('dialog',{name:'Tournament matchups'}));
  const hint = dialog.getByText('Winner plays');
  expect(hint.textContent).toBe('Winner plays Josh');
  expect(hint.closest('section')?.querySelector('h3')?.textContent).toBe('Winter');
  expect(dialog.queryByText('Loser plays')).toBeNull();
});

it('lets one teammate sit out from Up next, preserving the seeded pair and marking only their game',async()=>{
  const cup=draw("Pairs");
  const [a,b]=cup.entries;
  const c={...a,id:'c',name:'Andrew'},d={...b,id:'d',name:'Aiden'};
  cup.doubles=true;
  cup.entries=[team(a,b),team(c,d)];
  state.tournaments=[cup];
  state.createTeamRivalry.mockResolvedValueOnce({id:'short',members:{a:[a,b],b:[c]}});
  state.saveGame.mockImplementationOnce(async g=>g);
  show();
  fireEvent.click(screen.getByRole('button',{name:'Up next 1 game ready View all'}));
  fireEvent.click(screen.getByRole('button',{name:/^Start game .*Pairs/}));
  const picker=within(screen.getByRole('dialog',{name:'Game lineup'}));
  expect(picker.getByRole('button',{name:'Start 2v2 game'})).toBeTruthy();
  fireEvent.click(picker.getByRole('button',{name:'Andrew sitting out'}));
  fireEvent.click(picker.getByRole('button',{name:'Aiden sitting out'}));
  expect(picker.getByText(/Andrew covers all four rods/)).toBeTruthy();
  expect(state.createTeamRivalry).not.toHaveBeenCalled();
  fireEvent.click(picker.getByRole('button',{name:'Start 2v1 game'}));
  expect(await screen.findByText('Scoreboard')).toBeTruthy();
  expect(state.createTeamRivalry).toHaveBeenCalledWith(['a','b'],['c']);
  expect(state.saveGame.mock.calls[0][0]).toMatchObject({rivalry_id:'short',tournament:{a:'a+b',b:'c+d',out:'d'}});
  state.games=[state.saveGame.mock.calls[0][0]];
  cleanup();
  show('/tournaments/Pairs');
  expect(within(screen.getByLabelText('Tournament bracket')).getByText('Game 1 · Aiden out')).toBeTruthy();
});

it('lists the champion first in a reversed final, and never invents a forfeit score',()=>{
  state.tournaments=[draw('Cup'),{...draw('Forfeit'),forfeits:{'W1-0':'a'}}];
  state.games=[{id:'g',rivalry_id:'r',revision:1,started_at:'2026-12-10T18:00:00Z',ended_at:'2026-12-10T18:04:00Z',goals:[],
    tournament:{id:'Cup',match:'W1-0',a:'b',b:'a',number:1,start:{a:8,b:10}}}];
  show();
  const cup=screen.getByRole('link',{name:/Cup/});
  expect(cup.textContent).toContain('Josh');
  const colors = (element: Element) => Array.from(element.querySelectorAll('.champion-cup stop[offset=".5"]'), stop => stop.getAttribute('stop-color'));
  const jersey = cup.querySelector('.player-jersey path')!.getAttribute('fill');
  expect(colors(cup)).toEqual([jersey, jersey]);
  expect(cup.textContent).toContain('Final 10–8 vs Chris');
  expect(screen.getByRole('link',{name:/Forfeit/}).textContent).toContain('Final by forfeit · vs Josh');
});

it('splits the championship cup between both winning jerseys on the list and final standings', () => {
  const cup = draw('Pairs');
  const [a, b] = cup.entries;
  const winners = team(a, {...b, id:'c', name:'Andrew'});
  const others = team(b, {...a, id:'d', name:'Max'});
  state.tournaments = [{...cup, doubles:true, entries:[winners, others], forfeits:{'W1-0':others.id}}];
  show();
  const checkCup = () => {
    const colors = Array.from(document.querySelectorAll('.champion-cup stop[offset=".5"]'), stop => stop.getAttribute('stop-color'));
    expect(colors).toEqual(['#4E2A84', '#B31B1B']);
  };
  checkCup();
  fireEvent.click(screen.getByRole('link', {name:/Pairs/}));
  checkCup();
});
