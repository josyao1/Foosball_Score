// @vitest-environment jsdom
import { it,expect,afterEach,vi } from 'vitest';
import { cleanup,fireEvent,render,screen,within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { RecentGames,recentGames,gameHistory,GameHistoryList,filterGameHistory } from './RecentGames';
import type { Game,Rivalry } from '../lib/types';
import { selectProfile } from '../lib/profile';
import { eloRatings } from '../lib/elo';
import { GameHistory as GameHistoryPage } from '../pages/GameHistory';
vi.mock('../lib/store',()=>({useStore:()=>({games,rivalries:[r,{...r,id:'s',player_a:'Cy'}]})}));
afterEach(cleanup);
const r:Rivalry={id:'r',player_a:'Ada',player_b:'Bea',created_at:''};
const games:Game[]=Array.from({length:7},(_,i)=>({id:`g${i}`,rivalry_id:i%2?'r':'s',revision:1,started_at:`2026-11-10T18:0${i}:00Z`,ended_at:`2026-11-10T18:0${i}:40Z`,goals:[{id:`goal${i}`,actor_side:'b',rung:'goalie',flags:[],elapsed_ms:40000,occurred_at:''}]}));
it('matches singles and team members by name without case or surrounding-space sensitivity',()=>{
 const team:Rivalry={...r,id:'team',player_a:'Ada and Dee',members:{a:[{id:'ada',name:'Ada',created_at:''},{id:'dee',name:'Dee',created_at:''}],b:[{id:'bea',name:'Bea',created_at:''}]}};
 const history=gameHistory([...games,{...games[0],id:'team-game',rivalry_id:'team'}],[r,{...r,id:'s',player_a:'Cy'},team]);
 expect(filterGameHistory(history,' ADA ').map(entry=>entry.game.id)).toEqual(['g5','g3','g1','team-game']);
 expect(filterGameHistory(history,'Ada & Dee')).toHaveLength(1);
 expect(filterGameHistory(history,'Ada vs Dee')).toHaveLength(0);
 expect(filterGameHistory(history,'Ada Dee')).toHaveLength(1);
 expect(filterGameHistory(history,'Dee vs Bea')).toHaveLength(1);
 expect(filterGameHistory(history,'dee').map(entry=>entry.game.id)).toEqual(['team-game']);
});
it('shows the latest five completed games across all rivalries with date, duration, score and links',()=>{
 render(<MemoryRouter><RecentGames games={[...games,{...games[6],id:'live',ended_at:null}]} rivalries={[r,{...r,id:'s',player_a:'Cy'}]}/></MemoryRouter>);
 const feed=within(screen.getByRole('region',{name:'Recent games'}));
 expect(feed.queryByRole('searchbox')).toBeNull();
 expect(feed.getByRole('link',{name:'See all'}).getAttribute('href')).toBe('/games');
 expect(within(feed.getByRole('list')).getAllByRole('link').map(a=>a.getAttribute('href'))).toEqual(['g6','g5','g4','g3','g2'].map(id=>`/game/${id}`));
 expect(feed.getAllByText('0:40')).toHaveLength(5);
 expect(feed.getAllByText(/PST/)).toHaveLength(5);
 expect(feed.getAllByText('Cy').length).toBeGreaterThan(0);
 expect(feed.getAllByText('Ada').length).toBeGreaterThan(0);
});
it('shows one per-player swing, preserves unequal changes, and leaves unrated rows alone',()=>{
 const finished=games.slice(0,3).map(game=>({...game,rivalry_id:r.id}));
 const {impacts}=eloRatings(finished,[r],[],'all',Date.parse('2026-11-11'));
 for(const [id,loss,gain] of [['g0',-5.8,5.8],['g1',-5.1,7.8]] as const) {
   const [a,b]=impacts.get(id)!.changes;
   a.delta=loss;
   b.delta=gain;
 }
 impacts.delete('g2');
 render(<MemoryRouter><GameHistoryList entries={gameHistory(finished,[r])} impacts={impacts}/></MemoryRouter>);
 const [unrated,unequal,equal]=screen.getAllByRole('listitem');
 expect(unrated.textContent).not.toContain('Elo');
 expect(equal.textContent?.match(/Elo ±5\.8/g)).toHaveLength(1);
 expect(within(unequal).getByLabelText('Ada Elo −5.1').textContent).toBe('Elo −5.1');
 expect(within(unequal).getByLabelText('Bea Elo +7.8').textContent).toBe('Elo +7.8');
 expect(unequal.textContent).not.toContain('±');
});
it('opens full history with the player search applied and restores every game when cleared',()=>{
 render(<MemoryRouter initialEntries={['/games?player=Ada']}><GameHistoryPage/></MemoryRouter>);
 expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('Ada');
 expect(within(screen.getByRole('list')).getAllByRole('link').map(a=>a.getAttribute('href'))).toEqual(['/game/g5','/game/g3','/game/g1']);
 expect(screen.getByText('3 games')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Clear player search'}));
 expect(within(screen.getByRole('list')).getAllByRole('link')).toHaveLength(7);
 expect(screen.getByText('7 games')).toBeTruthy();
 fireEvent.change(screen.getByRole('searchbox'),{target:{value:'Nobody'}});
 expect(screen.getByRole('status').textContent).toContain('No games');
 expect(screen.queryByRole('list')).toBeNull();
});
it('opens and focuses the compact search, then closes it and restores the full history',()=>{
 render(<MemoryRouter><GameHistoryPage/></MemoryRouter>);
 const toggle=screen.getByRole('button',{name:'Search players'});
 expect(toggle.getAttribute('aria-expanded')).toBe('false');
 fireEvent.click(toggle);
 const search=screen.getByRole('searchbox');
 expect(document.activeElement).toBe(search);
 fireEvent.change(search,{target:{value:'Ada'}});
 expect(within(screen.getByRole('list')).getAllByRole('link')).toHaveLength(3);
 fireEvent.click(screen.getByRole('button',{name:'Close player search'}));
 expect(screen.getByRole('button',{name:'Search players'}).getAttribute('aria-expanded')).toBe('false');
 expect(within(screen.getByRole('list')).getAllByRole('link')).toHaveLength(7);
});
it('excludes deleted games, archived parents and orphan games; empty state takes no space',()=>{
 const parents=[r,{...r,id:'s',deleted_at:'2026-11-10'}];
 expect(recentGames(games.map(g=>({...g,deleted_at:g.id==='g5'?'2026-11-10':null})),parents).map(x=>x.game.id)).toEqual(['g3','g1']);
 render(<MemoryRouter><RecentGames games={games} rivalries={[]}/></MemoryRouter>);
 expect(screen.queryByRole('region')).toBeNull();
});
it('keeps all finished games in history and sorts without mutating the input',()=>{
 const before=games.map(g=>g.id);
 expect(gameHistory(games,[r,{...r,id:'s'}]).map(entry=>entry.game.id)).toEqual(['g6','g5','g4','g3','g2','g1','g0']);
 expect(games.map(g=>g.id)).toEqual(before);
});

it('stamps the current all-time top twenty with a quieter second tier',()=>{
 const classics:Game[]=Array.from({length:22},(_,i)=>{
   const started_at=new Date(Date.parse('2026-11-10T18:00:00Z')+i*3600000).toISOString();
   return {...games[0],id:`classic-${i}`,rivalry_id:'r',started_at,ended_at:new Date(Date.parse(started_at)+600000).toISOString(),
     goals:[...Array(10)].map((_,n)=>({...games[0].goals[0],id:`goal-${n}`,actor_side:'a' as const,elapsed_ms:(n+1)*30000,occurred_at:started_at}))};
 });
 const view=render(<MemoryRouter><RecentGames games={classics} rivalries={[r]}/></MemoryRouter>);
 expect(screen.getAllByRole('img',{name:/Hall of Fame/}).map(el=>el.getAttribute('aria-label'))).toEqual(['Hall of Fame #20','Hall of Fame #19','Hall of Fame #18']);
 view.unmount();
 const history=render(<MemoryRouter><section className="recent-results"><GameHistoryList entries={gameHistory(classics,[r])}/></section></MemoryRouter>);
 expect(screen.getAllByRole('img',{name:/Hall of Fame/})).toHaveLength(20);
 expect(screen.getByRole('img',{name:'Hall of Fame #11'}).classList.contains('recent-rank-stamp-subtle')).toBe(true);
 expect(screen.getByRole('img',{name:'Hall of Fame #10'}).classList.contains('recent-rank-stamp-subtle')).toBe(false);
 expect(screen.queryByRole('img',{name:'Hall of Fame #21'})).toBeNull();
 const updated=classics.map(g=>g.id==='classic-0'?{...g,deleted_at:'2026-11-17'}:g);
 history.rerender(<MemoryRouter><section className="recent-results"><GameHistoryList entries={gameHistory(updated,[r])}/></section></MemoryRouter>);
 expect(screen.getByRole('img',{name:'Hall of Fame #1'}).closest('a')?.getAttribute('href')).toBe('/game/classic-1');
 expect(screen.getByRole('img',{name:'Hall of Fame #10'}).closest('a')?.getAttribute('href')).toBe('/game/classic-10');
});

it('loads history in batches while searching the full list including older games',()=>{
 const extra=Array.from({length:50},(_,i)=>({...games[0],id:'extra'+i,ended_at:'2026-11-12T19:00:00Z'}));
 games.push(...extra);
 try {
   render(<MemoryRouter><GameHistoryPage/></MemoryRouter>);
   expect(screen.getByText('57 games')).toBeTruthy();
   expect(screen.getAllByRole('listitem')).toHaveLength(24);
   fireEvent.click(screen.getByRole('button',{name:'Show more games'}));
   expect(screen.getAllByRole('listitem')).toHaveLength(48);
   fireEvent.change(screen.getByRole('searchbox'),{target:{value:'Ada'}});
   expect(screen.getAllByRole('listitem')).toHaveLength(3);
   expect(screen.queryByRole('button',{name:'Show more games'})).toBeNull();
   fireEvent.click(screen.getByRole('button',{name:'Clear player search'}));
   expect(screen.getAllByRole('listitem')).toHaveLength(24);
 } finally { games.splice(-extra.length); }
});
it('groups personal results by Pacific day and ignores old week links across midnight',()=>{
 selectProfile('ada');
 games.push({...games[1],id:'late',started_at:'2026-11-09T07:55:00Z',ended_at:'2026-11-09T07:59:00Z'});
 try {
   render(<MemoryRouter initialEntries={['/games?week=2026-11-02']}><GameHistoryPage/></MemoryRouter>);
   fireEvent.click(screen.getByRole('button',{name:'Mine'}));
   expect(screen.getByText('0W–3L')).toBeTruthy();
   expect(screen.getByText('Sun, Nov 8, 2026')).toBeTruthy();
   expect(screen.queryByLabelText('Week of play')).toBeNull();
   expect(screen.getAllByRole('listitem')).toHaveLength(4);
   expect(screen.getByText('0W–1L')).toBeTruthy();
   fireEvent.click(screen.getByRole('button',{name:'Tournament'}));
   expect(screen.getByRole('status').textContent).toContain('No games');
   fireEvent.click(screen.getByRole('button',{name:'Show all games'}));
   expect(screen.getAllByRole('listitem')).toHaveLength(8);
 } finally { cleanup(); games.pop(); selectProfile(null); }
});
