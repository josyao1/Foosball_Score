// @vitest-environment jsdom
import {cleanup,render,screen,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,expect,it} from 'vitest';
import {ProfileArchrival,ProfileBestGames,ProfileRecentGames} from './ProfileOverview';
import {ProfileEfficiency} from './ProfileInsights';
import {fullPlayerProfile} from '../lib/playerProfile';
import type {Game,Rivalry} from '../lib/types';
const rivals:Rivalry[]=[{id:'solo',player_a:'Josh',player_b:'Brooks',created_at:''},{id:'team',player_a:'Josh and Brooks',player_b:'Andrew',created_at:''}];
const game=(id:string,rivalry_id:string,sequence:string):Game=>({id,rivalry_id,revision:1,started_at:'2026-12-01T19:00:00Z',ended_at:'2026-12-01T19:05:00Z',goals:[...sequence].map((side,i)=>({id:String(i),actor_side:side as 'a'|'b',rung:'attacker',flags:[],elapsed_ms:(i+1)/sequence.length*300000,occurred_at:''}))});
const now=Date.parse('2026-12-02T20:00:00Z');
afterEach(cleanup);
it('chooses the most evenly matched strict 1v1 opponent, then the larger history for ties',()=>{
 const opponents:Rivalry[]=[...rivals,{id:'andrew',player_a:'Josh',player_b:'Andrew',created_at:''},{id:'chris',player_a:'Chris',player_b:'Josh',created_at:''}];
 const games=[...Array.from({length:6},(_,i)=>game(`b${i}`,'solo','aaaaaaaaaab')),game('a1','andrew','aaaaaaaaaab'),game('a2','andrew','abbbbbbbbbb'),...Array.from({length:4},(_,i)=>game(`c${i}`,'chris',i%2?'aaaaaaaaaab':'abbbbbbbbbb')),...Array.from({length:10},(_,i)=>game(`t${i}`,'team',i%2?'aaaaaaaaaab':'abbbbbbbbbb'))];
 const model=fullPlayerProfile(games,opponents,[],'josh',now)!;
 render(<MemoryRouter><ProfileArchrival model={model}/></MemoryRouter>);
 const rival=screen.getByRole('link',{name:'View 1v1 archrival Chris'});
 expect(rival.getAttribute('href')).toBe('/rivalry/chris');
 expect(rival.textContent).toContain('2W–2L');
 expect(rival.textContent).toContain('4 games · closest matchup');
});
it('prefers a long nearly even rivalry over a tiny perfect tie without rewarding lopsided volume',()=>{
 const opponents:Rivalry[]=[...rivals,{id:'chris',player_a:'Josh',player_b:'Chris',created_at:''},{id:'andrew',player_a:'Josh',player_b:'Andrew',created_at:''}];
 const games=[...Array.from({length:45},(_,i)=>game(`b${i}`,'solo',i<22?'aaaaaaaaaab':'abbbbbbbbbb')),
  ...Array.from({length:4},(_,i)=>game(`c${i}`,'chris',i<2?'aaaaaaaaaab':'abbbbbbbbbb')),
  ...Array.from({length:100},(_,i)=>game(`a${i}`,'andrew',i<80?'aaaaaaaaaab':'abbbbbbbbbb'))];
 const model=fullPlayerProfile(games,opponents,[],'josh',now)!;
 render(<MemoryRouter><ProfileArchrival model={model}/></MemoryRouter>);
 const rival=screen.getByRole('link',{name:'View 1v1 archrival Brooks'});
 expect(rival.textContent).toContain('22W–23L');
 expect(rival.textContent).toContain('45 games');
});
it('does not invent an archrival from draws or team-only games',()=>{
 const model=fullPlayerProfile([game('draw','solo','ab'),game('team','team','aaab')],rivals,[],'josh',now)!;
 render(<MemoryRouter><ProfileArchrival model={model}/></MemoryRouter>);
 expect(screen.getByText('No decided 1v1 games yet')).toBeTruthy();
 expect(screen.queryByRole('link')).toBeNull();
});
it('illustrates true solo records and links results while keeping team records out of personal bests',()=>{
 const model=fullPlayerProfile([game('comeback','solo','bbbbbaaaaaaaaaa'),game('team','team','aaaaaaaaaaaaaaaaaaaa')],rivals,[],'josh',now)!;
 const view=render(<MemoryRouter><ProfileBestGames model={model} rivalries={rivals}/><ProfileRecentGames model={model} rivalries={rivals}/></MemoryRouter>);
 expect(screen.getByRole('link',{name:'View biggest run game'}).getAttribute('href')).toBe('/game/comeback');
 expect(view.container.querySelectorAll('.home-best-goal-trail svg')).toHaveLength(10);
 expect(view.container.querySelector('.home-best-recovery-line')).toBeTruthy();expect(view.container.querySelector('.home-best-stopwatch')).toBeTruthy();
 expect(within(screen.getByRole('list',{name:'Josh recent games'})).getAllByRole('link')).toHaveLength(2);
 expect(screen.getByRole('link',{name:'Won 10–5 vs Brooks. View game'}).getAttribute('href')).toBe('/game/comeback');
});
it('adds own-goal rates without crediting them as scoring pace and removes the explanatory footer',()=>{
 const solo=game('own','solo','aabb');solo.goals[0].flags=['own_goal'];
 const team=game('team','team','aaaa');team.goals.forEach(goal=>{goal.flags=['own_goal'];});
 const model=fullPlayerProfile([solo,team],rivals,[],'josh',now)!;
 const view=render(<ProfileEfficiency model={model}/>);
 expect(model.efficiency).toMatchObject({goals:1,ownGoals:1,ms:300000});
 const own=view.container.querySelector('.profile-special-rates > div:last-child')!;
 expect(own.textContent).toContain('50.0%');expect(own.textContent).toContain('2.00 per 10 minutes');
 expect(screen.queryByText('What these rates measure')).toBeNull();expect(screen.queryByText(/timed solo games/)).toBeNull();
});
it('keeps empty records honest without fabricated visuals or invalid percentages',()=>{
 const model=fullPlayerProfile([],rivals,[{id:'josh',name:'Josh',created_at:''}],'josh',now)!;
 const view=render(<MemoryRouter><ProfileBestGames model={model} rivalries={rivals}/><ProfileEfficiency model={model}/></MemoryRouter>);
 expect(screen.getAllByText('No qualifying game yet')).toHaveLength(3);
 expect(view.container.textContent).not.toMatch(/NaN|Infinity/);expect(view.container.querySelector('.home-best-stopwatch')).toBeNull();
});
