// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { Compare } from './Compare';
import type { Game, Rivalry } from '../lib/types';
const fixture=vi.hoisted(()=>({players:[],rivalries:[{id:'ab',player_a:'Josh',player_b:'Brooks',created_at:''},{id:'ac',player_a:'Josh',player_b:'Chris',created_at:''},{id:'bc',player_a:'Brooks',player_b:'Chris',created_at:''}] as Rivalry[],games:[] as Game[]}));
vi.mock('../lib/store',()=>({useStore:()=>fixture}));
afterEach(()=>{cleanup();vi.useRealTimers();vi.restoreAllMocks();});
function setup(){
 vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-03T20:00:00Z'));
 fixture.games=[['ab',10,2],['ac',10,8],['bc',6,10]].map(([id,a,b])=>({id:String(id),rivalry_id:String(id),revision:1,started_at:'2026-12-01T20:00:00Z',ended_at:'2026-12-01T20:10:00Z',goals:[...Array(Number(a)).fill('a'),...Array(Number(b)).fill('b')].map((side,i,all)=>({id:String(i),actor_side:side,rung:'attacker',flags:[],elapsed_ms:(i+1)/all.length*600000,occurred_at:''}))}));
 render(<MemoryRouter initialEntries={['/compare?a=josh&b=brooks']}><Compare/></MemoryRouter>);
}
it('switches normalization and scope without changing the selected matchup',()=>{
 setup();
 expect(screen.getByRole('heading',{name:'Against each other'})).toBeTruthy();
 expect(screen.getByLabelText('Latest head-to-head scores').textContent).toContain('10–2');
 fireEvent.click(screen.getByRole('button',{name:'Overall'}));
 fireEvent.click(screen.getByRole('button',{name:/1v1 · All time/}));
 expect(screen.getByRole('button',{name:'Per game'}).getAttribute('aria-pressed')).toBe('true');
 const stats=screen.getByLabelText('Player statistics');
 const goals=()=>Array.from(stats.querySelectorAll('.compare-stat')).find(el=>el.textContent?.includes('Goals'))!;
 expect(goals().textContent).toBe('10.00Goals / game4.00');
 fireEvent.click(screen.getByRole('button',{name:'Totals'}));expect(goals().textContent).toBe('20Goals8');
 fireEvent.click(within(screen.getByRole('navigation',{name:'Comparison view'})).getByRole('button',{name:'Head to head'}));
 expect(goals().textContent).toBe('10Goals2');
 const meeting=within(screen.getByRole('list',{name:'Head-to-head games'})).getByRole('link');
 expect(meeting.getAttribute('href')).toBe('/game/ab');
 expect(meeting.textContent).toContain('Dec 1, 2026 · 12:10 PM');
 expect(meeting.textContent).toContain('10:00');
 expect(meeting.textContent).not.toContain('Brooks');
 expect(within(meeting).getByRole('img',{name:'Josh won'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Swap players'}));
 expect(screen.getByRole('button',{name:'Change left player: Brooks'})).toBeTruthy();
 expect(goals().textContent).toBe('2Goals10');
});
it('expands shared opponents into each player’s real games and handles empty formats',()=>{
 setup();fireEvent.click(screen.getByRole('button',{name:'Common opponents'}));
 expect(screen.getByText('Same opposition')).toBeTruthy();
 const shared=screen.getAllByText('Chris').find(el=>el.closest('summary'))!.closest('details')!;
 expect(shared).toBeTruthy();fireEvent.click(shared.querySelector('summary')!);
 expect(within(screen.getByRole('list',{name:'Josh against Chris'})).getByRole('link').getAttribute('href')).toBe('/game/ac');
 expect(within(screen.getByRole('list',{name:'Brooks against Chris'})).getByRole('link').getAttribute('href')).toBe('/game/bc');
 fireEvent.click(screen.getByRole('button',{name:/1v1 · All time/}));
 fireEvent.click(screen.getByRole('button',{name:'2v2'}));expect(screen.getByText(/No shared opponents/)).toBeTruthy();
});
it('projects different score margins without changing records, and keeps current stakes across period filters',()=>{
 setup();
 fireEvent.click(screen.getByRole('button',{name:'Overall'}));
 fireEvent.click(screen.getByRole('button',{name:/1v1 · All time/}));
 const stakes=screen.getByRole('region',{name:'Hypothetical Elo stakes'});
 const deltas=()=>Array.from(stakes.querySelectorAll('.stakes-scenario strong')).map(el=>el.textContent);
 const close=deltas();
 fireEvent.click(within(stakes).getByRole('button',{name:'10–0 Shutout'}));
 expect(deltas()).not.toEqual(close);
 const shutout=deltas();
 fireEvent.click(screen.getByRole('button',{name:'This week'}));
 expect(deltas()).toEqual(shutout);expect(fixture.games).toHaveLength(3);
 expect(screen.getByRole('img',{name:'Josh against Division 1: 100% wins'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'2v2'}));
 expect(screen.queryByRole('region',{name:'Hypothetical Elo stakes'})).toBeNull();
 expect(screen.queryByText('Across divisions')).toBeNull();
});
it('filters the jersey picker and handles an unmatched query',()=>{
 Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function(this:HTMLDialogElement){this.open=true;}});
 Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:function(this:HTMLDialogElement){this.open=false;}});
 setup();
 fireEvent.click(screen.getByRole('button',{name:'Change left player: Josh'}));
 const picker=screen.getByRole('dialog',{name:'Choose a player'});
 fireEvent.change(within(picker).getByRole('searchbox',{name:'Find player'}),{target:{value:'zzzz'}});
 expect(within(picker).getByText('No players match “zzzz”.')).toBeTruthy();
 fireEvent.change(within(picker).getByRole('searchbox',{name:'Find player'}),{target:{value:'chris'}});
 fireEvent.click(within(picker).getByRole('button',{name:'Chris'}));
 expect(screen.getByRole('button',{name:'Change left player: Chris'})).toBeTruthy();
 expect(screen.queryByRole('dialog')).toBeNull();
});

it('marks advantages for lower conceded goals, avoids ties and keeps identical jerseys distinct',()=>{
 setup();
 const stats=screen.getByLabelText('Player statistics');
 const leader=(label:string)=>within(stats).getByText(label).parentElement!.querySelector('[data-leading]');
 expect(stats.closest('[data-matching-kits]')).toBeTruthy();
 expect(leader('Conceded / game')?.getAttribute('data-side')).toBe('a');
 expect(leader('Own goals / game')).toBeNull();
 expect(leader('Avg. score margin')?.textContent).toBe('+8.0');
 fireEvent.click(screen.getByRole('button',{name:'Swap players'}));
 expect(leader('Conceded / game')?.getAttribute('data-side')).toBe('b');
});
