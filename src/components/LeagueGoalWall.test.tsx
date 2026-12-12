// @vitest-environment jsdom
import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,expect,it} from 'vitest';
import {LeagueGoalWall} from './LeagueGoalWall';
import type {Game,Rivalry} from '../lib/types';
const rivals:Rivalry[]=[{id:'r',player_a:'Josh',player_b:'Brooks',created_at:''}];
const game:Game={id:'g',rivalry_id:'r',revision:1,started_at:'2026-12-01T20:00:00Z',ended_at:'2026-12-01T20:10:00Z',goals:[{id:'one',actor_side:'a',rung:'attacker',flags:[],elapsed_ms:60000,occurred_at:''},{id:'two',actor_side:'b',rung:'goalie',flags:['bank'],elapsed_ms:120000,occurred_at:''}]};
const originalShow=Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype,'showModal'),originalClose=Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype,'close');
afterEach(()=>{cleanup();for(const [key,descriptor] of [['showModal',originalShow],['close',originalClose]] as const){if(descriptor)Object.defineProperty(HTMLDialogElement.prototype,key,descriptor);else Reflect.deleteProperty(HTMLDialogElement.prototype,key);}});
it('renders every goal with a jersey inside its correctly colored ball, supports keyboard navigation and opens its game',()=>{
 Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function(this:HTMLDialogElement){this.setAttribute('open','');}});
 Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:function(this:HTMLDialogElement){this.removeAttribute('open');}});
 const view=render(<MemoryRouter><LeagueGoalWall games={[game]} rivalries={rivals} players={[]}/></MemoryRouter>);
 const list=screen.getByRole('list',{name:'Goals, newest first'}),buttons=within(list).getAllByRole('button');
 expect(buttons).toHaveLength(2);expect(buttons[0].getAttribute('aria-label')).toContain('Brooks');
 const uses=buttons[0].querySelectorAll('svg use');expect(uses).toHaveLength(2);
 expect(uses[0].getAttribute('href')).toContain('ball-bank');expect(uses[1].getAttribute('href')).toContain('jersey');
 expect(view.container.querySelectorAll('symbol[id*="jersey"]')).toHaveLength(2);
 buttons[0].focus();fireEvent.keyDown(buttons[0],{key:'ArrowRight'});expect(document.activeElement).toBe(buttons[1]);
 fireEvent.click(buttons[0]);
 const detail=within(screen.getByRole('dialog',{name:'Goal 1'}));
 expect(detail.getByRole('heading',{name:'Brooks'})).toBeTruthy();
 expect(detail.getByRole('link',{name:'View game'}).getAttribute('href')).toBe('/game/g');
});

it('keeps a large wall bounded and supports keyboard jumps to unmounted goals',()=>{
 const goals=Array.from({length:5000},(_,i)=>({...game.goals[0],id:String(i),elapsed_ms:i}));
 render(<MemoryRouter><LeagueGoalWall games={[{...game,goals}]} rivalries={rivals} players={[]}/></MemoryRouter>);
 const list=screen.getByRole('list',{name:'Goals, newest first'});
 const preview=list.childElementCount;
 expect(preview).toBeLessThan(100);
 const toggle=screen.getByRole('button',{name:/Show all/});
 expect(list.nextElementSibling).toBe(toggle);
 fireEvent.click(toggle);
 expect(list.childElementCount).toBeGreaterThan(preview);
 expect(list.childElementCount).toBeLessThan(500);
 fireEvent.keyDown(within(list).getByRole('button',{name:/^Goal 1:/}),{key:'End'});
 expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Goal 5000:/);
 expect(list.childElementCount).toBeLessThan(500);
 fireEvent.keyDown(document.activeElement!,{key:'Home'});
 expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Goal 1:/);
 fireEvent.click(screen.getByRole('button',{name:/Show fewer/}));
 expect(list.childElementCount).toBe(preview);
 expect(document.activeElement).toBe(toggle);
 fireEvent.click(toggle);
 fireEvent.click(screen.getByRole('button',{name:/Back to preview/}));
 expect(list.childElementCount).toBe(preview);
});
