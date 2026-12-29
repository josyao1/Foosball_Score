// @vitest-environment jsdom
import { StrictMode } from 'react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { StoreProvider } from './lib/store';
import { LocalRepository, STORAGE_KEY } from './lib/storage';
import { score } from './lib/stats';
import { defaultLineup } from './lib/participants';
import { selectProfile } from './lib/profile';
import { makeScoutingOverride, scoutingCandidates } from './lib/scouting';
import { GoalDialog } from './components/GoalDialog';
import { ConfirmDialog } from './components/Dialog';
import type { Data, Game, Goal, Rivalry } from './lib/types';

vi.mock('./lib/supabase', () => ({ cloudConfigured: false, createCloudRepository: () => { throw new Error('This flow uses browser-local persistence'); } }));
const rivalry: Rivalry = { id: 'r', player_a: 'Ada', player_b: 'Bea', created_at: '2026-01-01T00:00:00Z' };
const goal: Goal = { id: 'goal', actor_side: 'a', rung: 'attacker', flags: [], elapsed_ms: 1000, occurred_at: '2026-01-01T00:00:01Z' };
const baseGame: Game = { id: 'g', rivalry_id: 'r', started_at: '2026-01-01T00:00:00Z', ended_at: null, revision: 1, goals: [] };
const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as Data;
const seed = (data: Data) => localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
function openApp(path = '/') { return render(<StrictMode><MemoryRouter initialEntries={[path]}><StoreProvider><App/></StoreProvider></MemoryRouter></StrictMode>); }
async function confirm(name: string) { const dialog = await screen.findByRole('dialog'); fireEvent.click(within(dialog).getByRole('button', { name })); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull()); }
beforeEach(() => {
  localStorage.clear();sessionStorage.clear();
  seed({ rivalries: [], games: [] });
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  // Model native open/queued close semantics; no browser automation is involved.
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.open = true; } });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { if (this.open) { this.open = false; queueMicrotask(() => this.dispatchEvent(new Event('close'))); } } });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

it('uses the permanent table layout and preserves attribution and pause state when flipping sides', async () => {
  seed({rivalries:[rivalry], games:[{...baseGame, goals:[goal]}]});
  openApp('/game/g');
  await screen.findByRole('heading', {name:'Live game'});
  expect(screen.queryByRole('tablist', {name:'Scoring layout'})).toBeNull();
  expect(screen.getAllByRole('button', {name:'Full screen'})).toHaveLength(1);
  expect(screen.getAllByRole('group', {name:/scoring rungs/}).map(pad=>pad.getAttribute('aria-label')))
    .toEqual(['White scoring rungs','Black scoring rungs']);
  const beforeFlip = stored().games[0];
  fireEvent.click(screen.getByRole('button', {name:'Flip sides'}));
  const pads = screen.getAllByRole('group', {name:/scoring rungs/});
  expect(pads.map(pad=>pad.getAttribute('aria-label'))).toEqual(['Black scoring rungs','White scoring rungs']);
  expect(within(pads[0]).getAllByRole('button').map(button=>button.getAttribute('aria-label'))).toEqual(
    ['attacker','middle','defender','goalie'].map(rung=>`Ada ${rung} goal`));
  expect(stored().games[0]).toEqual(beforeFlip);
  fireEvent.click(screen.getByRole('button', {name:'Bea defender goal'}));
  await confirm('Add goal for Bea');
  expect(stored().games).toHaveLength(1);
  expect(stored().games[0].goals.at(-1)).toMatchObject({actor_side:'b', rung:'defender'});
  fireEvent.click(screen.getByRole('button', {name:'Pause game'}));
  await screen.findByRole('button', {name:'Resume game'});
  expect((screen.getByRole('button', {name:'Ada attacker goal'}) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', {name:'Flip sides'}));
  expect((screen.getByRole('button', {name:'Ada attacker goal'}) as HTMLButtonElement).disabled).toBe(true);
});

it('puts the selected teammate nearest, preserves manual flips across fullscreen, and resets for another profile', async () => {
  const people=['Josh','Brooks','Andrew','Max'].map(name=>({id:name.toLowerCase(),name,created_at:''}));
  const team={...rivalry,player_a:'Josh and Brooks',player_b:'Andrew and Max',members:{a:people.slice(0,2),b:people.slice(2)}};
  seed({rivalries:[team],games:[{...baseGame,lineup:defaultLineup(team)}]});
  selectProfile('max');
  openApp('/game/g');
  await screen.findByRole('heading',{name:'Live game'});
  const pads=()=>screen.getAllByRole('group',{name:/scoring rungs/}).map(node=>node.getAttribute('aria-label'));
  expect(pads()).toEqual(['Black scoring rungs','White scoring rungs']);
  fireEvent.click(screen.getByRole('button',{name:'Flip sides'}));
  expect(pads()).toEqual(['White scoring rungs','Black scoring rungs']);
  fireEvent.click(screen.getByRole('button',{name:'Full screen'}));
  const modal=screen.getByRole('dialog',{name:'Full screen scoring'});
  expect(within(modal).getByRole('group',{name:'Near side: Josh and Brooks'})).toBeTruthy();
  fireEvent.click(within(modal).getByRole('button',{name:'Flip sides'}));
  expect(within(modal).getByRole('group',{name:'Near side: Andrew and Max'})).toBeTruthy();
  fireEvent.click(within(modal).getByRole('button',{name:'Exit full screen'}));
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  expect(pads()).toEqual(['Black scoring rungs','White scoring rungs']);
  act(()=>selectProfile('josh'));
  expect(pads()).toEqual(['White scoring rungs','Black scoring rungs']);
  act(()=>selectProfile('max'));
  expect(pads()).toEqual(['Black scoring rungs','White scoring rungs']);
  act(()=>selectProfile('someone else'));
  expect(pads()).toEqual(['White scoring rungs','Black scoring rungs']);
  act(()=>selectProfile(null));
  expect(pads()).toEqual(['White scoring rungs','Black scoring rungs']);
});

it('puts a selected solo opponent on the bottom without changing goal attribution',async()=>{
  seed({rivalries:[rivalry],games:[baseGame]});
  selectProfile('bea');
  openApp('/game/g');
  await screen.findByRole('heading',{name:'Live game'});
  const pads=screen.getAllByRole('group',{name:/scoring rungs/});
  expect(pads[1].getAttribute('aria-label')).toBe('White scoring rungs');
  fireEvent.click(within(pads[1]).getByRole('button',{name:'Bea attacker goal'}));
  await confirm('Add goal for Bea');
  expect(stored().games[0].goals[0]).toMatchObject({actor_side:'b',rung:'attacker'});
});

it('keeps each position assignment over its rungs after side flips, color flips and player swaps', async () => {
  const people=['Josh','Brooks','Andrew','Max'].map(name=>({id:name.toLowerCase(),name,created_at:''}));
  const team={...rivalry,player_a:'Josh and Brooks',player_b:'Andrew and Max',members:{a:people.slice(0,2),b:people.slice(2)}};
  seed({rivalries:[team],games:[{...baseGame,lineup:defaultLineup(team),goals:[{...goal,lineup:defaultLineup(team)}]}]});
  openApp('/game/g');
  await screen.findByRole('heading',{name:'Live game'});
  function checkAssignments(expected:string[][]){
    const rows=screen.getAllByRole('region',{name:'Team positions'});
    const pads=screen.getAllByRole('group',{name:/scoring rungs/});
    rows.forEach((row,i)=>{
      const names=[...row.querySelectorAll<HTMLElement>('.position-name')].sort((a,b)=>{
        const column=(node:HTMLElement)=>Number(node.style.gridColumn)+Number(node.className.match(/shift-(-?\d+)/)![1]);
        return column(a)-column(b);
      }).map(node=>node.querySelector('span')!.textContent);
      expect(names).toEqual(expected[i]);
      const buttons=within(pads[i]).getAllByRole('button');
      expect(within(buttons[0]).getByText(expected[i][0])).toBeTruthy();
      expect(within(buttons[3]).getByText(expected[i][1])).toBeTruthy();
      expect([...row.querySelectorAll('.position-lineup small')].map(label=>label.textContent)).toEqual(i===0
        ? ['Middle + attacker','Goalie + defender'] : ['Goalie + defender','Middle + attacker']);
    });
  }
  checkAssignments([['Max','Andrew'],['Josh','Brooks']]);
  fireEvent.click(screen.getByRole('button',{name:'Flip sides'}));
  checkAssignments([['Brooks','Josh'],['Andrew','Max']]);
  fireEvent.click(screen.getByRole('button',{name:'Flip colors'}));
  checkAssignments([['Brooks','Josh'],['Andrew','Max']]);
  fireEvent.click(screen.getByRole('button',{name:'Swap white positions'}));
  await waitFor(()=>expect(stored().games[0].lineup?.a.defense).toBe('brooks'));
  checkAssignments([['Josh','Brooks'],['Andrew','Max']]);
  expect(stored().games[0].goals[0].lineup?.a.defense).toBe('josh');
  fireEvent.click(screen.getByRole('button',{name:'Flip sides'}));
  checkAssignments([['Max','Andrew'],['Brooks','Josh']]);
});

it('replaces the old Backlog editors with backfill and keeps stale links on Trash',async()=>{
  for(const tab of ['scouting','weekly']){
    const view=openApp('/backlog?tab='+tab);
    const nav=within(await screen.findByRole('navigation',{name:'Backlog sections'}));
    expect(nav.getByRole('button',{name:'Trash'}).getAttribute('aria-current')).toBe('page');
    expect(nav.queryByRole('button',{name:/Scouting notes|Weekly feature/})).toBeNull();
    fireEvent.click(nav.getByRole('button',{name:'Backfill game'}));
    await screen.findByRole('heading',{name:'Backfill game'});
    view.unmount();
  }
});

it('clears an ineligible shared pick so restoring old game data cannot revive it',async()=>{
  const ada={id:'ada',name:'Ada',created_at:''},bea={id:'bea',name:'Bea',created_at:''};
  const r={...rivalry,members:{a:[ada],b:[bea]}};
  const first={...baseGame,ended_at:'2026-01-01T00:05:00Z',goals:Array.from({length:10},(_,i)=>({...goal,id:`bank${i}`,flags:['bank' as const]}))};
  const override=makeScoutingOverride('outing',scoutingCandidates([first],[r]).ada);
  seed({players:[{...ada,scouting_override:override,scouting_revision:1},bea],rivalries:[r],games:[first,{...first,id:'second'}]});
  const view=openApp('/players');
  await screen.findByRole('article',{name:'Ada passport'});
  await waitFor(()=>expect(stored().players!.find(p=>p.id==='ada')?.scouting_override).toBeNull());
  expect(stored().players!.find(p=>p.id==='ada')?.scouting_revision).toBe(2);
  view.unmount();
  const data=stored();seed({...data,games:[first]});
  openApp('/players');
  await screen.findByRole('article',{name:'Ada passport'});
  expect(stored().players!.find(p=>p.id==='ada')?.scouting_override).toBeNull();
});

it('creates, resumes, scores, finishes early, corrects, removes, and deletes a rivalry through the app', async () => {
  seed({rivalries:[],games:[],players:[{id:'ada',name:'Ada',created_at:''},{id:'bea',name:'Bea',created_at:''}]});
  openApp();
  fireEvent.click(await screen.findByRole('button', { name: 'New game' }));
  fireEvent.click(await screen.findByRole('button',{name:'1v1'}));
  let dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button',{name:'Select Ada'}));
  fireEvent.click(within(dialog).getByRole('button',{name:'Select Bea'}));
  expect(stored().games).toHaveLength(0);
  expect(stored().rivalries).toHaveLength(0);
  await confirm('Start game');
  await screen.findByRole('heading', { name: 'Live game' });
  expect((screen.getByRole('button', { name: 'Finish game' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(within(screen.getByRole('main')).getByRole('link',{name:'Home'}));
  fireEvent.click(await within(screen.getByRole('main')).findByRole('button',{name:'New game'}));
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button',{name:'Ada vs Bea'}));
  await confirm('Resume game');
  await screen.findByRole('heading', { name: 'Live game' });
  expect(stored().games).toHaveLength(1);

  const start = Date.parse(stored().games[0].started_at);
  const now = vi.spyOn(Date, 'now').mockReturnValue(start + 1234);
  fireEvent.click(screen.getByRole('button', { name: 'Ada attacker goal' }));
  now.mockReturnValue(start + 9000); // Confirmation must not alter the tap timestamp.
  await confirm('Add goal for Ada');
  expect(stored().games[0].goals[0].elapsed_ms).toBe(1234);
  expect(stored().games[0].goals[0].occurred_at).toBe(new Date(start + 1234).toISOString());

  now.mockReturnValue(start + 10000);
  fireEvent.click(screen.getByRole('button', { name: 'Ada goalie goal' }));
  dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: /Dunk/ }));
  fireEvent.click(within(dialog).getByRole('button', { name: /Bank shot/ }));
  fireEvent.click(within(dialog).getByRole('button', { name: /Own goal/ }));
  await confirm('Add goal for Bea');
  expect(stored().games[0].goals[1].flags).toEqual(['own_goal']);

  now.mockReturnValue(start + 15000);
  fireEvent.click(screen.getByRole('button', { name: 'Bea middle goal' }));
  dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: /Dunk/ }));
  fireEvent.click(within(dialog).getByRole('button', { name: /Bank shot/ }));
  await confirm('Add goal for Bea');
  expect(stored().games[0].goals[2].flags).toEqual(['dunk', 'bank']);
  expect(score(stored().games[0].goals)).toEqual({ a: 1, b: 2 });
  fireEvent.click(screen.getByRole('button', { name: 'Finish game' }));
  expect((await screen.findByRole('dialog')).textContent).toContain('early finish');
  await confirm('Save result');
  await screen.findByRole('heading', { name: 'Game result' });
  expect(screen.getByText('Bea wins.')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Goal actions at 0:15' }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit goal at 0:15' }));
  dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Ada' }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Defender' }));
  await confirm('Save correction');
  expect(screen.getByText('Ada wins.')).toBeTruthy();
  expect(stored().games[0].goals.find(g => g.elapsed_ms === 15000)?.rung).toBe('defender');
  fireEvent.click(screen.getByRole('button', { name: 'Goal actions at 0:15' }));
  fireEvent.click(screen.getByRole('button', { name: 'Remove goal at 0:15' }));
  await confirm('Remove goal');
  expect(screen.getByText('Draw.')).toBeTruthy();
  expect(stored().games[0].goals).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Delete game' }));
  await confirm('Delete game');
  expect(stored().games[0].deleted_at).toBeTruthy();
  expect(stored().games[0].goals).toHaveLength(2);
  fireEvent.click(await screen.findByRole('button', { name: 'Delete rivalry' }));
  await confirm('Delete rivalry');
  expect(stored().rivalries[0].deleted_at).toBeTruthy();
  expect((await new LocalRepository(localStorage).load()).games).toEqual([]);
  expect(stored().players).toHaveLength(2);
  expect(await screen.findByRole('heading', { name: 'No rivalries yet' })).toBeTruthy();
});

