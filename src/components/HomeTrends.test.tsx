// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { HomeTrends } from './HomeTrends';
import { selectProfile } from '../lib/profile';
import type { Game, Rivalry } from '../lib/types';
const now=Date.parse('2026-12-02T20:00:00Z');
const r:Rivalry={id:'r',player_a:'Josh',player_b:'Chris',created_at:''};
const state={players:[],rivalries:[r],games:[] as Game[]};
vi.mock('../lib/store',()=>({useStore:()=>state}));
afterEach(()=>{cleanup();selectProfile(null);state.games=[];});
it('updates charts, totals and history link with the selected player without premature trend claims',()=>{
 selectProfile('josh');
 state.games=[{id:'g',rivalry_id:'r',revision:1,started_at:'2026-12-01T19:00:00Z',ended_at:'2026-12-01T20:00:00Z',goals:[...'aab'].map((side,i)=>({id:String(i),actor_side:side as 'a'|'b',rung:'goalie',flags:[],elapsed_ms:(i+1)*60000,occurred_at:'2026-12-01T19:00:00Z'}))}];
 render(<MemoryRouter><HomeTrends now={now}/></MemoryRouter>);
 expect(screen.getAllByText('Last 1 solo game')).toHaveLength(2);
 expect(screen.getByText('0.67')).toBeTruthy();expect(screen.getByText('67%', { selector: 'strong' })).toBeTruthy();
 expect(screen.getByText('Comparisons begin after 10 solo games.')).toBeTruthy();
 expect(screen.queryByText('vs previous five')).toBeNull();
 expect(screen.queryByText(/Change vs previous 5 solo games/)).toBeNull();
 expect(within(screen.getByText('Goalie').closest('div')!).getByText('100%')).toBeTruthy();
 expect(screen.getAllByRole('img')).toHaveLength(2);
 act(()=>selectProfile('chris'));
 expect(screen.getByText('0.33')).toBeTruthy();expect(screen.getByText('33%', { selector: 'strong' })).toBeTruthy();
 expect(screen.getByRole('link',{name:'View your game history'}).getAttribute('href')).toBe('/players/chris/games');
 act(()=>selectProfile(null));expect(screen.queryByRole('region',{name:'Your recent trends'})).toBeNull();
});
it('shows an honest empty state when there are no solo results',()=>{
 selectProfile('josh');render(<MemoryRouter><HomeTrends now={now}/></MemoryRouter>);
 expect(screen.getByText(/after your first solo game/)).toBeTruthy();expect(screen.queryAllByRole('img')).toHaveLength(0);
});

function trendGame(index:number, own:number, against=4):Game {
 const ended_at=new Date(now-index*86400000).toISOString();
 const seq='a'.repeat(own)+'b'.repeat(against);
 return {id:String(index),rivalry_id:'r',revision:1,started_at:ended_at,ended_at,goals:[...seq].map((side,i)=>({id:String(i),actor_side:side as 'a'|'b',rung:'attacker',flags:[],elapsed_ms:(i+1)/seq.length*60000,occurred_at:ended_at}))};
}
it('plots the same aggregate comparison as the figures even when the latest individual games are falling',()=>{
 selectProfile('josh');state.games=Array.from({length:10},(_,i)=>trendGame(i,i<5?i+4:2));
 render(<MemoryRouter><HomeTrends now={now}/></MemoryRouter>);
 const chart=screen.getByRole('img',{name:'Goals per minute: previous five 2, current 6'});
 const points=chart.querySelectorAll('.home-trend-sample');
 expect(points).toHaveLength(6);
 expect(Number(points[5].getAttribute('cy'))).toBeLessThan(Number(points[0].getAttribute('cy')));
 expect(screen.queryByText('Older → latest')).toBeNull();
});
it('shows a direction for every rung, treating small shifts as roughly unchanged',()=>{
 selectProfile('josh');
 state.games=Array.from({length:10},(_,i)=>{
  const g=trendGame(i,50);
  const counts=i<5?[30,8,10,2]:[20,9,11,10];
  const rungs=counts.flatMap((count,j)=>Array(count).fill((['attacker','middle','defender','goalie'] as const)[j]));
  g.goals.forEach((goal,j)=>{if(goal.actor_side==='a')goal.rung=rungs[j];});return g;
 });
 render(<MemoryRouter><HomeTrends now={now}/></MemoryRouter>);
 expect(screen.getByRole('img',{name:'Attacker share up versus previous five games'}).textContent).toBe('↑');
 expect(screen.getByRole('img',{name:'Goalie share down versus previous five games'}).textContent).toBe('↓');
 expect(screen.getByRole('img',{name:/Middle share roughly unchanged/}).textContent).toBe('=');
 expect(screen.getByRole('img',{name:/Defender share roughly unchanged/}).textContent).toBe('=');
 expect(screen.queryByText(/previous → latest/)).toBeNull();
 expect(screen.getAllByText('Last 5 solo games')).toHaveLength(2);
 expect(screen.getByText('+20%')).toBeTruthy();
 expect(screen.getByText('−16%')).toBeTruthy();
 expect(screen.getAllByText('−2%')).toHaveLength(2);
 expect(screen.getByText('+20%').classList.contains('is-up')).toBe(true);
 expect(screen.getByText('−16%').classList.contains('is-down')).toBe(true);
 expect(screen.getByText('Change vs previous 5 solo games')).toBeTruthy();
});
