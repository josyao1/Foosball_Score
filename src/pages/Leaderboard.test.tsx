// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { Leaderboard } from './Leaderboard';
import { selectProfile } from '../lib/profile';
import type { Game, Rivalry } from '../lib/types';
import { readFileSync } from 'node:fs';

const fixtures=vi.hoisted(()=>({games:[] as Game[],rivalries:[{id:'r',player_a:'Josh',player_b:'Brooks',created_at:''}] as Rivalry[],players:[]}));
vi.mock('../lib/store',()=>({useStore:()=>fixtures}));
afterEach(()=>{cleanup();selectProfile(null);vi.restoreAllMocks();fixtures.games=[];});
const open=(query='')=>render(<MemoryRouter initialEntries={[`/leaderboard${query}`]}><Leaderboard/></MemoryRouter>);

it('keeps Divisions out of stat categories and redirects its old link',()=>{
  const view=open();
  expect(screen.queryByRole('link',{name:'Divisions'})).toBeNull();
  view.unmount();
  render(<MemoryRouter initialEntries={['/leaderboard?group=Divisions']}><Routes>
    <Route path="/leaderboard" element={<Leaderboard/>}/>
    <Route path="/divisions" element={<h1>Divisions</h1>}/>
  </Routes></MemoryRouter>);
  expect(screen.getByRole('heading',{name:'Divisions',level:1})).toBeTruthy();
  expect(screen.queryByRole('combobox')).toBeNull();
});

it.each([2,4])('keeps %i tied leaders on one podium step without assigning false lower ranks',count=>{
  const original=fixtures.rivalries;
  const now=Date.parse('2026-11-30T20:00:00Z');vi.spyOn(Date,'now').mockReturnValue(now);
  const second={...original[0],id:'s',player_a:'Chris',player_b:'Kevin'};
  const third={...original[0],id:'t',player_a:'Andrew',player_b:'Frank'};
  fixtures.rivalries=[...original,second,third];
  const make=(id:string,sequence:string):Game=>({id,rivalry_id:id,revision:1,started_at:new Date(now-60000).toISOString(),ended_at:new Date(now).toISOString(),
    goals:[...sequence].map((side,i)=>({id:`${id}-${i}`,actor_side:side as 'a'|'b',rung:'attacker',flags:[],elapsed_ms:i*1000,occurred_at:new Date(now).toISOString()}))});
  fixtures.games=[make('r','aabb'),make('s',count===4?'aabb':'a'),make('t','a')];
  try {
    open();
    const card=screen.getByRole('link',{name:'View total goals rankings'});
    const first=card.querySelector('.stat-podium-place[data-place="1"]')!;
    expect(first.querySelector('strong')?.textContent).toBe('2');
    expect(within(first as HTMLElement).getByRole('group').getAttribute('aria-label')).toBe(count===2 ? 'Tied rank 1: Brooks, Josh' : 'Tied rank 1: Brooks, Chris, Josh, Kevin');
    expect(first.querySelectorAll('.stat-podium-person')).toHaveLength(count);
    expect(card.querySelectorAll('.leader-shared-colors > span')).toHaveLength(count);
    expect(card.querySelector('.stat-podium-place[data-place="2"]')).toBeNull();
    if(count===2)expect(card.querySelector('.stat-podium-place[data-place="3"]')?.textContent).toContain('Andrew');
    fireEvent.click(card);
    expect(screen.getAllByRole('listitem').filter(li=>li.querySelector('.leader-rank')?.textContent==='#1')).toHaveLength(count);
  } finally {fixtures.rivalries=original;}
});

