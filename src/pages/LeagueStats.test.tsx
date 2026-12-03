// @vitest-environment jsdom
import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,expect,it,vi} from 'vitest';
import {LeagueStats} from './LeagueStats';
import type {Game,Rivalry} from '../lib/types';
const state=vi.hoisted(()=>({games:[] as Game[],rivalries:[{id:'r',player_a:'Josh',player_b:'Brooks',created_at:''}] as Rivalry[]}));
vi.mock('../lib/store',()=>({useStore:()=>state}));
const game=(id:string,date:string):Game=>({id,rivalry_id:'r',revision:1,started_at:date,ended_at:date,goals:[{id:'a',actor_side:'a',rung:'attacker',flags:[],elapsed_ms:60000,occurred_at:''}]});
afterEach(()=>{cleanup();vi.useRealTimers();});
it('defaults to all time, updates all charts with calendar periods and exposes exact bar counts',()=>{
 vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-02T20:00:00Z'));
 state.games=[game('old','2026-11-10T20:00:00Z'),game('mon','2026-11-30T20:00:00Z'),game('dec','2026-12-01T20:00:00Z')];
 render(<MemoryRouter><LeagueStats/></MemoryRouter>);
 const select=screen.getByRole('combobox',{name:'League stats period'}) as HTMLSelectElement;
 const total=()=>within(screen.getByLabelText('League totals')).getByText('Games').parentElement!.textContent;
 expect(screen.queryByText('The whole table, in numbers.')).toBeNull();
 expect(select.value).toBe('all');expect(total()).toContain('3');
 fireEvent.change(select,{target:{value:'week'}});expect(total()).toContain('2');
 expect(screen.queryByText('Since Monday')).toBeNull();
 expect(screen.queryByText('How these stats are counted')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Mon: 1 games'}));
 expect(screen.getByRole('button',{name:'Mon: 1 games'}).getAttribute('aria-pressed')).toBe('true');
 fireEvent.change(select,{target:{value:'month'}});expect(total()).toContain('1');
 expect(screen.getByRole('button',{name:'Mon: 0 games'})).toBeTruthy();
 expect(screen.getByRole('button',{name:'12pm–1pm: 1 games'})).toBeTruthy();
 expect(screen.queryByRole('button',{name:/Sat:/})).toBeNull();
 expect(screen.queryByRole('button',{name:/Sun:/})).toBeNull();
 expect(screen.getByRole('img',{name:/1 goals: 1 regular/})).toBeTruthy();
});
it('includes out-of-hours games as bars and only shows weekends with actual games',()=>{
 state.games=[game('sat','2026-11-28T20:00:00Z'),game('late','2026-11-28T04:00:00Z')];
 render(<MemoryRouter><LeagueStats/></MemoryRouter>);
 expect(screen.getByRole('button',{name:'Sat: 1 games'})).toBeTruthy();
 expect(screen.queryByRole('button',{name:/Sun:/})).toBeNull();
 expect(screen.queryByText(/outside 9am–7pm/)).toBeNull();
 expect(screen.getByRole('button',{name:'8pm–9pm: 1 games'})).toBeTruthy();
 expect(within(screen.getByRole('group',{name:'Games by hour'})).getAllByRole('button')).toHaveLength(11);
});
it('uses deep-linked periods and offers an honest empty state instead of fabricated charts',()=>{
 state.games=[];
 render(<MemoryRouter initialEntries={['/league-stats?period=week']}><LeagueStats/></MemoryRouter>);
 expect(screen.getByRole('heading',{name:'No completed games this week'})).toBeTruthy();
 expect(screen.queryByRole('group',{name:'Games by weekday'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Show all time'}));
 expect(screen.getByRole('heading',{name:'No completed games yet'})).toBeTruthy();
 expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
});
