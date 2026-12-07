// @vitest-environment jsdom
import { cleanup,fireEvent,render,screen,within } from '@testing-library/react';
import { afterEach,expect,it,vi } from 'vitest';
import { ManageGoals } from './ManageGoals';
import type { Game,Rivalry } from '../lib/types';
const rivalry:Rivalry={id:'r',player_a:'Josh',player_b:'Brooks',created_at:''};
const game:Game={id:'g',rivalry_id:'r',revision:1,started_at:'',ended_at:null,goals:[{id:'1',actor_side:'a',rung:'goalie',elapsed_ms:5000,occurred_at:'',flags:[]},{id:'2',actor_side:'b',rung:'middle',elapsed_ms:10000,occurred_at:'',flags:['own_goal']}]};
afterEach(cleanup);
it('lists newest first with running scores and passes the exact selected goal to edit/delete',()=>{
 const edit=vi.fn(),remove=vi.fn();
 render(<ManageGoals game={game} rivalry={rivalry} disabled={false} onEdit={edit} onRemove={remove}/>);
 fireEvent.click(screen.getByText('Manage goals'));
 const rows=screen.getAllByRole('listitem');
 expect(within(rows[0]).getByText('Brooks')).toBeTruthy();
 expect(within(rows[0]).getByText('Point to Josh')).toBeTruthy();
 expect(within(rows[0]).getByText('2–0')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Edit goal 2 by Brooks'}));
 fireEvent.click(screen.getByRole('button',{name:'Delete goal 1 by Josh'}));
 expect(edit).toHaveBeenCalledWith(game.goals[1]);expect(remove).toHaveBeenCalledWith(game.goals[0]);
});
it('prevents repeat edits while a save is pending',()=>{
 render(<ManageGoals game={game} rivalry={rivalry} disabled onEdit={vi.fn()} onRemove={vi.fn()}/>);
 fireEvent.click(screen.getByText('Manage goals'));
 expect(screen.getAllByRole('button').every(button=>(button as HTMLButtonElement).disabled)).toBe(true);
});