it('keeps filter text and chevrons inline despite the shared vertical form-label styling',()=>{
  const styles=document.createElement('style');
  const appStyles=readFileSync('src/styles.css','utf8');
  const leaderboardStyles=readFileSync('src/pages/leaderboard.css','utf8');
  const globalLabelRule=appStyles.match(/^label\s*\{[^}]+\}/m)?.[0];
  expect(globalLabelRule).toBeTruthy();
  styles.textContent=`${globalLabelRule}\n${leaderboardStyles}`;
  document.head.append(styles);
  try {
    open();
    expect(getComputedStyle(screen.getByRole('combobox',{name:'Leaderboard division'}).closest('.leader-filters')!).flexDirection).toBe('row');
    for(const picker of screen.getAllByRole('combobox')) {
      expect(getComputedStyle(picker.closest('label')!).flexDirection).toBe('row');
    }
  } finally {styles.remove();}
});

it('groups metrics in rung order, switches categories, and opens a full ranking',()=>{
  const now=Date.parse('2026-12-30T12:00:00Z');
  vi.spyOn(Date,'now').mockReturnValue(now);
  fixtures.games=[{id:'recent',rivalry_id:'r',revision:1,started_at:new Date(now-60000).toISOString(),ended_at:new Date(now).toISOString(),
    goals:[{id:'opener',actor_side:'a',rung:'attacker',flags:[],elapsed_ms:1000,occurred_at:new Date(now).toISOString()}]}];
  open();
  expect(screen.getAllByRole('heading',{level:2}).map(e=>e.textContent)).toEqual(['Total goals','Attacker goals','Middle goals','Defender goals','Goalie goals','Goals per minute']);
  const categories=screen.getByRole('navigation',{name:'Leaderboard categories'});
  fireEvent.click(within(categories).getByRole('link',{name:'Games'}));
  expect(screen.getAllByRole('heading',{level:2}).map(e=>e.textContent)).toEqual(['Solo wins','Team wins','Losses','Time at the table','Comeback wins','Match points saved']);
  fireEvent.click(screen.getByRole('link',{name:'View solo wins rankings'}));
  expect(screen.getByRole('region',{name:'Solo wins rankings'})).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole('heading',{name:'Solo wins'}));
  const rules=screen.getByText('How it’s counted');
  expect(rules.closest('details')?.open).toBe(false);
  fireEvent.click(rules);
  expect(rules.closest('details')?.open).toBe(true);
  expect(rules.closest('details')?.textContent).toContain('solo side of 1v2');
  fireEvent.click(screen.getByRole('link',{name:'All games leaders'}));
  expect(document.activeElement).toBe(screen.getByRole('link',{name:'View solo wins rankings'}));
  expect(screen.getByRole('link',{name:'View team wins rankings'})).toBeTruthy();
  fireEvent.click(within(categories).getByRole('link',{name:'Specials'}));
  expect(screen.getAllByRole('heading',{level:2}).map(e=>e.textContent)).toEqual(['Dunks','Banks','Own goals','Dunked on','Banked on','Own goals benefited from']);
  fireEvent.click(within(categories).getByRole('link',{name:'Achievements'}));
  expect(screen.getAllByRole('heading',{level:2}).map(e=>e.textContent)).toEqual([
    'Heartbreaks', 'Escape artist', 'Overtime wins', 'Achievements', 'Whole-table games', 'Mastery tiers earned',
  ]);
});

it('filters actual results and highlights the selected player without changing ranking order',()=>{
  const now=Date.parse('2026-11-30T20:00:00Z');vi.spyOn(Date,'now').mockReturnValue(now);
  const make=(id:string,side:'a'|'b',count:number,days:number):Game=>({id,rivalry_id:'r',revision:1,started_at:new Date(now-days*86400000-60000).toISOString(),ended_at:new Date(now-days*86400000).toISOString(),goals:Array.from({length:count},(_,i)=>({id:`${id}-${i}`,actor_side:side,rung:'attacker',flags:[],elapsed_ms:i*1000,occurred_at:new Date(now).toISOString()}))});
  fixtures.games=[make('old','b',10,10),make('recent','a',3,0)];
  selectProfile('josh');open('?metric=goals&period=all');
  const list=screen.getByRole('list');
  expect(within(list).getAllByRole('listitem').map(li=>li.querySelector('.leader-player-name')?.textContent)).toEqual(['Brooks','JoshYou']);
  expect(screen.getByText('Your position: #2 · 3')).toBeTruthy();
  fireEvent.change(screen.getByRole('combobox',{name:'Leaderboard period'}),{target:{value:'week'}});
  expect(within(list).getAllByRole('listitem')).toHaveLength(1);
  expect(screen.getByText('Your position: #1 · 3')).toBeTruthy();
  expect(screen.getByRole('heading',{name:'Total goals'})).toBeTruthy();
});