it('loads a game deep link, undoes only the latest goal, and finishes a tie manually', async () => {
  seed({ rivalries: [rivalry], games: [{ ...baseGame, goals: [goal, { ...goal, id: 'two', actor_side: 'b', elapsed_ms: 2000 }, { ...goal, id: 'three', elapsed_ms: 3000 }] }] });
  openApp('/game/g');
  fireEvent.click(await screen.findByRole('button', { name: 'Undo goal' }));
  await confirm('Undo goal');
  expect(stored().games[0].goals.map(g => g.id)).toEqual(['goal', 'two']);
  fireEvent.click(screen.getByRole('button', { name: 'Finish game' }));
  expect(await screen.findByRole('heading', { name: 'Finish as a draw?' })).toBeTruthy();
  await confirm('Save result');
  expect(await screen.findByText('Draw.')).toBeTruthy();
  expect(stored().games[0].ended_at).not.toBeNull();
});

it('discards an empty live game and recovers from an unknown deep link', async () => {
  seed({ rivalries: [rivalry], games: [baseGame] });
  const view = openApp('/game/g');
  fireEvent.click(await screen.findByRole('button', { name: 'Discard game' }));
  await confirm('Discard game');
  expect(stored().games).toHaveLength(0);
  expect(await screen.findByRole('button', { name: 'Start a game' })).toBeTruthy();
  view.unmount();
  openApp('/game/missing');
  expect(await screen.findByRole('heading', { name: 'Game not found' })).toBeTruthy();
  fireEvent.click(screen.getByRole('link', { name: 'All rivalries' }));
  expect(await screen.findByRole('heading', { name: 'Rivalries' })).toBeTruthy();
});

it('keeps a pending goal save open and freezes its fields until the response arrives', async () => {
  let resolve!: () => void;
  const onClose = vi.fn(), pending = new Promise<void>(r => { resolve = r; });
  render(<GoalDialog goal={goal} rivalry={rivalry} editing onSave={() => pending} onClose={onClose}/>);
  fireEvent.click(screen.getByRole('button', { name: 'Save correction' }));
  const dialog = screen.getByRole('dialog');
  expect((within(dialog).getByRole('button', { name: 'Close dialog' }) as HTMLButtonElement).disabled).toBe(true);
  expect((within(dialog).getByRole('button', { name: 'Attacker' }) as HTMLButtonElement).disabled).toBe(true);
  expect((within(dialog).getByRole('button', { name: /Own goal/ }) as HTMLButtonElement).disabled).toBe(true);
  const cancel = new Event('cancel', { cancelable: true });
  fireEvent(dialog, cancel);
  expect(cancel.defaultPrevented).toBe(true);
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => resolve());
  expect(onClose).toHaveBeenCalledOnce();
});

it('keeps a pending destructive confirmation open', async () => {
  let resolve!: () => void;
  const pending = new Promise<void>(r => { resolve = r; });
  render(<ConfirmDialog title="Delete?" description="Remove this game" confirm="Delete" onConfirm={() => pending} onClose={() => {}}/>);
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  expect((screen.getByRole('button', { name: 'Close dialog' }) as HTMLButtonElement).disabled).toBe(true);
  const cancel = new Event('cancel', { cancelable: true });
  fireEvent(screen.getByRole('dialog'), cancel);
  expect(cancel.defaultPrevented).toBe(true);
  await act(async () => resolve());
});

it('keeps rivalry creation open and its names fixed while saving', async () => {
  let resolve!: () => void;
  const original = LocalRepository.prototype.createTeamRivalry;
  vi.spyOn(LocalRepository.prototype, 'createTeamRivalry').mockImplementation(async function(this:LocalRepository,a,b) {
    await new Promise<void>(done => { resolve=done; });
    return original.call(this,a,b);
  });
  seed({rivalries:[],games:[],players:[{id:'ada',name:'Ada',created_at:''},{id:'bea',name:'Bea',created_at:''}]});
  openApp();
  fireEvent.click(await screen.findByRole('button', { name: 'New game' }));
  fireEvent.click(await screen.findByRole('button',{name:'1v1'}));
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button',{name:'Select Ada'}));
  fireEvent.click(within(dialog).getByRole('button',{name:'Select Bea'}));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Start game' }));
  expect((within(dialog).getByRole('button', { name: 'Close dialog' }) as HTMLButtonElement).disabled).toBe(true);
  expect(within(dialog).getAllByRole('button').every(el=>(el as HTMLButtonElement).disabled)).toBe(true);
  await act(async () => resolve());
  expect(await screen.findByRole('heading', { name: 'Live game' })).toBeTruthy();
});

