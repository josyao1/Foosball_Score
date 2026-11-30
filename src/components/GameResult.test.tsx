// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { GameAchievementProvider } from './GameAchievements';
import { GameResult } from './GameResult';
import type { Game, Rivalry } from '../lib/types';
vi.mock('./MatchTicketActions',()=>({MatchTicketActions:()=>null}));
vi.mock('./TicketAchievements',()=>({TicketAchievements:()=>null}));
afterEach(cleanup);
it('shows table-wide milestones in finished results',()=>{
 const rivalry:Rivalry={id:'r',player_a:'josh',player_b:'andrew',created_at:'2026-01-01'};
 const games:Game[]=Array.from({length:50},(_,i)=>({id:String(i),rivalry_id:'r',revision:1,started_at:'2026-11-01T18:00:00Z',ended_at:new Date(Date.UTC(2026,10,1,18,i)).toISOString(),goals:Array.from({length:5},(_,j)=>({id:`${i}-${j}`,actor_side:'a',rung:'attacker',flags:[],elapsed_ms:j*1000,occurred_at:'2026-11-01T18:00:00Z'}))}));
 render(<GameAchievementProvider games={games} rivalries={[rivalry]}><GameResult game={games[49]} rivalry={rivalry} animate={false}/></GameAchievementProvider>);
 expect(screen.getByText('The 50th game in foosball history.')).toBeTruthy();
 expect(screen.getByText('The 250th goal in foosball history was scored in this game.')).toBeTruthy();
});
it('shows a career milestone on the game where the player crossed it',()=>{
 const rivalry:Rivalry={id:'r',player_a:'josh',player_b:'andrew',created_at:'2026-01-01'};
 const make=(id:string,count:number,day:string):Game=>({id,rivalry_id:'r',revision:1,started_at:`2026-11-${day}T18:00:00Z`,ended_at:`2026-11-${day}T18:10:00Z`,goals:Array.from({length:count},(_,i)=>({id:`${id}-${i}`,actor_side:'a',rung:'attacker',flags:[],elapsed_ms:i*1000,occurred_at:'2026-11-01T18:00:00Z'}))});
 const prior=make('prior',98,'01'),cross=make('cross',5,'02'),next=make('next',3,'03');
 const display=(game:Game)=><GameAchievementProvider games={[prior,cross,next]} rivalries={[rivalry]}><GameResult game={game} rivalry={rivalry} animate={false}/></GameAchievementProvider>;
 const view=render(display(cross));
 expect(screen.getByText('josh reached 100 career goals.')).toBeTruthy();
 view.rerender(display(next));
 expect(screen.queryByLabelText('Game milestones')).toBeNull();
});
