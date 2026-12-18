// @vitest-environment jsdom
import {cleanup,render,screen} from '@testing-library/react';
import {afterEach,expect,it} from 'vitest';
import {LiveCrownStakes} from './LiveCrownStakes';
import type {Game,Rivalry} from '../lib/types';

const rivalry:Rivalry={id:'r',player_a:'frank',player_b:'thomas',created_at:''};
const games:Game[]=Array.from({length:10},(_,i)=>({
  id:String(i),rivalry_id:'r',revision:1,started_at:new Date(i*2000).toISOString(),
  ended_at:new Date(i*2000+1000).toISOString(),
  goals:[{id:'goal',actor_side:'a',rung:'middle',flags:[],elapsed_ms:1000,occurred_at:''}],
}));
const props={rivalry,games,rivalries:[rivalry]};
afterEach(cleanup);

it('warns only on challenger match point and clears on deuce or the winning goal',()=>{
  const score=(a:number,b:number)=><LiveCrownStakes {...props} scores={{a,b}}/>;
  const {rerender}=render(score(0,0));
  expect(screen.getByText('frank defends the League, D2, and Non-Andrew crowns')).toBeTruthy();
  rerender(score(9,8));
  expect(screen.queryByText(/one goal away/)).toBeNull();
  rerender(score(8,9));
  expect(screen.getByText('thomas is one goal away')).toBeTruthy();
  rerender(score(9,9));
  expect(screen.queryByText(/one goal away/)).toBeNull();
  rerender(score(10,11));
  expect(screen.getByText('thomas is one goal away')).toBeTruthy();
  rerender(score(10,12));
  expect(screen.queryByRole('status')).toBeNull();
});

it('excludes missing holders, team games and off-division or Andrew-ineligible titles',()=>{
  const view=(a:string,b:string)=><LiveCrownStakes {...props} rivalry={{...rivalry,player_a:a,player_b:b}} scores={{a:0,b:0}}/>;
  const {rerender}=render(view('josh','brooks'));
  expect(screen.queryByRole('status')).toBeNull();
  rerender(view('frank','josh and brooks'));
  expect(screen.queryByRole('status')).toBeNull();
  rerender(view('frank','andrew'));
  expect(screen.getByText('frank defends the League crown')).toBeTruthy();
});