it('prompts at win by two, skips 10–9, and keeps scoring live when asked', async () => {
  const goals: Goal[] = Array.from({ length: 18 }, (_, index) => ({ ...goal, id: `goal-${index}`, actor_side: index % 2 ? 'b' : 'a', elapsed_ms: (index + 1) * 1000, occurred_at: new Date(Date.parse(baseGame.started_at) + (index + 1) * 1000).toISOString() }));
  seed({ rivalries: [rivalry], games: [{ ...baseGame, goals }] });
  openApp('/game/g');
  const firstGoal = await screen.findByRole('button', { name: 'Ada attacker goal' });
  // The table mounts before the initial repository refresh has finished.
  await waitFor(() => expect((firstGoal as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(firstGoal);
  await confirm('Add goal for Ada');
  expect(score(stored().games[0].goals)).toEqual({ a: 10, b: 9 });
  expect(screen.queryByText(/has the winning score/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Ada attacker goal' }));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Add goal for Ada' }));
  const winning = await screen.findByRole('dialog', {name:'Winning score'});
  fireEvent.click(within(winning).getByRole('button', {name:'Keep playing'}));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.getByText(/Ada has the winning score/)).toBeTruthy();
  expect(stored().games[0].ended_at).toBeNull();
  expect(screen.getByRole('button', { name: 'Ada attacker goal' })).toBeTruthy();
});

it('rejects an old edit after another tab changes that goal', async () => {
  seed({ rivalries: [rivalry], games: [{ ...baseGame, goals: [goal] }] });
  openApp('/game/g');
  fireEvent.click(await screen.findByRole('button', { name: 'Goal actions at 0:01' }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit goal at 0:01' }));
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Middle' }));
  const latest = stored();
  latest.games[0].revision++;
  latest.games[0].goals[0].rung = 'defender';
  seed(latest);
  await act(async () => window.dispatchEvent(new Event('storage')));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save correction' }));
  expect((await within(dialog).findByRole('alert')).textContent).toContain('changed while this dialog was open');
  expect(stored().games[0].goals[0].rung).toBe('defender');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Close dialog' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('returns to format choice and starts a different format with a fresh lineup',async()=>{
 seed({rivalries:[],games:[],players:['Ada','Bea','Cy','Dee'].map(name=>({id:name,name,created_at:''}))});
 openApp();fireEvent.click(await screen.findByRole('button',{name:'New game'}));
 expect(screen.queryByRole('button',{name:'Select Ada'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'1v1'}));
 fireEvent.click(screen.getByRole('button',{name:'Select Ada'}));
 fireEvent.click(screen.getByRole('button',{name:'Back to game formats'}));
 fireEvent.click(screen.getByRole('button',{name:'2v2'}));
 const picker=within(screen.getByRole('dialog'));
 expect(picker.getByRole('button',{name:'Select Ada'}).getAttribute('aria-pressed')).toBe('false');
 for(const name of ['Ada','Bea','Cy'])fireEvent.click(picker.getByRole('button',{name:`Select ${name}`}));
 expect((picker.getByRole('button',{name:'Start game'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.click(picker.getByRole('button',{name:'Select Dee'}));
 await confirm('Start game');
 expect(stored().rivalries[0]).toMatchObject({player_a:'Ada and Bea',player_b:'Cy and Dee'});
});

it('preselects the current player but lets the scorer remove and reselect them',async()=>{
 localStorage.setItem('tabletalk.profile.v1','ada');
 seed({rivalries:[],games:[],players:[{id:'ada',name:'Ada',created_at:''},{id:'bea',name:'Bea',created_at:''}]});
 openApp();fireEvent.click(await screen.findByRole('button',{name:'New game'}));
  fireEvent.click(await screen.findByRole('button',{name:'1v1'}));
 const dialog=within(await screen.findByRole('dialog'));
 expect(dialog.getByRole('button',{name:'Select Ada'}).getAttribute('aria-pressed')).toBe('true');
 fireEvent.click(dialog.getByRole('button',{name:'Remove Ada from Black'}));
 expect(dialog.getByRole('button',{name:'Select Ada'}).getAttribute('aria-pressed')).toBe('false');
 expect(dialog.getByRole('button',{name:'Select Bea'}).getAttribute('aria-pressed')).toBe('false');
 fireEvent.click(dialog.getByRole('button',{name:'Select Ada'}));
 fireEvent.click(dialog.getByRole('button',{name:'Select Bea'}));
 expect(dialog.getByRole('button',{name:'Remove Bea from White'})).toBeTruthy();
 await confirm('Start game');
 expect(stored().rivalries[0]).toMatchObject({player_a:'Ada',player_b:'Bea'});
});

it('prevents selecting the same player on both sides', async () => {
  seed({rivalries:[],games:[],players:[{id:'ada',name:'Ada',created_at:''},{id:'bea',name:'Bea',created_at:''}]});
  openApp();fireEvent.click(await screen.findByRole('button',{name:'New game'}));
  fireEvent.click(await screen.findByRole('button',{name:'1v1'}));
  const dialog=await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button',{name:'Select Ada'}));
  expect(within(dialog).getByRole('button',{name:'Select Ada'}).getAttribute('aria-pressed')).toBe('true');
  expect(within(dialog).queryByRole('button',{name:'Remove Ada from White'})).toBeNull();
  expect((within(dialog).getByRole('button',{name:'Start game'}) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(within(dialog).getByRole('button',{name:'Select Bea'}));
  await confirm('Start game');expect(stored().rivalries).toHaveLength(1);
});

it('recovers from unreadable local data through the visible reset control', async () => {
  localStorage.setItem(STORAGE_KEY, '{broken');
  openApp('/game/g');
  expect((await screen.findByText('Having trouble refreshing')).closest('[role="status"]')?.textContent).toContain('Browser data could not be read');
  fireEvent.click(screen.getByRole('button', { name: 'Start fresh' }));
  await confirm('Clear demo data');
  expect(stored()).toEqual({ rivalries: [], games: [] });
  fireEvent.click(screen.getByRole('link', { name: 'All rivalries' }));
  expect(await screen.findByRole('heading', { name: 'No rivalries yet' })).toBeTruthy();
});

it('automatically commits a tapped regular goal through the real store and keeps its tap time', async () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date('2026-01-01T00:00:01.234Z'));
    seed({ rivalries: [rivalry], games: [baseGame] });
    openApp('/game/g');
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'Ada goalie goal' }));
    expect(screen.getByText('Regular goal saves in 3…')).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(screen.queryByRole('dialog')).toBeNull();
    const saved = stored().games[0];
    expect(saved.goals).toHaveLength(1);
    expect(saved.goals[0]).toMatchObject({ actor_side: 'a', rung: 'goalie', flags: [], elapsed_ms: 1234, occurred_at: '2026-01-01T00:00:01.234Z' });
    expect(score(saved.goals)).toEqual({ a: 1, b: 0 });
    expect(saved.revision).toBe(2);
  } finally { vi.useRealTimers(); }
});

function scoredGame(a:number,b:number):Game {
 const sides:Goal['actor_side'][]=[...Array<Goal['actor_side']>(a).fill('a'),...Array<Goal['actor_side']>(b).fill('b')];
 return {...baseGame,goals:sides.map((side,i)=>({...goal,id:`scored-${i}`,actor_side:side,elapsed_ms:(i+1)*1000,occurred_at:new Date(Date.parse(baseGame.started_at)+(i+1)*1000).toISOString()}))};
}
async function winningPopup(){return screen.findByRole('dialog',{name:'Winning score'})}
it.each(['Finish game','Finish & rematch'])('can skip Slack for one game via %s', async action=>{
 const save=vi.spyOn(LocalRepository.prototype,'saveGame');
 seed({rivalries:[rivalry],games:[scoredGame(10,8)]});
 openApp('/game/g');
 const dialog=await winningPopup();
 const checkbox=within(dialog).getByRole('checkbox',{name:'Send score to Slack'}) as HTMLInputElement;
 expect(checkbox.checked).toBe(true);
 fireEvent.click(checkbox);
 fireEvent.click(within(dialog).getByRole('button',{name:action}));
 await waitFor(()=>expect(stored().games.find(g=>g.id==='g')?.ended_at).not.toBeNull());
 expect(save).toHaveBeenCalledWith(expect.objectContaining({id:'g',ended_at:expect.any(String)}),{notifySlack:false});
 if(action==='Finish & rematch') {
  await waitFor(()=>expect(stored().games).toHaveLength(2));
  const next=stored().games.find(g=>g.id!=='g')!;
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  seed({...stored(),games:stored().games.map(g=>g.id===next.id?{...scoredGame(10,8),id:next.id,started_at:next.started_at}:g)});
  await act(async()=>window.dispatchEvent(new Event('storage')));
  expect((within(await winningPopup()).getByRole('checkbox',{name:'Send score to Slack'}) as HTMLInputElement).checked).toBe(true);
 }
});
it('retains the Slack choice when keeping play going and finishing early',async()=>{
 const save=vi.spyOn(LocalRepository.prototype,'saveGame');
 seed({rivalries:[rivalry],games:[scoredGame(10,8)]});
 openApp('/game/g');
 const popup=await winningPopup();
 fireEvent.click(within(popup).getByRole('checkbox',{name:'Send score to Slack'}));
 fireEvent.click(within(popup).getByRole('button',{name:'Keep playing'}));
 await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
 fireEvent.click(screen.getByRole('button',{name:'Finish game'}));
 const dialog=await screen.findByRole('dialog',{name:'Finish game?'});
 expect((within(dialog).getByRole('checkbox',{name:'Send score to Slack'}) as HTMLInputElement).checked).toBe(false);
 fireEvent.click(within(dialog).getByRole('button',{name:'Save result'}));
 await screen.findByRole('heading',{name:'Game result'});
 expect(save).toHaveBeenCalledWith(expect.objectContaining({id:'g',ended_at:expect.any(String)}),{notifySlack:false});
});
it('retains an unchecked Slack choice when the scorer page is reopened',async()=>{
 seed({rivalries:[rivalry],games:[scoredGame(10,8)]});
 const view=openApp('/game/g');
 fireEvent.click(within(await winningPopup()).getByRole('checkbox',{name:'Send score to Slack'}));
 view.unmount();openApp('/game/g');
 expect((within(await winningPopup()).getByRole('checkbox',{name:'Send score to Slack'}) as HTMLInputElement).checked).toBe(false);
});

it('auto-finishes an untouched winning popup after one minute through the real store',async()=>{
 vi.useFakeTimers();
 try {
  vi.setSystemTime(new Date('2026-01-01T00:01:00Z'));
  seed({rivalries:[rivalry],games:[scoredGame(10,8)]});
  openApp('/game/g');await act(async()=>{});
  const dialog=screen.getByRole('dialog',{name:'Winning score'});
  expect(within(dialog).getByText('Auto-finishing in 60s if the score stays final.')).toBeTruthy();
  await act(async()=>{await vi.advanceTimersByTimeAsync(59000)});
  expect(stored().games[0].ended_at).toBeNull();
  await act(async()=>{await vi.advanceTimersByTimeAsync(1000)});
  expect(stored().games[0].ended_at).not.toBeNull();
  expect(screen.getByRole('heading',{name:'Game result'})).toBeTruthy();
  expect(screen.queryByRole('dialog',{name:'Winning score'})).toBeNull();
 } finally {vi.useRealTimers()}
});

it('opens the winning popup after a regular goal auto-saves, and undo restores the previous score', async()=>{
 vi.useFakeTimers();
 try {
  vi.setSystemTime(new Date('2026-01-01T00:01:00Z'));
  seed({rivalries:[rivalry],games:[scoredGame(9,8)]});
  openApp('/game/g');
  await act(async()=>{});
  fireEvent.click(screen.getByRole('button',{name:'Ada attacker goal'}));
  await act(async()=>{await vi.advanceTimersByTimeAsync(3000)});
  const dialog=screen.getByRole('dialog',{name:'Winning score'});
  expect(score(stored().games[0].goals)).toEqual({a:10,b:8});
  fireEvent.click(within(dialog).getByRole('button',{name:'Undo goal'}));
  await act(async()=>{});
  expect(score(stored().games[0].goals)).toEqual({a:9,b:8});
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(stored().games[0].ended_at).toBeNull();
 } finally {vi.useRealTimers()}
});
it('finishes directly from the winning popup without a second confirmation', async()=>{
 seed({rivalries:[rivalry],games:[scoredGame(10,8)]});
 openApp('/game/g');
 fireEvent.click(within(await winningPopup()).getByRole('button',{name:'Finish game'}));
 await screen.findByRole('heading',{name:'Game result'});
 await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
 expect(stored().games).toHaveLength(1);
 expect(stored().games[0].ended_at).not.toBeNull();
 expect(score(stored().games[0].goals)).toEqual({a:10,b:8});
});
it('keeps a winning game live across polling and reopens after the next goal', async()=>{
 seed({rivalries:[rivalry],games:[scoredGame(10,8)]});
 openApp('/game/g');
 fireEvent.click(within(await winningPopup()).getByRole('button',{name:'Keep playing'}));
 await act(async()=>window.dispatchEvent(new Event('storage')));
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(stored().games[0].ended_at).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Ada goalie goal'}));
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'Add goal for Ada'}));
 expect(await winningPopup()).toBeTruthy();
 expect(score(stored().games[0].goals)).toEqual({a:11,b:8});
});
it('credits an own goal to the opponent before opening the winning popup', async()=>{
 seed({rivalries:[rivalry],games:[scoredGame(8,9)]});
 openApp('/game/g');
 const rung = await screen.findByRole('button',{name:'Ada goalie goal'});
 await waitFor(() => expect((rung as HTMLButtonElement).disabled).toBe(false));
 fireEvent.click(rung);
 const dialog=screen.getByRole('dialog');
 fireEvent.click(within(dialog).getByRole('button',{name:/Own goal/}));
 fireEvent.click(within(dialog).getByRole('button',{name:'Add goal for Bea'}));
 expect((await winningPopup()).textContent).toContain('Bea has the winning score');
 expect(score(stored().games[0].goals)).toEqual({a:8,b:10});
});
it('saves the result and immediately opens one fresh rematch', async()=>{
 seed({rivalries:[rivalry],games:[scoredGame(10,8)]});
 openApp('/game/g');
 fireEvent.click(within(await winningPopup()).getByRole('button',{name:'Finish & rematch'}));
 await waitFor(()=>expect(stored().games).toHaveLength(2));
 // Inspect the short-lived reset animation before the slower full-page role queries.
 await waitFor(()=>expect(Array.from(document.querySelectorAll('.gs-rematch-old')).map(node=>node.textContent)).toEqual(['10','8']));
 expect(Array.from(document.querySelectorAll('.gs-rematch-new')).map(node=>node.textContent)).toEqual(['0','0']);
 await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
 expect(await screen.findByRole('heading',{name:'Live game'})).toBeTruthy();
 expect(screen.getAllByRole('button',{name:'Full screen'})).toHaveLength(1);
 const old=stored().games.find(g=>g.id==='g')!,next=stored().games.find(g=>g.id!=='g')!;
 expect(old.ended_at).not.toBeNull();
 expect(old.goals).toHaveLength(18);
 expect(next).toMatchObject({rivalry_id:'r',ended_at:null,revision:1,goals:[]});
 expect(Date.parse(next.started_at)).toBeGreaterThanOrEqual(Date.parse(old.ended_at!));
 expect((screen.getByRole('button',{name:'Ada attacker goal'}) as HTMLButtonElement).disabled).toBe(false);
 expect((screen.getByRole('button',{name:'Finish game'}) as HTMLButtonElement).disabled).toBe(true);
});
it('preserves the saved result when rematch creation fails and retries without finishing twice', async()=>{
 seed({rivalries:[rivalry],games:[scoredGame(10,8)]});
 const original=LocalRepository.prototype.saveGame;
 let failed=false;
 vi.spyOn(LocalRepository.prototype,'saveGame').mockImplementation(function(this:LocalRepository,g:Game){
  if(g.id!=='g'&&!failed){failed=true;return Promise.reject(new Error('Connection interrupted'))}
  return original.call(this,g);
 });
 openApp('/game/g');
 fireEvent.click(within(await winningPopup()).getByRole('button',{name:'Finish & rematch'}));
 const dialog=await screen.findByRole('dialog',{name:'Game saved'});
 expect((await within(dialog).findByRole('alert')).textContent).toContain('Connection interrupted');
 expect(stored().games).toHaveLength(1);
 expect(stored().games[0]).toMatchObject({revision:2});
 expect(stored().games[0].ended_at).not.toBeNull();
 fireEvent.click(within(dialog).getByRole('button',{name:'Start rematch'}));
 await waitFor(()=>expect(stored().games).toHaveLength(2));
 expect(stored().games.find(g=>g.id==='g')!.revision).toBe(2);
 await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
});
it('blocks stale winning-score choices after another device changes the score', async()=>{
 seed({rivalries:[rivalry],games:[scoredGame(10,8)]});
 openApp('/game/g');
 const dialog=await winningPopup();
 const latest=stored();latest.games[0].revision++;latest.games[0].goals.pop();seed(latest);
 await act(async()=>window.dispatchEvent(new Event('storage')));
 expect((within(dialog).getByRole('button',{name:'Finish game'}) as HTMLButtonElement).disabled).toBe(true);
 expect((within(dialog).getByRole('button',{name:'Undo goal'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.click(within(dialog).getByRole('button',{name:'Review score'}));
 expect(await winningPopup()).toBeTruthy();
 expect(stored().games[0].ended_at).toBeNull();
});
it('keeps all winning choices locked while saving and ignores a second rematch tap', async()=>{
 seed({rivalries:[rivalry],games:[scoredGame(10,8)]});
 const original=LocalRepository.prototype.saveGame;
 let resolve!:()=>void;
 const waiting=new Promise<void>(r=>{resolve=r});
 vi.spyOn(LocalRepository.prototype,'saveGame').mockImplementation(async function(this:LocalRepository,g:Game){
  if(g.id==='g'&&g.ended_at)await waiting;
  return original.call(this,g);
 });
 openApp('/game/g');
 const dialog=await winningPopup(),button=within(dialog).getByRole('button',{name:'Finish & rematch'});
 fireEvent.click(button);fireEvent.click(button);
 expect(within(dialog).getAllByRole('button').every(b=>(b as HTMLButtonElement).disabled)).toBe(true);
 const cancel=new Event('cancel',{cancelable:true});fireEvent(dialog,cancel);expect(cancel.defaultPrevented).toBe(true);
 expect(stored().games).toHaveLength(1);
 await act(async()=>resolve());
 await waitFor(()=>expect(stored().games).toHaveLength(2));
 expect(stored().games.filter(g=>!g.ended_at)).toHaveLength(1);
 await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
});
it('does not start a rematch if saving the result fails', async()=>{
 seed({rivalries:[rivalry],games:[scoredGame(10,8)]});
 const saving=vi.spyOn(LocalRepository.prototype,'saveGame').mockRejectedValue(new Error('Unable to save result'));
 openApp('/game/g');
 const dialog=await winningPopup();
 fireEvent.click(within(dialog).getByRole('button',{name:'Finish & rematch'}));
 expect((await within(dialog).findByRole('alert')).textContent).toContain('Unable to save result');
 expect(saving).toHaveBeenCalledOnce();
 expect(stored().games).toHaveLength(1);
 expect(stored().games[0].ended_at).toBeNull();
 expect((within(dialog).getByRole('button',{name:'Keep playing'}) as HTMLButtonElement).disabled).toBe(false);
});
it('resumes the existing rematch after a create response is lost instead of duplicating it', async()=>{
 seed({rivalries:[rivalry],games:[scoredGame(10,8)]});
 const original=LocalRepository.prototype.saveGame;
 let lost=false;
 vi.spyOn(LocalRepository.prototype,'saveGame').mockImplementation(async function(this:LocalRepository,g:Game){
  const result=await original.call(this,g);
  if(g.id!=='g'&&!lost){lost=true;throw new Error('Response lost')}
  return result;
 });
 openApp('/game/g');
 fireEvent.click(within(await winningPopup()).getByRole('button',{name:'Finish & rematch'}));
 const dialog=await screen.findByRole('dialog',{name:'Game saved'});
 await within(dialog).findByRole('alert');
 expect(stored().games).toHaveLength(2);
 fireEvent.click(within(dialog).getByRole('button',{name:'Start rematch'}));
 await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
 expect(stored().games).toHaveLength(2);
 expect(screen.getByRole('heading',{name:'Live game'})).toBeTruthy();
});

function HistoryBackControl(){const navigate=useNavigate();return <button onClick={()=>navigate(-1)}>Browser back</button>}
it('does not create a rematch or pull the user back after leaving during a pending finish', async()=>{
 seed({rivalries:[rivalry],games:[scoredGame(10,8)]});
 const original=LocalRepository.prototype.saveGame;
 let resolve!:()=>void;
 const waiting=new Promise<void>(r=>{resolve=r});
 vi.spyOn(LocalRepository.prototype,'saveGame').mockImplementation(async function(this:LocalRepository,g:Game){
  if(g.id==='g'&&g.ended_at)await waiting;
  return original.call(this,g);
 });
 render(<StrictMode><MemoryRouter initialEntries={['/','/game/g']}><StoreProvider><App/><HistoryBackControl/></StoreProvider></MemoryRouter></StrictMode>);
 fireEvent.click(within(await winningPopup()).getByRole('button',{name:'Finish & rematch'}));
 // Simulate a browser history action, which is available outside the modal.
 fireEvent.click(screen.getByRole('button',{name:'Browser back'}));
 await screen.findByRole('heading',{name:'Home'});
 await act(async()=>resolve());
 expect(screen.getByRole('heading',{name:'Home'})).toBeTruthy();
 expect(stored().games).toHaveLength(1);
 expect(stored().games[0].ended_at).not.toBeNull();
});

it('creates a permanent player from the Players tab before any rivalry',async()=>{
 openApp('/players');fireEvent.click(await screen.findByRole('button',{name:'New player'}));
 fireEvent.change(screen.getByRole('textbox',{name:'Player name'}),{target:{value:'Josh'}});
 await confirm('Create player');
 expect(await screen.findByRole('article',{name:'Josh passport'})).toBeTruthy();
 expect(stored().rivalries).toHaveLength(0);expect(stored().players?.[0].name).toBe('Josh');
 fireEvent.click(screen.getByRole('button',{name:'Select profile'}));
 expect(within(screen.getByRole('dialog')).getByRole('button',{name:'Josh'})).toBeTruthy();
});

it('records team goals against individual positions and preserves attribution after swapping and corrections',async()=>{
 seed({rivalries:[{...rivalry,player_a:'Josh and Brooks',player_b:'Andrew'}],games:[baseGame]});
 openApp('/game/g');
 await screen.findByRole('heading',{name:'Live game'});
 expect((screen.getByRole('button',{name:'Josh and Brooks goalie goal'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'Use these positions'}));
 await waitFor(()=>expect((screen.getByRole('button',{name:'Josh and Brooks goalie goal'}) as HTMLButtonElement).disabled).toBe(false));
 fireEvent.click(screen.getByRole('button',{name:'Josh and Brooks goalie goal'}));
 fireEvent.click(within(screen.getByRole('dialog',{name:'Add goal'})).getByRole('button',{name:'Add goal for Josh and Brooks'}));
 await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Add goal'})).toBeNull());
 const josh=stored().players!.find(p=>p.name.toLowerCase()==='josh')!.id;
 expect(stored().games[0].goals[0].lineup?.a.defense).toBe(josh);
 fireEvent.click(screen.getByRole('button',{name:'Swap black positions'}));
 await waitFor(()=>expect(stored().games[0].lineup?.a.attack).toBe(josh));
 fireEvent.click(screen.getByRole('button',{name:'Josh and Brooks attacker goal'}));
 fireEvent.click(within(screen.getByRole('dialog',{name:'Add goal'})).getByRole('button',{name:'Add goal for Josh and Brooks'}));
 await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Add goal'})).toBeNull());
 expect(stored().games[0].goals[1].lineup?.a.attack).toBe(josh);
 expect(stored().games[0].goals[0].lineup?.a.defense).toBe(josh);
});

it('adds a player inside rivalry creation without losing selected sides or leaving the popup',async()=>{
 seed({rivalries:[],games:[],players:[{id:'ada',name:'Ada',created_at:''},{id:'bea',name:'Bea',created_at:''}]});
 openApp();fireEvent.click(await screen.findByRole('button',{name:'New game'}));
  fireEvent.click(await screen.findByRole('button',{name:'1v1'}));
 const dialog=await screen.findByRole('dialog');
 fireEvent.click(within(dialog).getByRole('button',{name:'Select Ada'}));
 fireEvent.click(within(dialog).getByRole('button',{name:'Add player'}));
 fireEvent.change(within(dialog).getByRole('textbox',{name:'Player name'}),{target:{value:'Cy'}});
 fireEvent.click(within(dialog).getByRole('button',{name:'Save player'}));
 await waitFor(()=>expect(within(dialog).queryByRole('textbox')).toBeNull());
 expect(within(dialog).getByRole('button',{name:'Select Ada'}).getAttribute('aria-pressed')).toBe('true');
 expect(stored().rivalries).toHaveLength(0);
 fireEvent.click(within(dialog).getByRole('button',{name:'Select Cy'}));
 await confirm('Start game');
 expect(stored().rivalries[0]).toMatchObject({player_a:'Ada',player_b:'Cy'});
});

it.each([false, true])('opens a reversed team rivalry directly (created concurrently: %s)', async concurrent => {
  const players = ['Ada','Bea','Cy'].map(name => ({id:name, name, created_at:''}));
  const existing: Rivalry = {...rivalry, player_a:'Ada and Bea', player_b:'Cy',
    members:{a:[players[0],players[1]], b:[players[2]]}};
  seed({players, rivalries:concurrent ? [] : [existing], games:[]});
  const create=vi.spyOn(LocalRepository.prototype,'createTeamRivalry');
  openApp();
  fireEvent.click(await screen.findByRole('button',{name:'New game'}));
  fireEvent.click(await screen.findByRole('button',{name:'1v2'}));
  const picker = within(await screen.findByRole('dialog',{name:'New game'}));
  fireEvent.click(picker.getByRole('button',{name:'Select Cy'}));
  fireEvent.click(picker.getByRole('button',{name:'Select Bea'}));
  fireEvent.click(picker.getByRole('button',{name:'Select Ada'}));
  const swap = picker.getByRole('button',{name:'Swap Black and White'});
  fireEvent.click(swap);
  expect(picker.getByText('2v1')).toBeTruthy();
  expect(picker.getByRole('button',{name:'Remove Cy from White'})).toBeTruthy();
  expect(picker.getByRole('button',{name:'Remove Bea from Black'})).toBeTruthy();
  expect(picker.getByRole('button',{name:'Remove Ada from Black'})).toBeTruthy();
  fireEvent.click(swap);
  if (concurrent) seed({players, rivalries:[existing], games:[]});
  else {
    expect(picker.queryByText('Rivalry found')).toBeNull();
    expect(picker.queryByText('New matchup')).toBeNull();
    fireEvent.click(picker.getByRole('button',{name:'Select Ada'}));
    expect((picker.getByRole('button',{name:'Start game'}) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(picker.getByRole('button',{name:'Select Ada'}));
  }
  fireEvent.click(picker.getByRole('button',{name:'Start game'}));
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  await screen.findByRole('heading',{name:'Live game'});
  expect(stored().games[0].lineup).toMatchObject({black_side:'b',a:{defense:'Bea',attack:'Ada'},b:{defense:'Cy',attack:'Cy'}});
  expect(within(screen.getByRole('group',{name:'Black scoring rungs'})).getByRole('button',{name:'Cy attacker goal'})).toBeTruthy();
  expect(create).toHaveBeenCalledTimes(concurrent ? 1 : 0);
  expect(stored().rivalries).toEqual([existing]);
  expect(screen.queryByRole('alert')).toBeNull();
});

it('keeps repeat achievements and the removed highlight pills out of the result', async () => {
  const blanked = scoredGame(10,0);
  const matches = [1,2,3].map(n=>({...blanked,id:'match'+n,ended_at:`2026-01-01T00:0${n}:00Z`}));
  seed({rivalries:[rivalry],games:matches});
  openApp('/game/match2');
  await screen.findByRole('heading',{name:'Game result'});
  expect(screen.queryByRole('region',{name:'Achievements earned this game'})).toBeNull();
  expect(screen.queryByRole('button',{name:/Ada: Perfect paper. Achievement details/})).toBeNull();
  expect(screen.getByRole('button',{name:'Share ticket'}).closest('.game-heading-actions')).toBeTruthy();
  const shortcuts=within(screen.getByRole('navigation',{name:'Game shortcuts'}));
  expect(shortcuts.getByRole('link',{name:'Rivalry'}).getAttribute('href')).toBe('/rivalry/r');
  expect(shortcuts.queryByRole('link',{name:'Tournament'})).toBeNull();
  expect(shortcuts.queryByRole('link',{name:/Comments/})).toBeNull();
  fireEvent.click(shortcuts.getByRole('button',{name:'Play again'}));
  expect(await screen.findByRole('dialog',{name:'New game'})).toBeTruthy();
});

it('stamps a first achievement on the live game’s saved result ticket', async () => {
  seed({rivalries:[rivalry],games:[scoredGame(10,0)]});
  openApp('/game/g');
  fireEvent.click(within(await winningPopup()).getByRole('button',{name:'Finish game'}));
  const earns = await screen.findByRole('region',{name:'Achievements earned this game'});
  expect(earns.classList.contains('ticket-earns-new')).toBe(true);
  const first = within(earns).getByText('Perfect paper').closest('li')!;
  expect(first.classList.contains('first-earn')).toBe(true);
  expect(within(first).queryByText(/×/)).toBeNull();
});

it('scores through the mirrored table controls and keeps the game score visible during confirmation', async () => {
  seed({rivalries: [rivalry], games: [{...baseGame, goals: [goal]}]});
  openApp('/game/g');
  fireEvent.click(await screen.findByRole('button', {name: 'Full screen'}));
  const table = within(await screen.findByRole('dialog', {name: 'Full screen scoring'}));
  const near = within(table.getByRole('group', {name:'Near side: Ada'}));
  const far = within(table.getByRole('group', {name:'Far side: Bea'}));
  expect(near.getAllByRole('button').map(b=>b.getAttribute('aria-label'))).toEqual(
    ['goalie','defender','middle','attacker'].map(rung=>`Ada ${rung} goal`)
  );
  expect(far.getAllByRole('button').map(b=>b.getAttribute('aria-label'))).toEqual(
    ['attacker','middle','defender','goalie'].map(rung=>`Bea ${rung} goal`)
  );
  fireEvent.click(far.getByRole('button',{name:'Bea defender goal'}));
  const confirmation = within(screen.getByRole('dialog',{name:'Add goal'}));
  expect(confirmation.getByLabelText('Current score').textContent).toContain('1 – 0');
  fireEvent.click(confirmation.getByRole('button',{name:'Bank shot'}));
  fireEvent.click(confirmation.getByRole('button',{name:'Add goal for Bea'}));
  await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Add goal'})).toBeNull());
  expect(stored().games[0].goals).toHaveLength(2);
  expect(stored().games[0].goals[1]).toMatchObject({actor_side:'b',rung:'defender',flags:['bank']});
  expect(table.getByRole('status',{name:'Current score'}).textContent).toBe('Ada1Bea1');
  fireEvent.click(table.getByRole('button',{name:'Exit full screen'}));
  await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Full screen scoring'})).toBeNull());
  expect(screen.getByRole('button',{name:'Ada goalie goal'})).toBeTruthy();
});

it('keeps the active wake lock while opening and closing full-screen scoring', async () => {
  const previous = Object.getOwnPropertyDescriptor(navigator, 'wakeLock');
  const locks: (EventTarget & {release: ReturnType<typeof vi.fn>})[] = [];
  const request = vi.fn(async () => {
    const lock = Object.assign(new EventTarget(), {released: false, release: vi.fn(async () => {})});
    locks.push(lock);
    return lock;
  });
  Object.defineProperty(navigator, 'wakeLock', {configurable:true, value:{request}});
  try {
    seed({rivalries:[rivalry], games:[baseGame]});
    const view = openApp('/game/g');
    await screen.findByRole('heading', {name:'Live game'});
    await waitFor(()=>expect(request).toHaveBeenCalled());
    await waitFor(()=>expect(screen.queryByRole('switch',{name:'Keep screen awake'})).toBeNull());
    expect(screen.queryByText('Screen awake')).toBeNull();
    const held = locks.at(-1)!;
    const requests = request.mock.calls.length;
    fireEvent.click(screen.getByRole('button', {name:'Full screen'}));
    const table = await screen.findByRole('dialog', {name:'Full screen scoring'});
    fireEvent.click(within(table).getByRole('button', {name:'Exit full screen'}));
    await waitFor(() => expect(table.hasAttribute('open')).toBe(false));
    expect(held.release).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(requests);
    act(()=>held.dispatchEvent(new Event('release')));
    await screen.findByText('Screen may sleep');
    fireEvent.click(screen.getByRole('button',{name:'Try again'}));
    await waitFor(()=>expect(screen.queryByText('Screen may sleep')).toBeNull());
    const renewed = locks.at(-1)!;
    view.unmount();
    expect(renewed.release).toHaveBeenCalledOnce();
  } finally {
    if (previous) Object.defineProperty(navigator, 'wakeLock', previous);
    else Reflect.deleteProperty(navigator, 'wakeLock');
  }
});

it('lets a scorer dismiss a declined wake lock and activate it on a later full-screen visit', async () => {
  const previous = Object.getOwnPropertyDescriptor(navigator, 'wakeLock');
  const request = vi.fn().mockRejectedValue(new Error('Power saving'));
  Object.defineProperty(navigator, 'wakeLock', {configurable:true, value:{request}});
  try {
    seed({rivalries:[rivalry], games:[baseGame]});
    openApp('/game/g');
    await screen.findByText('Screen may sleep');
    fireEvent.click(screen.getByRole('button', {name:'Full screen'}));
    const prompt = await screen.findByRole('dialog', {name:'Keep screen awake?'});
    fireEvent.click(within(prompt).getByRole('button', {name:'Dismiss'}));
    expect(screen.queryByRole('dialog', {name:'Keep screen awake?'})).toBeNull();
    fireEvent.click(screen.getByRole('button', {name:'Exit full screen'}));
    await waitFor(() => expect(screen.queryByRole('dialog', {name:'Full screen scoring'})).toBeNull());
    fireEvent.click(screen.getByRole('button', {name:'Full screen'}));
    const reopened = await screen.findByRole('dialog', {name:'Keep screen awake?'});
    request.mockResolvedValue(Object.assign(new EventTarget(), {released:false, release:async () => {}}));
    fireEvent.click(within(reopened).getByRole('button', {name:'Turn on'}));
    await waitFor(() => expect(screen.queryByRole('dialog', {name:'Keep screen awake?'})).toBeNull());
    const table = within(screen.getByRole('dialog', {name:'Full screen scoring'}));
    expect(table.queryByText('Screen awake')).toBeNull();
    expect(table.getByRole('button',{name:'Ada goalie goal'})).toBeTruthy();
  } finally {
    if (previous) Object.defineProperty(navigator, 'wakeLock', previous);
    else Reflect.deleteProperty(navigator, 'wakeLock');
  }
});

it('moves finished games to backlog, restores stats, and only purges after confirmation',async()=>{
 seed({rivalries:[rivalry],games:[{...baseGame,ended_at:'2026-01-01T00:01:00Z',goals:[goal]}]});
 openApp('/game/g');
 fireEvent.click(await screen.findByRole('button',{name:'Delete game'}));await confirm('Delete game');
 expect((await new LocalRepository(localStorage).load()).games).toEqual([]);
 expect(screen.queryByRole('link',{name:'Backlog'})).toBeNull();
 cleanup();openApp('/backlog');
 await screen.findByRole('heading',{name:'Games 1'});
 expect(screen.getByText(/Game time 1:00/)).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Undo'}));
 await screen.findByText('Restored. Stats are up to date.');
 expect((await new LocalRepository(localStorage).load()).games[0].goals).toEqual([expect.objectContaining(goal)]);
 expect(screen.getByRole('heading',{name:'Nothing in the backlog'})).toBeTruthy();
 const repo=new LocalRepository(localStorage);await repo.deleteGame((await repo.load()).games[0]);
 act(()=>window.dispatchEvent(new Event('focus')));
 fireEvent.click(await screen.findByRole('button',{name:'Permanently delete game'}));
 expect(stored().games).toHaveLength(1);
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'Cancel'}));
 expect(stored().games).toHaveLength(1);
 fireEvent.click(screen.getByRole('button',{name:'Permanently delete game'}));
 await confirm('Delete permanently');
 expect(stored().games).toEqual([]);expect(stored().rivalries).toHaveLength(1);
});

it('shows saved games inside a deleted rivalry and returns a duplicate creation to its backlog',async()=>{
 seed({rivalries:[rivalry],games:[{...baseGame,ended_at:'2026-01-01T00:01:00Z',goals:[goal]}]});
 const repo=new LocalRepository(localStorage);await repo.load();await repo.deleteRivalry(rivalry.id,{g:1});
 openApp();
 fireEvent.click(await screen.findByRole('button',{name:'New game'}));
  fireEvent.click(await screen.findByRole('button',{name:'1v1'}));
 const dialog=await screen.findByRole('dialog');
 fireEvent.click(within(dialog).getByRole('button',{name:'Select Bea'}));
 fireEvent.click(within(dialog).getByRole('button',{name:'Select Ada'}));
 fireEvent.click(within(dialog).getByRole('button',{name:'Start game'}));
 await screen.findByRole('heading',{name:'Rivalry is in the backlog'});
 expect(screen.queryByRole('link',{name:'Open backlog'})).toBeNull();
 cleanup();openApp('/backlog');
 await screen.findByRole('heading',{name:'Rivalries 1'});
 expect(screen.getByText('Saved games')).toBeTruthy();
 expect(screen.queryByRole('button',{name:'Permanently delete game'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Undo'}));
 await screen.findByText('Restored. Stats are up to date.');
 expect((await repo.load()).games).toHaveLength(1);
 expect((await repo.load()).rivalries[0].id).toBe(rivalry.id);
});

it('pauses across reloads, prevents scoring, and resumes using active game time',async()=>{
 const now=vi.spyOn(Date,'now').mockReturnValue(Date.parse(baseGame.started_at)+60000);
 seed({rivalries:[rivalry],games:[baseGame]});openApp('/game/g');
 fireEvent.click(await screen.findByRole('button',{name:'Pause game'}));
 await screen.findByRole('button',{name:'Resume game'});
 expect((screen.getByRole('button',{name:'Ada attacker goal'}) as HTMLButtonElement).disabled).toBe(true);
 expect(stored().games[0].paused_at).toBeTruthy();
 now.mockReturnValue(Date.parse(baseGame.started_at)+180000);
 cleanup();openApp('/game/g');
 await screen.findByRole('button',{name:'Resume game'});
 expect(screen.getByText('1:00')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Resume game'}));
 await screen.findByRole('button',{name:'Pause game'});
 now.mockReturnValue(Date.parse(baseGame.started_at)+190000);
 fireEvent.click(screen.getByRole('button',{name:'Ada attacker goal'}));
 await confirm('Add goal for Ada');
 expect(stored().games[0].goals[0].elapsed_ms).toBe(70000);
 expect(stored().games[0].paused_ms).toBe(120000);
});

it('swaps only the chosen fullscreen team and snapshots the new scorer',async()=>{
 const person=(name:string)=>({id:name.toLowerCase(),name,created_at:rivalry.created_at});
 const team:Rivalry={...rivalry,player_a:'Josh and Brooks',player_b:'Andrew and Max',members:{a:[person('Josh'),person('Brooks')],b:[person('Andrew'),person('Max')]}};
 seed({rivalries:[team],games:[baseGame]});
 const repo=new LocalRepository(localStorage);const state=await repo.load();
 await repo.saveGame({...state.games[0],lineup:defaultLineup(state.rivalries[0])});
 openApp('/game/g');
 fireEvent.click(await screen.findByRole('button',{name:'Full screen'}));
 const table=within(screen.getByRole('dialog',{name:'Full screen scoring'}));
 const before=stored().games[0].lineup!;
 fireEvent.click(table.getByRole('button',{name:'Swap black rungs: Josh and Brooks'}));
 await waitFor(()=>expect(stored().games[0].lineup!.a.attack).toBe(before.a.defense));
 expect(stored().games[0].lineup!.b).toEqual(before.b);
 expect(table.getByRole('group',{name:'Near side: Josh and Brooks'})).toBeTruthy();
 fireEvent.click(table.getByRole('button',{name:'Josh and Brooks attacker goal'}));
 fireEvent.click(within(screen.getByRole('dialog',{name:'Add goal'})).getByRole('button',{name:'Add goal for Josh and Brooks'}));
 await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Add goal'})).toBeNull());
 expect(stored().games[0].goals[0].lineup!.a.attack).toBe(before.a.defense);
 fireEvent.click(table.getByRole('button',{name:'Pause game'}));
 await waitFor(()=>expect((table.getByRole('button',{name:'Swap white rungs: Andrew and Max'}) as HTMLButtonElement).disabled).toBe(true));
 fireEvent.click(table.getByRole('button',{name:'Resume game'}));
 await waitFor(()=>expect((table.getByRole('button',{name:'Josh and Brooks goalie goal'}) as HTMLButtonElement).disabled).toBe(false));
});

it('provides grouped navigation with Home and standalone Divisions', async () => {
  seed({rivalries:[rivalry],games:[]});
  openApp();
  await screen.findByRole('heading',{name:'Home'});
  expect(screen.getByRole('region',{name:'Your home'})).toBeTruthy();
  expect(screen.queryByRole('region',{name:'Explore the league'})).toBeNull();
  const navigation=within(screen.getByRole('navigation',{name:'Main navigation'}));
  const home=navigation.getByRole('link',{name:'Home'});
  expect(home.getAttribute('aria-current')).toBe('page');
  expect(home.closest('.shell-sidebar')).toBeTruthy();
  expect(within(screen.getByRole('navigation',{name:'Main navigation'})).getAllByRole('link').map(link => link.getAttribute('aria-label') ?? link.textContent)).toEqual(['Home','My profile','Daily Shot','The Crown','Rivalries','Compare','Tournaments','Game history','Elo','Leaderboard','Divisions','Players','Forum','League stats','Archive','Changelog']);
  fireEvent.click(within(screen.getByRole('navigation',{name:'Main navigation'})).getByRole('link',{name:'Rivalries'}));
  await screen.findByRole('heading',{name:'Rivalries'});
  expect(screen.queryByRole('region',{name:'Explore the league'})).toBeNull();
  fireEvent.click(navigation.getByRole('link',{name:'Home'}));
  await screen.findByRole('heading',{name:'Home'});
  expect(home.getAttribute('aria-current')).toBe('page');
  fireEvent.click(navigation.getByRole('link',{name:'Changelog'}));
  await screen.findByRole('heading',{name:'Changelog'});
  expect(screen.getByRole('heading',{name:'Stay connected to the table'})).toBeTruthy();
  expect(screen.getByRole('heading',{name:'Welcome to Tabletalk'})).toBeTruthy();
  expect(navigation.getByRole('link',{name:'Changelog'}).getAttribute('aria-current')).toBe('page');
});

it('preserves shared weekly settings and presents the weekly game inline on Home', async () => {
  vi.spyOn(Date,'now').mockReturnValue(Date.parse('2026-11-25T20:00:00Z'));
  const ended=new Date(Date.now()-3000000).toISOString();
  const finished={...baseGame,started_at:new Date(Date.now()-3600000).toISOString(),ended_at:ended,
    goals:[...'ab'.repeat(8)+'aa'].map((side,i)=>({...goal,id:`weekly-${i}`,actor_side:side as Goal['actor_side'],elapsed_ms:(i+1)*20000,occurred_at:ended}))};
  seed({rivalries:[rivalry],games:[finished],weekly_settings:{enabled:true,weekday:3,override_week:'2026-11-23',rivalry_id:'r',game_id:null,revision:1}});
  openApp('/');
  await screen.findByRole('heading',{name:'Home'});
  const weekly=await screen.findByRole('region',{name:'Game of the week'});
  expect(within(weekly).getByRole('link',{name:'View game'}).getAttribute('href')).toBe('/game/g');
  expect(screen.queryByRole('dialog',{name:'This week at the table'})).toBeNull();
  expect(screen.queryByRole('link',{name:'Open matchup'})).toBeNull();
});

it('selects a player from the personal Home prompt and replaces it with their summary', async () => {
  seed({rivalries:[rivalry],games:[]});
  openApp();
  const personal=await screen.findByRole('region',{name:'Your home'});
  expect(screen.queryByRole('complementary',{name:'Choose your profile'})).toBeNull();
  fireEvent.click(within(personal).getByRole('button',{name:'Choose your player'}));
  fireEvent.click(within(screen.getByRole('dialog',{name:'Choose profile'})).getByRole('button',{name:'Ada'}));
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  expect(within(personal).getByRole('heading',{name:'Ada'})).toBeTruthy();
  expect(within(personal).queryByRole('button',{name:'Choose your player'})).toBeNull();
  expect(within(personal).getByText('Your first result goes here.')).toBeTruthy();
});

it('opens every finished game from the recent-games See all link', async () => {
  const games=Array.from({length:7},(_,i)=>({...baseGame,id:`history-${i}`,ended_at:`2026-11-10T20:0${i}:00Z`,goals:[goal]}));
  seed({rivalries:[rivalry],games:[...games,{...baseGame,id:'still-live'}]});
  openApp();
  const recent=within(await screen.findByRole('region',{name:'Around the table'}));
  expect(within(recent.getByRole('list')).getAllByRole('listitem')).toHaveLength(5);
  fireEvent.click(recent.getByRole('link',{name:'See all'}));
  await screen.findByRole('heading',{name:'Game history'});
  const history=within(screen.getByRole('region',{name:'All games'}));
  expect(history.getAllByRole('link').map(link=>link.getAttribute('href'))).toEqual([6,5,4,3,2,1,0].map(i=>`/game/history-${i}`));
  fireEvent.click(history.getAllByRole('link')[6]);
  expect(await screen.findByRole('heading',{name:'Game result'})).toBeTruthy();
});

it('returns through filtered game history at the same scroll position without looping', async () => {
  seed({rivalries:[rivalry],games:[{...baseGame, ended_at:'2026-01-01T00:01:00Z',goals:[goal]}]});
  openApp();
  fireEvent.click(await screen.findByRole('link',{name:'See all'}));
  const search=await screen.findByRole('searchbox',{name:'Search games by player name'});
  fireEvent.change(search,{target:{value:'Ada'}});
  vi.stubGlobal('scrollY',470);
  try {
    fireEvent.scroll(window);
    fireEvent.click(within(screen.getByRole('region',{name:'All games'})).getByRole('link'));
    await screen.findByRole('heading',{name:'Game result'});
    const back=within(screen.getByRole('main')).getByRole('link',{name:'Game history'});
    expect(back.getAttribute('href')).toBe('/games?player=Ada');
    fireEvent.click(back);
    expect((await screen.findByRole('searchbox') as HTMLInputElement).value).toBe('Ada');
    expect(window.scrollTo).toHaveBeenLastCalledWith(0,470);
    fireEvent.click(within(screen.getByRole('main')).getByRole('link',{name:'Home'}));
    await screen.findByRole('heading',{name:'Home'});
  } finally { vi.unstubAllGlobals(); }
});

it('uses the previous page for games opened from home and a rivalry fallback for direct links',async()=>{
  seed({rivalries:[rivalry],games:[{...baseGame, ended_at:'2026-01-01T00:01:00Z',goals:[goal]}]});
  const view=openApp();
  const feed=within(await screen.findByRole('region',{name:'Around the table'}));
  fireEvent.click(within(feed.getByRole('list')).getByRole('link'));
  await screen.findByRole('heading',{name:'Game result'});
  fireEvent.click(within(screen.getByRole('main')).getByRole('link',{name:'Home'}));
  await screen.findByRole('heading',{name:'Home'});
  view.unmount();
  openApp('/game/g');
  expect((await screen.findByRole('link',{name:'Ada vs Bea'})).getAttribute('href')).toBe('/rivalry/r');
});

it('animates page changes without replaying for query changes and honors reduced motion', async () => {
  const cancel=vi.fn(),animate=vi.fn(()=>({cancel}));
  const originalAnimate=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'animate');
  Object.defineProperty(HTMLElement.prototype,'animate',{configurable:true,value:animate});
  let reduced=false;
  vi.stubGlobal('matchMedia',vi.fn(()=>({matches:reduced,addEventListener:vi.fn(),removeEventListener:vi.fn()})));
  function Destinations(){const navigate=useNavigate();return <><button onClick={()=>navigate('/divisions')}>Test divisions</button><button onClick={()=>navigate('/divisions?test=1')}>Test query</button><button onClick={()=>navigate('/players')}>Test players</button></>;}
  try {
    const view=render(<MemoryRouter><StoreProvider><Destinations/><App/></StoreProvider></MemoryRouter>);
    await screen.findByRole('heading',{name:'Home'});
    const initial=animate.mock.calls.length;
    fireEvent.click(screen.getByRole('button',{name:'Test divisions'}));
    await screen.findByRole('heading',{name:'Divisions'});
    expect(animate.mock.calls.length).toBe(initial+1);expect(cancel).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Test query'}));
    expect(animate.mock.calls.length).toBe(initial+1);
    reduced=true;fireEvent.click(screen.getByRole('button',{name:'Test players'}));
    await screen.findByRole('heading',{name:'Players'});
    expect(animate.mock.calls.length).toBe(initial+1);
    view.unmount();
  } finally {
    if(originalAnimate)Object.defineProperty(HTMLElement.prototype,'animate',originalAnimate);
    else Reflect.deleteProperty(HTMLElement.prototype,'animate');
    vi.unstubAllGlobals();
  }
});

it('lets an unranked roster opt in and reviews an even draw before saving', async () => {
  const players = ['Josh','Frank','Alex','Emos'].map(name => ({id:name,name,created_at:rivalry.created_at}));
  seed({players,rivalries:[],games:[]});
  openApp('/tournaments');
  fireEvent.click(await screen.findByRole('button',{name:'New'}));
  fireEvent.click(screen.getByRole('button',{name:/Solos/}));
  const dialog = within(await screen.findByRole('dialog'));
  expect((dialog.getByLabelText('Alex') as HTMLInputElement).checked).toBe(false);
  expect((dialog.getByLabelText('Emos') as HTMLInputElement).checked).toBe(false);
  expect(dialog.queryByLabelText(/handicap/i)).toBeNull();
  expect((dialog.getByRole('button',{name:'Review draw'}) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(dialog.getByLabelText('Josh'));
  fireEvent.click(dialog.getByLabelText('Frank'));
  fireEvent.click(dialog.getByText('Review draw'));
  expect(stored().tournaments ?? []).toHaveLength(0);
  fireEvent.click(dialog.getByText('Edit settings'));
  expect((dialog.getByLabelText('Frank') as HTMLInputElement).checked).toBe(true);
  fireEvent.click(dialog.getByText('Review draw'));
  fireEvent.click(dialog.getByText('Start tournament'));
  await screen.findByRole('heading',{name:'Ready to play'});
  expect(stored().tournaments?.[0].entries.find(p=>p.id==='Frank')?.penalty).toBe(0);
});

it('attaches the original finished game to the chosen bracket without replaying or notifying',async()=>{
 const players=['Ada','Bea'].map(name=>({id:name.toLowerCase(),name,created_at:baseGame.started_at}));
 const game={...scoredGame(10,6),ended_at:'2026-01-01T00:03:00Z'};
 const cup={id:'cup',name:'Winter Cup',created:baseGame.started_at,revision:1,best:1,double:false,
   entries:players.map(p=>({...p,penalty:0,rating:1500})).reverse(),rounds:{},forfeits:{}};
 seed({players,rivalries:[{...rivalry,members:{a:[players[0]],b:[players[1]]}}],games:[game],
   tournaments:[cup,{...cup,id:'other',name:'Other Cup'}]});
 const save=vi.spyOn(LocalRepository.prototype,'saveGame');
 openApp('/game/g');
 fireEvent.click(await screen.findByRole('button',{name:'Add to tournament'}));
 const dialog=within(await screen.findByRole('dialog',{name:'Add to tournament'}));
 const add=dialog.getByRole('button',{name:'Add game'}) as HTMLButtonElement;
 expect(add.disabled).toBe(true);
 fireEvent.click(dialog.getByRole('radio',{name:/Winter Cup/}));
 fireEvent.click(add);
 const links=within(await screen.findByRole('navigation',{name:'Game shortcuts'}));
 expect((await links.findByRole('link',{name:'Tournament'})).getAttribute('href')).toBe('/tournaments/cup');
 expect(links.getByRole('link',{name:'Rivalry'}).getAttribute('href')).toBe('/rivalry/r');
 expect(screen.getByText(/· Game 1/)).toBeTruthy();
 fireEvent.click(links.getByRole('button',{name:'Play again'}));
 const replay=within(await screen.findByRole('dialog',{name:'New game'}));
 expect(replay.getByText(/This is a regular game/)).toBeTruthy();
 fireEvent.click(replay.getByRole('button',{name:'Close dialog'}));
 expect(stored().games).toHaveLength(1);
 expect(stored().games[0]).toMatchObject({...game,revision:2,tournament:{id:'cup',match:'W1-0',a:'ada',b:'bea',number:1}});
 expect(stored().tournaments?.map(t=>t.revision)).toEqual([2,1]);
 expect(save).not.toHaveBeenCalled();
 expect(screen.queryByRole('button',{name:'Add to tournament'})).toBeNull();
});

function doublesFixture() {
 const players = ['Ada','Bea','Cy','Dee'].map(name=>({id:name,name,created_at:rivalry.created_at}));
 const teams = {...rivalry,player_a:'Ada and Bea',player_b:'Cy and Dee',members:{a:players.slice(0,2),b:players.slice(2)}};
 const game:Game={...scoredGame(10,8),lineup:{a:{defense:'Bea',attack:'Ada',swapped_at_ms:500},b:{defense:'Cy',attack:'Dee'},black_side:'b'}};
 return {players,teams,game};
}

it('keeps the selected kits and last positions on a quick rematch, resetting swap time',async()=>{
 const {players,teams,game}=doublesFixture();
 seed({players,rivalries:[teams],games:[game]});
 openApp('/game/g');
 fireEvent.click(within(await winningPopup()).getByRole('button',{name:'Finish & rematch'}));
 await waitFor(()=>expect(stored().games).toHaveLength(2));
 expect(stored().games.find(g=>!g.ended_at)?.lineup).toEqual({a:{defense:'Bea',attack:'Ada'},b:{defense:'Cy',attack:'Dee'},black_side:'b'});
});

it('saves the previous game once and lets the four players preview both new teams before kickoff',async()=>{
 const {players,teams,game}=doublesFixture();
 seed({players,rivalries:[teams],games:[game]});
 openApp('/game/g');
 fireEvent.click(within(await winningPopup()).getByRole('button',{name:'Finish & scramble teams'}));
 const preview=within(await screen.findByRole('dialog',{name:'Scramble teams'}));
 expect(stored().games[0].ended_at).toBeTruthy();
 expect(stored().games).toHaveLength(1);
 const blackTeam = () => players.filter(p=>preview.queryByRole('button',{name:'Remove '+p.name+' from Black'})).map(p=>p.id);
 const draws = [blackTeam()];
 for(let i=1;i<4;i++){
   fireEvent.click(preview.getByRole('button',{name:'Shuffle again'}));
   const next = blackTeam();
   expect(next.filter(id=>draws[i-1].includes(id))).toHaveLength(1);
   if(i>=2) expect(next.filter(id=>draws[i-2].includes(id))).toHaveLength(0);
   draws.push(next);
 }
 expect(draws.map(ids=>ids.join('+')).sort()).toEqual(['Ada+Cy','Ada+Dee','Bea+Cy','Bea+Dee']);
 expect(stored().rivalries).toHaveLength(1);
 await confirm('Start game');
 await screen.findByRole('heading',{name:'Live game'});
 const data=stored();
 expect(data.games).toHaveLength(2);
 expect(data.rivalries).toHaveLength(2);
 expect(data.games.find(g=>!g.ended_at)).toMatchObject({rivalry_id:data.rivalries[1].id,goals:[],revision:1});
 expect(data.games.find(g=>g.id==='g')).toMatchObject({revision:2,rivalry_id:'r'});
 expect(data.rivalries[1].members!.a.map(p=>p.id).sort()).toEqual(draws[3]);
});

it('keeps reversed kits on both scoreboards and records goals against the original rivalry side',async()=>{
 seed({rivalries:[rivalry],games:[]});
 openApp();
 fireEvent.click(await screen.findByRole('button',{name:'New game'}));
 const picker=within(await screen.findByRole('dialog'));
 for (const name of ['1v1','Select Ada','Select Bea','Swap Black and White']) fireEvent.click(picker.getByRole('button',{name}));
 await confirm('Start game');
 const black=await screen.findByRole('group',{name:'Black scoring rungs'});
 fireEvent.click(within(black).getByRole('button',{name:'Bea attacker goal'}));
 await confirm('Add goal for Bea');
 const game=stored().games[0];
 expect(game.goals[0].actor_side).toBe('b');
 expect(game.lineup?.black_side).toBe('b');
 expect(screen.getByRole('link',{name:'Watch live: Bea vs Ada, 1–0'})).toBeTruthy();
 cleanup();
 openApp('/game/'+game.id+'/watch');
 await screen.findByRole('heading',{name:'Live scoreboard'});
 const cards = document.querySelectorAll('.watch-team');
 expect(cards[0].textContent).toMatch(/Black.*Bea.*1/);
 expect(cards[1].textContent).toMatch(/White.*Ada.*0/);
});

it('skips a profile marked out and still allows a manual pick',async()=>{
 const {players}=doublesFixture();
 players[0].id='ada';
 seed({players:[{...players[0],availability:{status:'out',reason:'Away',returnDate:''}},...players.slice(1)],games:[],rivalries:[]});
 selectProfile('ada');
 openApp();
 fireEvent.click(await screen.findByRole('button',{name:'New game'}));
 fireEvent.click(screen.getByRole('button',{name:'2v2'}));
 const button=screen.getByRole('button',{name:'Select Ada'});
 expect(button.getAttribute('aria-pressed')).toBe('false');
 fireEvent.click(button);
 expect(button.getAttribute('aria-pressed')).toBe('true');
});

it('preserves Black and White when starting through Find or create',async()=>{
 seed({rivalries:[rivalry],games:[]});
 openApp('/rivalries');
 fireEvent.click(await screen.findByRole('button',{name:/Find or create/}));
 const picker=within(await screen.findByRole('dialog'));
 for (const name of ['1v1','Select Bea','Select Ada','Open rivalry']) fireEvent.click(picker.getByRole('button',{name}));
 const start=await screen.findByRole('button',{name:'Start a game'});
 expect(stored().games).toHaveLength(0);
 fireEvent.click(start);
 expect(within(await screen.findByRole('group',{name:'Black scoring rungs'})).getByRole('button',{name:'Bea attacker goal'})).toBeTruthy();
});

it('previews a rematch in the last finished lineup without immediately starting it',async()=>{
 const {players,teams,game}=doublesFixture();
 const finished={...game,ended_at:new Date(Date.parse(game.started_at)+360000).toISOString()};
 seed({players,rivalries:[teams],games:[finished]});
 openApp();
 fireEvent.click(await screen.findByRole('button',{name:'New game'}));
 const picker=within(await screen.findByRole('dialog'));
 fireEvent.click(picker.getByRole('button',{name:'Rematch Cy and Dee vs Ada and Bea'}));
 expect(picker.getByRole('button',{name:'Remove Cy from Black'})).toBeTruthy();
 expect(picker.getByRole('button',{name:'Start game'})).toBeTruthy();
 expect(stored().games).toEqual([finished]);
});

it('uses the latest saved colors from recent matchups and resumes an active game without duplicating it',async()=>{
 const {players,teams,game}=doublesFixture();
 const active={...game,goals:[],started_at:'2026-01-03T00:00:00Z'};
 const older={...game,id:'old',lineup:defaultLineup(teams),started_at:'2026-01-02T00:00:00Z',ended_at:'2026-01-02T00:06:00Z'};
 seed({players,rivalries:[teams],games:[active,older]});
 openApp();
 fireEvent.click(await screen.findByRole('button',{name:'New game'}));
 const picker=within(await screen.findByRole('dialog'));
 fireEvent.click(picker.getByRole('button',{name:'Cy and Dee vs Ada and Bea'}));
 expect(picker.getByRole('button',{name:'Remove Cy from Black'})).toBeTruthy();
 fireEvent.click(picker.getByRole('button',{name:'Resume game'}));
 await screen.findByRole('heading',{name:'Live game'});
 expect(stored().games).toEqual([active,older]);
});

it('reuses an existing shuffled rivalry even when it stores Black second',async()=>{
 const {players,teams,game}=doublesFixture();
 const [ada,bea,cy,dee]=players;
 const ac={...teams,id:'ac',player_a:'Bea and Dee',player_b:'Ada and Cy',members:{a:[bea,dee],b:[ada,cy]}};
 const ad={...teams,id:'ad',player_a:'Bea and Cy',player_b:'Ada and Dee',members:{a:[bea,cy],b:[ada,dee]}};
 seed({players,rivalries:[teams,ac,ad],games:[game]});
 openApp('/game/g');
 fireEvent.click(within(await winningPopup()).getByRole('button',{name:'Finish & scramble teams'}));
 const picker=within(await screen.findByRole('dialog',{name:'Scramble teams'}));
 // Select the draw where the existing rivalry stores Black on side b.
 for(let i=0;i<2 && !picker.queryByRole('button',{name:'Remove Ada from Black'});i++) {
   fireEvent.click(picker.getByRole('button',{name:'Shuffle again'}));
 }
 const black=picker.getAllByRole('button',{name:/^Remove .* from Black$/})
   .map(b=>b.getAttribute('aria-label')!.slice('Remove '.length,-' from Black'.length));
 expect(black).toContain(ada.name);
 fireEvent.click(picker.getByRole('button',{name:'Start game'}));
 await waitFor(()=>expect(stored().games).toHaveLength(2));
 expect(stored().rivalries).toHaveLength(3);
 expect(stored().games.find(g=>!g.ended_at)).toMatchObject({
   rivalry_id:black.includes(cy.name)?'ac':'ad', lineup:{black_side:'b',b:{defense:black[0],attack:black[1]}},
 });
});

async function openRecoveryGame() {
  openApp('/game/g');
  await screen.findByRole('heading',{name:'Live game'});
}
async function recordAttack(player='Ada') {
  fireEvent.click(screen.getByRole('button',{name:player+' attacker goal'}));
  await confirm('Add goal for '+player);
}

it('retains offline goals through refresh and sends one batch on repeated reconnects',async()=>{
  seed({rivalries:[rivalry],games:[baseGame]});
  const online=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
  const write=vi.spyOn(LocalRepository.prototype,'saveGame');
  await openRecoveryGame();
  await recordAttack();
  await recordAttack('Bea');
  expect(write).not.toHaveBeenCalled();
  cleanup();
  await openRecoveryGame();
  expect(screen.getByText(/2 unsynced goals/)).toBeTruthy();
  expect(screen.getByRole('button',{name:'Finish game'}).hasAttribute('disabled')).toBe(true);
  act(()=>{
    online.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    window.dispatchEvent(new Event('online'));
  });
  await waitFor(()=>expect(screen.queryByText(/2 unsynced goals/)).toBeNull());
  await waitFor(()=>expect(stored().games[0].goals.map(g=>g.actor_side)).toEqual(['a','b']));
  expect(write).toHaveBeenCalledTimes(1);
  expect(new Set(stored().games[0].goals.map(g=>g.id)).size).toBe(2);
});

it('keeps a new draft open when reconnecting and includes it once when confirmed',async()=>{
  seed({rivalries:[rivalry],games:[baseGame]});
  const online=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
  await openRecoveryGame();
  await recordAttack();
  fireEvent.click(screen.getByRole('button',{name:'Bea attacker goal'}));
  act(()=>{online.mockReturnValue(true); window.dispatchEvent(new Event('online'));});
  await screen.findByText(/Waiting to sync/);
  expect(stored().games[0].goals).toHaveLength(0);
  await confirm('Add goal for Bea');
  expect(stored().games[0].goals.map(g=>g.actor_side)).toEqual(['a','b']);
});

it('recognizes a goal committed before its confirmation was lost',async()=>{
  seed({rivalries:[rivalry],games:[baseGame]});
  const original=LocalRepository.prototype.saveGame;
  const write=vi.spyOn(LocalRepository.prototype,'saveGame').mockImplementationOnce(async function(this:LocalRepository,g){
    await original.call(this,g);
    throw new Error('Failed to fetch');
  });
  await openRecoveryGame();
  await recordAttack();
  cleanup();
  await openRecoveryGame();
  expect(screen.queryByText(/unsynced goal/)).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(write).toHaveBeenCalledTimes(1);
  expect(stored().games[0].goals).toHaveLength(1);
});

it('retries the same goal ID after a dropped write and rapid repeated taps',async()=>{
  seed({rivalries:[rivalry],games:[baseGame]});
  const write=vi.spyOn(LocalRepository.prototype,'saveGame').mockRejectedValueOnce(new Error('Failed to fetch'));
  await openRecoveryGame();
  await recordAttack();
  const notice=screen.getByLabelText('Scoring status');
  const retry=within(notice).getByRole('button',{name:'Retry'});
  fireEvent.click(retry);
  fireEvent.click(retry);
  await waitFor(()=>expect(stored().games[0].goals).toHaveLength(1));
  expect(write).toHaveBeenCalledTimes(2);
  expect(stored().games[0].goals[0].id).toBe(write.mock.calls[0][0].goals[0].id);
});

it('requires review before merging a pending goal with another device’s score',async()=>{
  seed({rivalries:[rivalry],games:[baseGame]});
  const online=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
  const write=vi.spyOn(LocalRepository.prototype,'saveGame');
  await openRecoveryGame();
  await recordAttack('Bea');
  cleanup();
  seed({rivalries:[rivalry],games:[{...baseGame,revision:2,goals:[goal]}]});
  online.mockReturnValue(true);
  await openRecoveryGame();
  expect(screen.getByText('Score changed elsewhere')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Drop local copy'}));
  expect(screen.getByRole('button',{name:'Confirm drop'})).toBeTruthy();
  expect(write).not.toHaveBeenCalled();
  fireEvent.click(within(screen.getByLabelText('Scoring status')).getByRole('button',{name:'Cancel'}));
  fireEvent.click(screen.getByRole('button',{name:'Add missing goal'}));
  await waitFor(()=>expect(stored().games[0].goals.map(g=>g.actor_side)).toEqual(['a','b']));
  expect(write).toHaveBeenCalledTimes(1);
});

it('restores a flipped table, draft flags and an undo prompt without auto-confirming',async()=>{
  seed({rivalries:[rivalry],games:[baseGame]});
  await openRecoveryGame();
  fireEvent.click(screen.getByRole('button',{name:'Flip sides'}));
  fireEvent.click(screen.getByRole('button',{name:'Ada attacker goal'}));
  fireEvent.click(screen.getByRole('button',{name:/Bank shot/}));
  cleanup();
  await openRecoveryGame();
  expect(screen.getAllByRole('group',{name:/scoring rungs/})[0].getAttribute('aria-label')).toBe('Black scoring rungs');
  expect(screen.getByText(/Restored draft/)).toBeTruthy();
  expect(screen.getByRole('button',{name:/Bank shot/}).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByText(/Auto-save stopped/)).toBeTruthy();
  await confirm('Add goal for Ada');
  fireEvent.click(screen.getByRole('button',{name:'Undo goal'}));
  cleanup();
  await openRecoveryGame();
  expect(screen.getByRole('dialog',{name:'Undo the last goal?'})).toBeTruthy();
  expect(stored().games[0].goals).toHaveLength(1);
});

it('lets a scorer remove only a duplicate from a batch before merging the remaining goal',async()=>{
  seed({rivalries:[rivalry],games:[baseGame]});
  const online=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
  await openRecoveryGame();
  await recordAttack('Bea');
  await recordAttack('Ada');
  cleanup();
  seed({rivalries:[rivalry],games:[{...baseGame,revision:2,goals:[goal]}]});
  online.mockReturnValue(true);
  await openRecoveryGame();
  const notice=within(screen.getByLabelText('Scoring status'));
  fireEvent.click(notice.getAllByRole('button',{name:'Drop local copy'})[1]);
  fireEvent.click(notice.getByRole('button',{name:'Confirm drop'}));
  expect(stored().games[0].goals).toEqual([goal]);
  fireEvent.click(notice.getByRole('button',{name:'Add missing goal'}));
  await waitFor(()=>expect(stored().games[0].goals.map(g=>g.actor_side)).toEqual(['a','b']));
});

it('restores table mode after a page reload with no extra taps or goals',async()=>{
  seed({rivalries:[rivalry],games:[baseGame]});
  await openRecoveryGame();
  fireEvent.click(screen.getByRole('button',{name:'Full screen'}));
  act(()=>{window.dispatchEvent(new Event('pagehide'));});
  cleanup();
  await openRecoveryGame();
  expect(await screen.findByRole('dialog',{name:'Full screen scoring'})).toBeTruthy();
  expect(stored().games[0].goals).toEqual([]);
});

it('reviews a manual backfill without writing first and saves only the confirmed game with Slack off',async()=>{
  vi.spyOn(Date,'now').mockReturnValue(Date.parse('2026-12-17T19:00Z'));
  seed({rivalries:[rivalry],games:[]});
  const save=vi.spyOn(LocalRepository.prototype,'saveGame');
  openApp('/backlog?tab=backfill');
  fireEvent.change(await screen.findByLabelText('Game date'),{target:{value:'2026-12-08'}});
  fireEvent.change(screen.getByLabelText(/Start time/),{target:{value:'13:43'}});
  fireEvent.click(await screen.findByRole('button',{name:'Select Bea'}));
  fireEvent.click(screen.getByRole('button',{name:'Select Ada'}));
  const editor=screen.getByRole('region',{name:'Backfill game'});
  for (let i=1;i<=3;i++) {
    fireEvent.click(within(editor).getByRole('button',{name:i===2?'Ada':'Bea'}));
    const input=screen.getByLabelText(`Goal ${i} elapsed time`);
    fireEvent.change(input,{target:{value:String(24*i)}});
    fireEvent.blur(input);
  }
  fireEvent.change(screen.getByLabelText('Goal 1 type'),{target:{value:'bank'}});
  fireEvent.change(screen.getByLabelText('Goal 2 rod'),{target:{value:'middle'}});
  fireEvent.click(screen.getByRole('button',{name:'Review game'}));
  const dialog=within(await screen.findByRole('dialog',{name:'Review game'}));
  expect(dialog.getByText('Bea 2–1 Ada')).toBeTruthy();
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(dialog.getByRole('button',{name:'Save game'}));
  await waitFor(()=>expect(stored().games).toHaveLength(1));
  expect(save).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({rivalry_id:'r'}),{notifySlack:false});
  const saved=stored().games[0];
  expect(saved.tournament).toBeUndefined();
  expect(saved.ended_at).toBe('2026-12-08T21:44:12.000Z');
  expect(saved.goals[0]).toMatchObject({flags:['bank'],actor_side:'b'});
  expect(saved.goals[1].rung).toBe('middle');
  await screen.findByRole('heading',{name:'Game result'},{timeout:5000});
});

it('previews an Elo group correction, cancels cleanly and saves just the confirmed order',async()=>{
  const players=['Andrew','Frank','Brooks'].map(name=>({id:name.toLowerCase(),name,created_at:baseGame.started_at}));
  const cup={id:'cup',name:'Kickoff',created:baseGame.started_at,starts_at:'2027-01-01T08:00:00Z',revision:2,best:3,double:true,
    entries:players.map(p=>({...p,penalty:0,rating:1500})),seeding:'Elo' as const,rounds:{Final:5},forfeits:{}};
  seed({players,rivalries:[],games:[],tournaments:[cup]});
  openApp('/backlog?tab=tournaments');
  const edit=await screen.findByRole('button',{name:'Edit order'});
  fireEvent.click(edit);
  expect(screen.getByText('First-round bye')).toBeTruthy();
  expect(screen.getByRole('button',{name:'Save order'}).hasAttribute('disabled')).toBe(true);
  fireEvent.click(screen.getByRole('button',{name:'Move Frank up'}));
  expect(screen.getByText('First-round bye').closest('b')?.textContent).toContain('Frank');
  await confirm('Cancel');
  expect(stored().tournaments).toEqual([cup]);
  fireEvent.click(edit);
  fireEvent.click(screen.getByRole('button',{name:'Apply Elo groups'}));
  expect(screen.getAllByRole('listitem').map(row=>row.querySelector('b')?.textContent)).toEqual([
    'Andrew First-round bye','Brooks vs Frank','Frank vs Brooks']);
  await confirm('Save order');
  const [a,b,c]=cup.entries;
  expect(stored().tournaments).toEqual([{...cup,revision:3,entries:[a,c,b]}]);
  expect(stored().games).toEqual([]);
});

it('reorders intact teams and excludes cancelled, forfeited, live and played tournaments',async()=>{
  const players=['Ada','Bea','Cam','Dan'].map(name=>({id:name.toLowerCase(),name,created_at:baseGame.started_at}));
  const members=players.map(p=>({...p,penalty:0,rating:1500}));
  const entries=[0,2].map(i=>({id:members[i].id+'+'+members[i+1].id,name:members[i].name+' & '+members[i+1].name,
    members:[members[i],members[i+1]] as [typeof members[number],typeof members[number]],rating:3000,penalty:0}));
  const cup={id:'cup',name:'Duos',created:baseGame.started_at,revision:2,best:1,double:false,doubles:true,
    entries,seeding:'Random' as const,rounds:{},forfeits:{}};
  const games=['live','played'].map(id=>({...baseGame,id,ended_at:id==='live'?null:'2026-01-01T00:03:00Z',
    tournament:{id,match:'W1-0',number:1,a:entries[0].id,b:entries[1].id,start:{a:0,b:0}}}));
  seed({players,rivalries:[rivalry],games,tournaments:[cup,{...cup,id:'cancelled',cancelled:true},
    {...cup,id:'forfeit',forfeits:{'W1-0':entries[0].id}},...games.map(g=>({...cup,id:g.id}))]});
  openApp('/backlog?tab=tournaments');
  fireEvent.click(await screen.findByRole('button',{name:'Edit order'}));
  fireEvent.click(screen.getByRole('button',{name:'Move Cam & Dan up'}));
  await confirm('Save order');
  expect(stored().tournaments?.find(t=>t.id==='cup')).toEqual({...cup,seeding:'Manual',revision:3,entries:[entries[1],entries[0]]});
  expect(stored().games).toEqual(games);
});

it('reopens a forfeited final from Backlog after confirmation and keeps its played game',async()=>{
  const players=['Ada','Bea'].map(name=>({id:name.toLowerCase(),name,created_at:baseGame.started_at}));
  const cup={id:'cup',name:'Winter Cup',created:baseGame.started_at,revision:2,best:3,double:false,
    entries:players.map(p=>({...p,penalty:0,rating:1500})),rounds:{},forfeits:{'W1-0':'ada'}};
  const game={...scoredGame(10,6),ended_at:'2026-01-01T00:03:00Z',
    tournament:{id:cup.id,match:'W1-0',number:1,a:'ada',b:'bea',start:{a:0,b:0}}};
  seed({players,rivalries:[{...rivalry,members:{a:[players[0]],b:[players[1]]}}],games:[game],
    tournaments:[cup,{...cup,id:'cancelled',cancelled:true}]});
  openApp('/backlog');
  const nav=within(await screen.findByRole('navigation',{name:'Backlog sections'}));
  fireEvent.click(nav.getByRole('button',{name:'Tournaments'}));
  expect(await screen.findByText('Ada forfeited')).toBeTruthy();
  const button=screen.getByRole('button',{name:'Unforfeit'});
  fireEvent.click(button);
  await confirm('Cancel');
  expect(stored().tournaments?.[0]).toEqual(cup);
  fireEvent.click(button);
  await confirm('Unforfeit');
  expect(await screen.findByText('No forfeited series.')).toBeTruthy();
  expect(stored().tournaments?.find(t=>t.id==='cup')).toEqual({...cup,revision:3,forfeits:{}});
  expect(stored().games).toEqual([game]);
});

it('locks earlier forfeits in Backlog when a later forfeit relies on them',async()=>{
  const players=['Ada','Bea'].map(name=>({id:name.toLowerCase(),name,created_at:baseGame.started_at}));
  const cup={id:'cup',name:'Winter Cup',created:baseGame.started_at,revision:2,best:1,double:true,
    entries:players.map(p=>({...p,penalty:0,rating:1500})),rounds:{},forfeits:{'W1-0':'bea','G1-0':'ada','G2-0':'bea'}};
  seed({players,rivalries:[],games:[],tournaments:[cup]});
  openApp('/backlog?tab=tournaments');
  const actions=await screen.findAllByRole('button',{name:'Unforfeit'});
  expect(actions.map(b=>b.hasAttribute('disabled'))).toEqual([false,true,true]);
  expect(screen.getAllByText(/later game or forfeit/)).toHaveLength(2);
});

it('allows cancelling and confirming the Daily Shot skip in Backlog', async () => {
  openApp('/backlog');
  const nav = within(await screen.findByRole('navigation', { name: 'Backlog sections' }));
  fireEvent.click(nav.getByRole('button', { name: 'Daily Shot' }));
  const skip = await screen.findByRole('button', { name: 'Skip table' });
  const section = screen.getByRole('region', { name: 'Daily Shot management' });
  const before = section.textContent;
  fireEvent.click(skip);
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
  expect(section.textContent).toBe(before);
  fireEvent.click(skip);
  await confirm('Skip table');
  expect(section.textContent).toContain('is now in play');
  expect(within(section).getByRole('link').getAttribute('href')).toBe('/daily-shot');
});

it('finishes a promotion game and serves the next game with the same opponents',async()=>{
  vi.useFakeTimers({toFake:['Date']});
  vi.setSystemTime(new Date('2026-12-30T20:00:00Z'));
  try{
    const players=['aiden','frank'].map(name=>({id:name,name,created_at:''}));
    seed({players,rivalries:[{...rivalry,player_a:'frank',player_b:'aiden'}],games:[]});
    openApp('/promotion');
    fireEvent.click(await screen.findByRole('button',{name:'Play game 1'}));
    await screen.findByRole('heading',{name:'Playoff · Game 1'});
    cleanup();
    const data=stored(),first=data.games[0];
    seed({...data,games:[{...first,goals:scoredGame(10,8).goals}]});
    openApp('/game/'+first.id);
    fireEvent.click(await screen.findByRole('button',{name:'Finish & play game 2'}));
    await screen.findByRole('heading',{name:'Playoff · Game 2'});
    const {games}=stored();
    expect(games[0].ended_at).toBeTruthy();
    expect(games[1]).toMatchObject({ended_at:null,goals:[],tournament:{number:2,a:'frank',b:'aiden'}});
  } finally {vi.useRealTimers()}
});
