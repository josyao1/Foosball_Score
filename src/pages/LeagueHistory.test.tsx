// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { LeagueHistory } from './LeagueHistory';
import type { Game, Rivalry } from '../lib/types';
const state=vi.hoisted(()=>({games:[] as Game[],rivalries:[{id:'r',player_a:'josh',player_b:'brooks',created_at:'2026-01-01'}] as Rivalry[]}));
vi.mock('../lib/store',()=>({useStore:()=>state}));
afterEach(()=>{cleanup();state.games=[];});
const game=(id:number):Game=>({id:String(id),rivalry_id:'r',revision:1,started_at:`2026-01-${String(id).padStart(2,'0')}T20:00:00Z`,ended_at:`2026-01-${String(id).padStart(2,'0')}T20:10:00Z`,goals:Array.from({length:10},(_,i)=>({id:`${id}-${i}`,actor_side:'a',rung:'attacker',flags:[],elapsed_ms:(i+1)*60000,occurred_at:''}))});
it('groups a game’s firsts, links its source and filters moments by category',()=>{
 state.games=[game(1),game(2)];
 render(<MemoryRouter><LeagueHistory/></MemoryRouter>);
 expect(screen.getByRole('heading',{name:'Archive · League history'})).toBeTruthy();
 expect(screen.getAllByRole('article')).toHaveLength(1);
 expect(screen.getByRole('link',{name:/Open game from/}).getAttribute('href')).toBe('/game/1');
 fireEvent.click(screen.getByRole('button',{name:'Debuts'}));
 expect(screen.queryByText('10–0 makes its debut')).toBeNull();
 expect(screen.queryByRole('combobox')).toBeNull();
 expect(screen.getByText('brooks joins the league')).toBeTruthy();
 expect(screen.getByText('josh joins the league')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Milestones'}));
 expect(screen.getByText('No moments match these filters')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Show all history'}));
 expect(screen.getByText('josh joins the league')).toBeTruthy();
});
it('has an honest empty state and no fabricated impending upset',()=>{
 render(<MemoryRouter><LeagueHistory/></MemoryRouter>);
 expect(screen.getByText('The first chapter is still to come')).toBeTruthy();
 expect(screen.queryByText('Division 2 breaks through')).toBeNull();
});

it('counts only the selected category in each journal chapter',()=>{
 state.games=[game(1)];
 render(<MemoryRouter><LeagueHistory/></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:'Debuts'}));
 expect(screen.getByRole('button',{name:'Debuts'}).getAttribute('aria-pressed')).toBe('true');
 expect(screen.getByRole('heading',{name:/January 2026.*2 moments/})).toBeTruthy();
 expect(screen.getByRole('heading',{name:'brooks joins the league'})).toBeTruthy();
 expect(screen.getByRole('link',{name:/Open game from/}).getAttribute('href')).toBe('/game/1');
});
