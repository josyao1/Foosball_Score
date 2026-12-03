// @vitest-environment jsdom
import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,expect,it} from 'vitest';
import {ProfileMatchups} from './ProfileMatchups';
import {fullPlayerProfile} from '../lib/playerProfile';
import type {Game,Rivalry} from '../lib/types';
const p=(id:string)=>({id,name:id,created_at:''});
const rs:Rivalry[]=[{id:'solo',player_a:'josh',player_b:'andrew',created_at:'',members:{a:[p('josh')],b:[p('andrew')]}},{id:'team',player_a:'josh and brooks',player_b:'andrew',created_at:'',members:{a:[p('josh'),p('brooks')],b:[p('andrew')]}}];
const g=(id:string,rivalry_id:string,seq:string):Game=>({id,rivalry_id,revision:1,started_at:'2026-01-01',ended_at:'2026-01-02',goals:[...seq].map((side,i)=>({id:String(i),actor_side:side as 'a'|'b',rung:'attacker',flags:[],elapsed_ms:i*1000,occurred_at:''}))});
afterEach(cleanup);
it('shows distinct detailed partner facts, unknown scorers and clickable recent results',()=>{
 const m=fullPlayerProfile([g('team','team','aaaabb'),g('solo','solo','aabbb')],rs,[],'josh',Date.now())!;
 render(<MemoryRouter><ProfileMatchups player={m.player} data={m.chemistry} entries={m.entries} rivalries={rs}/></MemoryRouter>);
 expect(screen.getByText('4 goals unassigned')).toBeTruthy();expect(screen.getByText('+2')).toBeTruthy();
 expect(screen.getByText('4 for · 2 against')).toBeTruthy();expect(screen.getByText('1W–0L')).toBeTruthy();
 expect(screen.getByRole('link',{name:/Won 4–2/}).getAttribute('href')).toBe('/game/team');
 fireEvent.click(screen.getByRole('button',{name:'1v1 opponents'}));
 expect(screen.queryByText('4 goals unassigned')).toBeNull();expect(screen.getByText('2 for · 3 against')).toBeTruthy();
 expect(screen.getByRole('link',{name:/Lost 2–3/}).getAttribute('href')).toBe('/game/solo');
 fireEvent.click(screen.getByRole('button',{name:'Team opponents'}));
 expect(screen.getByText('4 for · 2 against')).toBeTruthy();
 expect(screen.getByText('Includes 2v2 and 1v2 games against andrew.')).toBeTruthy();
});
it('keeps later people accessible and bounds the picker to four choices',()=>{
 const rivals=Array.from({length:6},(_,i)=>({...rs[0],id:`r${i}`,members:{a:[p('josh')],b:[p(`person${i}`)]}}));
 const m=fullPlayerProfile(rivals.map(r=>g(r.id,r.id,'aaaabb')),rivals,[],'josh',Date.now())!;
 render(<MemoryRouter><ProfileMatchups player={m.player} data={m.chemistry} entries={m.entries} rivalries={rivals}/></MemoryRouter>);
 const picker=within(screen.getByRole('group',{name:'Choose a matchup'}));expect(picker.getAllByRole('button')).toHaveLength(4);
 fireEvent.click(screen.getByRole('button',{name:'Next matchup people'}));expect(picker.getAllByRole('button')).toHaveLength(2);
 expect(screen.getByText('5–6 of 6')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Partners'}));expect(screen.getByText('Play with a teammate to start building a partnership.')).toBeTruthy();
});
