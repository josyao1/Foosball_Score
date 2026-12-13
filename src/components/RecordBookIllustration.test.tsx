// @vitest-environment jsdom
import {cleanup,render,screen} from '@testing-library/react';
import {afterEach,expect,it} from 'vitest';
import {RecordBookIllustration} from './RecordBookIllustration';
import {buildRecordBook} from '../lib/recordBook';
import type {Game,Rivalry} from '../lib/types';
const rivalry:Rivalry={id:'r',player_a:'Josh',player_b:'Brooks',created_at:''};
const game:Game={id:'g',rivalry_id:'r',revision:1,started_at:'2026-12-01T18:00:00Z',ended_at:'2026-12-01T19:00:00Z',goals:Array.from({length:18},(_,i)=>({id:String(i),actor_side:i<8?'b':'a',rung:i<9?'attacker':'middle',flags:[],elapsed_ms:(i+1)*10000,occurred_at:'2026-12-01T19:00:00Z'}))};
afterEach(cleanup);
function show(id:string,g=game){const record=buildRecordBook([g],[rivalry],[],'all',Date.parse('2026-12-06')) .find(r=>r.id===id)!;return render(<RecordBookIllustration record={record} games={new Map([[g.id,g]])} rivalries={new Map([['r',rivalry]])}/>);}
it('shows one tied rung performance rather than combining both sides',()=>{
 const g:Game={...game,goals:game.goals.map((goal,i)=>({...goal,rung:i<8?'attacker':i<16?'middle':'goalie'}))};
 show('rung',g);
 expect(screen.getAllByRole('img')).toHaveLength(8);
});
it('shows attributed weekly goals and the time played on each daily dial',()=>{
 const result=show('playerGoals');
 expect(screen.getByLabelText('goals, Monday, Tuesday, Wednesday, Thursday, Friday: 0, 10, 0, 0, 0')).toBeTruthy();
 result.unmount();show('weekTime');
 expect(screen.getAllByRole('img').map(dial=>dial.getAttribute('aria-label'))).toEqual(['Mon: 0 min','Tue: 3 min','Wed: 0 min','Thu: 0 min','Fri: 0 min']);
 expect(screen.getByLabelText('Tue: 3 min').textContent).toContain('0:03');
});
it('includes games outside work hours in daily activity',()=>{
 show('dayGames',{...game,started_at:'2026-12-01T06:00:00Z',ended_at:'2026-12-01T07:00:00Z'});
 expect(screen.getByLabelText('Games by Pacific hour, 11 pm: 1').children).toHaveLength(24);
 expect(screen.getByText('Peak · 11 pm PT · 1 game per hour')).toBeTruthy();
});

it('shows only an active weekend day, including Sunday without Saturday',()=>{
 const sunday={...game,started_at:'2026-11-29T18:00:00Z',ended_at:'2026-11-29T19:00:00Z'};
 show('weekGames',sunday);
 expect(screen.queryByText('Sat')).toBeNull();
 expect(screen.getByText('Sun')).toBeTruthy();
 expect(screen.getAllByRole('img').map(day=>day.getAttribute('aria-label'))).toEqual(['Mon: 0 games','Tue: 0 games','Wed: 0 games','Thu: 0 games','Fri: 0 games','Sun: 1 game']);
});
it('shows the actual opponent and winning score for each streak game',()=>{
 const second:Game={...game,id:'second',ended_at:'2026-12-02T19:00:00Z',rivalry_id:'other',goals:game.goals.map(g=>({...g,actor_side:g.actor_side==='a'?'b':'a'}))};
 const other:Rivalry={id:'other',player_a:'Chris and Kevin',player_b:'Josh',created_at:'',members:{a:[{id:'chris',name:'Chris',created_at:''},{id:'kevin',name:'Kevin',created_at:''}],b:[{id:'josh',name:'Josh',created_at:''}]}};
 const games=[game,second],rivalries=[rivalry,other];
 const record=buildRecordBook(games,rivalries,[],'all',Date.parse('2026-12-06')).find(r=>r.id==='streak')!;
 render(<RecordBookIllustration record={record} games={new Map(games.map(g=>[g.id,g]))} rivalries={new Map(rivalries.map(r=>[r.id,r]))}/>);
 expect(screen.getByRole('img',{name:'Win 1 over Brooks: 10–8'})).toBeTruthy();
 expect(screen.getByRole('img',{name:'Win 2 over Chris & Kevin: 10–8'})).toBeTruthy();
 expect(screen.getByRole('img',{name:'Win 2 over Chris & Kevin: 10–8'}).querySelectorAll('.player-jersey')).toHaveLength(2);
 expect(screen.queryByText('W')).toBeNull();
});
