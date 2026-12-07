// @vitest-environment jsdom
import {act,cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,expect,it,vi} from 'vitest';
import {RecordBook} from './RecordBook';
import type {Game,Rivalry} from '../lib/types';
const state=vi.hoisted(()=>({games:[] as Game[],rivalries:[{id:'r',player_a:'Josh',player_b:'Brooks',created_at:''},{id:'t',player_a:'Josh and Brooks',player_b:'Andrew',created_at:''}] as Rivalry[],record_choices:[]}));
vi.mock('../lib/store',()=>({useStore:()=>state}));
function game(id:string,rivalry='r',date='2026-12-01T20:00:00Z'):Game{
 return {id,rivalry_id:rivalry,revision:1,started_at:'2026-12-01T19:00:00Z',ended_at:date,goals:Array.from({length:18},(_,i)=>({id:`${id}-${i}`,actor_side:i<8?'b':'a',rung:'attacker',flags:[],elapsed_ms:(i+1)*10000,occurred_at:date}))};
}
afterEach(()=>{cleanup();vi.useRealTimers();vi.restoreAllMocks();vi.unstubAllGlobals();state.games=[];});
it('opens tied records and their supporting games, then rebuilds after a correction',()=>{
 HTMLDialogElement.prototype.showModal=function(){this.open=true;};
 HTMLDialogElement.prototype.close=function(){this.open=false;};
 state.games=[game('one'),game('two','r','2026-12-02T20:00:00Z')];
 const view=render(<MemoryRouter><RecordBook/></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:'Quickest win: 3:00'}));
 const dialog=screen.getByRole('dialog',{name:'Quickest win'});
 expect(within(dialog).getByText('2 tied entries')).toBeTruthy();
 fireEvent.click(dialog.querySelector('summary')!);
 expect(within(dialog).getByRole('link',{name:/Josh vs Brooks.*Dec 1, 2026/}).getAttribute('href')).toBe('/game/one');
 state.games=[{...state.games[0],deleted_at:'yes'},state.games[1]];
 view.rerender(<MemoryRouter><RecordBook/></MemoryRouter>);
 expect(within(screen.getByRole('dialog')).getByText('One record holder')).toBeTruthy();
 expect(screen.queryByRole('link',{name:/Dec 1, 2026/})).toBeNull();
});
it('separates match formats and keeps the score-chart destination available',()=>{
 state.games=[game('single'),game('team','t')];
 render(<MemoryRouter><RecordBook/></MemoryRouter>);
 const target=screen.getByRole('combobox',{name:'Record book match format'});
 expect(screen.getByRole('button',{name:'Busiest week: 2'})).toBeTruthy();
 fireEvent.change(target,{target:{value:'singles'}});
 expect(screen.getByRole('button',{name:'Busiest week: 1'})).toBeTruthy();
 fireEvent.change(target,{target:{value:'teams'}});
 expect(screen.getByRole('button',{name:'Quickest win: 3:00'}).textContent).toContain('Josh & Brooks');
 expect(screen.getByRole('link',{name:/Explore Scorigami/}).getAttribute('href')).toBe('/league-stats#scorelines');
});
it('leaves empty records disabled rather than inventing record holders',()=>{
 render(<MemoryRouter><RecordBook/></MemoryRouter>);
 expect(screen.getByRole('button',{name:'Quickest win: no record yet'}).hasAttribute('disabled')).toBe(true);
 expect(screen.queryByText('Latest record set')).toBeNull();
 expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
});
it.each([false,true])('turns desktop leaves with reduced motion = %s and keeps decorative copies out of navigation',reduced=>{
 vi.useFakeTimers();
 vi.stubGlobal('matchMedia',vi.fn((query:string)=>({matches:query.includes('min-width')||reduced,addEventListener:vi.fn(),removeEventListener:vi.fn()})));
 const scroll=vi.fn();Object.defineProperty(HTMLElement.prototype,'scrollTo',{configurable:true,value:scroll});
 const {container}=render(<MemoryRouter><RecordBook/></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:'Next book page'}));
 expect(screen.getByText('3–4 / 8')).toBeTruthy();
 expect(scroll).toHaveBeenCalledWith({left:0,behavior:'instant'});
 const turn=container.querySelector('.book-turn-layer');
 if(reduced)expect(turn).toBeNull();
 else{
   expect(turn?.getAttribute('aria-hidden')).toBe('true');
   expect(turn?.hasAttribute('inert')).toBe(true);
   act(()=>vi.advanceTimersByTime(750));
   expect(container.querySelector('.book-turn-layer')).toBeNull();
 }
 fireEvent.click(screen.getByRole('button',{name:'Previous book page'}));
 expect(screen.getByText('1–2 / 8')).toBeTruthy();
});