it('handles unknown filter values and an empty period without fake leaders',()=>{
  vi.spyOn(Date,'now').mockReturnValue(Date.parse('2026-12-30T08:00:00Z'));
  open('?period=bad&group=bad&metric=bad');
  expect((screen.getByRole('combobox',{name:'Leaderboard period'}) as HTMLSelectElement).value).toBe('week');
  expect(screen.getByRole('link',{name:'Goals'}).getAttribute('aria-current')).toBe('page');
  expect(screen.getByText('No goals yet')).toBeTruthy();
  expect(screen.queryByRole('link',{name:/rankings/})).toBeNull();
  expect(screen.queryByText('#1')).toBeNull();
  expect(screen.getByRole('link',{name:'See all-time leaders'}).getAttribute('href')).toContain('period=all');
});

it('defaults to this week and all league, preserving an explicit division through category and detail navigation',()=>{
  vi.spyOn(Date,'now').mockReturnValue(Date.parse('2026-12-30T08:00:00Z'));
  selectProfile('josh');open();
  const filter=screen.getByRole('combobox',{name:'Leaderboard division'}) as HTMLSelectElement;
  expect(filter.value).toBe('all');
  expect((screen.getByRole('combobox',{name:'Leaderboard period'}) as HTMLSelectElement).value).toBe('week');
  fireEvent.change(filter,{target:{value:'d2'}});
  fireEvent.click(screen.getByRole('link',{name:'Specials'}));
  expect(filter.value).toBe('d2');
  fireEvent.click(screen.getByRole('link',{name:'View own goals rankings'}));
  expect(filter.value).toBe('d2');
  expect(screen.getByText('Play 10 singles games to qualify.')).toBeTruthy();
  fireEvent.change(filter,{target:{value:'all'}});
  act(()=>{selectProfile('brooks');});
  expect(filter.value).toBe('all');
  act(()=>{selectProfile(null);});
  expect(filter.value).toBe('all');
});

it('starts D2 players in all league and allows division comparison',()=>{
  const original=fixtures.rivalries;
  fixtures.rivalries=[{...original[0],player_a:'Max'}];
  try {
    selectProfile('max');open();
    const filter=screen.getByRole('combobox',{name:'Leaderboard division'}) as HTMLSelectElement;
    expect(filter.value).toBe('all');
    fireEvent.change(filter,{target:{value:'d2'}});
    expect(filter.value).toBe('d2');
    fireEvent.click(screen.getByRole('link',{name:'Games'}));
    expect(filter.value).toBe('d2');
  } finally {fixtures.rivalries=original;}
});

it('includes a newly finished game immediately without waiting for the time-window refresh',()=>{
  const now=Date.parse('2026-11-30T20:00:00Z');
  const clock=vi.spyOn(Date,'now').mockReturnValue(now);
  const view=open('?metric=goals');
  expect(screen.getByText('No total goals recorded in this period yet.')).toBeTruthy();
  clock.mockReturnValue(now+5000);
  fixtures.games=[{id:'fresh',rivalry_id:'r',revision:1,started_at:new Date(now-10000).toISOString(),ended_at:new Date(now+5000).toISOString(),goals:[{id:'goal',actor_side:'a',rung:'goalie',flags:[],elapsed_ms:15000,occurred_at:new Date(now+5000).toISOString()}]}];
  view.rerender(<MemoryRouter initialEntries={['/leaderboard?metric=goals']}><Leaderboard/></MemoryRouter>);
  expect(screen.getAllByRole('listitem')[0].textContent).toContain('Josh');
});


it('leaves zero entries unranked on partially populated cards and full boards',()=>{
  const now=Date.parse('2026-11-30T20:00:00Z');vi.spyOn(Date,'now').mockReturnValue(now);
  fixtures.games=[{id:'g',rivalry_id:'r',revision:1,started_at:new Date(now-1000).toISOString(),ended_at:new Date(now).toISOString(),goals:[{id:'goal',actor_side:'a',rung:'goalie',flags:[],elapsed_ms:1000,occurred_at:new Date(now).toISOString()}]}];
  selectProfile('brooks');open();
  const card=screen.getByRole('link',{name:'View goalie goals rankings'});
  expect(card.querySelector('footer')?.textContent).toContain('No entry');
  fireEvent.click(card);
  expect(screen.getByText('You have no entries for this stat in this period.')).toBeTruthy();
  expect(screen.getAllByRole('listitem')).toHaveLength(1);
  expect(screen.queryByText('#2')).toBeNull();
});

it('shows fourth and fifth below the podium and only repeats your position when outside the top five',()=>{
  const original=fixtures.rivalries;
  const now=Date.parse('2026-11-30T20:00:00Z');vi.spyOn(Date,'now').mockReturnValue(now);
  fixtures.rivalries=[original[0],{...original[0],id:'s',player_a:'Chris',player_b:'Kevin'},{...original[0],id:'t',player_a:'Andrew',player_b:'Frank'}];
  fixtures.games=fixtures.rivalries.map((r,i)=>({id:r.id,rivalry_id:r.id,revision:1,started_at:new Date(now-60000).toISOString(),ended_at:new Date(now).toISOString(),
    goals:[...Array(6-i*2).fill('a'),...Array(5-i*2).fill('b')].map((side,j)=>({id:`${r.id}-${j}`,actor_side:side,rung:'attacker' as const,flags:[],elapsed_ms:j*1000,occurred_at:new Date(now).toISOString()}))}));
  try {
    selectProfile('frank');open();
    const card=screen.getByRole('link',{name:'View total goals rankings'});
    const next=card.querySelector('.leader-next-places')!;
    expect(Array.from(next.querySelectorAll('li')).map(li=>[li.value,li.querySelector('.leader-next-name')?.textContent])).toEqual([[4,'Kevin'],[5,'Andrew']]);
    expect(card.querySelector('footer')?.textContent).toBe('You#6· 1');
    act(()=>selectProfile('kevin'));
    expect(card.querySelector('footer')).toBeNull();
    expect(next.querySelector('.is-mine .leader-next-name')?.textContent).toBe('KevinYou');
    act(()=>selectProfile(null));
    expect(card.querySelector('footer')).toBeNull();
  } finally { fixtures.rivalries=original; }
});

it('hides season options and ignores season links before kickoff', () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2027-01-01T07:59:59.999Z'));
  open('?period=season1');
  const period = screen.getByRole('combobox', {name: 'Leaderboard period'}) as HTMLSelectElement;
  expect(period.value).toBe('week');
  expect(Array.from(period.options, o => o.text)).toEqual(['This week', 'This month', 'All time']);
});

it('defaults to this week at kickoff and keeps the selected season on each ranking', () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2027-01-01T08:00:00Z'));
  open();
  const period = screen.getByRole('combobox', {name: 'Leaderboard period'}) as HTMLSelectElement;
  expect(period.value).toBe('week');
  expect(Array.from(period.options, o => o.text)).toEqual(['This week', 'This month', 'Season 1', 'Season 0', 'All seasons']);
  fireEvent.change(period, {target: {value: 'season0'}});
  fireEvent.click(screen.getByRole('link',{name:'Specials'}));
  fireEvent.click(screen.getByRole('link',{name:'View own goals rankings'}));
  expect(period.value).toBe('season0');
  expect(screen.getByRole('link',{name:'All specials leaders'}).getAttribute('href')).toContain('period=season0');
});
