// @vitest-environment jsdom
import { cleanup, render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { Elo } from './Elo';
import { CompareStakes } from '../components/CompareStakes';
import { GameEloImpact } from '../components/GameEloImpact';
import { ELO_CALIBRATION } from '../lib/eloCalibration';
import { hybridEloRatings } from '../lib/hybridElo';
import type { Game, Player, Rivalry } from '../lib/types';

const fixtures=vi.hoisted(()=>({
 cloud:true,games:[] as Game[],rivalries:[] as Rivalry[],players:[] as Player[],
}));
vi.mock('../lib/store',()=>({useStore:()=>fixtures}));
const byName=(name:string):Player=>{
 const [id]=Object.entries(ELO_CALIBRATION.playerNames).find(([,value])=>value===name)!;
 return {id,name,created_at:''};
};
const josh=byName('josh'),andrew=byName('andrew');
const rivalry:Rivalry={id:'test-post-cutover',created_at:'',
 player_a:'josh',player_b:'andrew',members:{a:[josh],b:[andrew]}};
const newMatch:Game={id:'test-future-game',rivalry_id:rivalry.id,revision:1,
 started_at:'2026-12-08T20:00:00Z',ended_at:'2026-12-08T20:10:00Z',
 goals:[...Array(10).fill('a'),...Array(8).fill('b')].map((side,i)=>({
  id:`goal-${i}`,actor_side:side,rung:'attacker',flags:[],elapsed_ms:i*1000,occurred_at:'',
 }))};
beforeAll(()=>{vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date('2026-12-09T20:00:00Z'));});
afterEach(()=>{cleanup();fixtures.games=[];fixtures.rivalries=[];fixtures.players=[];});
afterAll(()=>{vi.useRealTimers();});

it('the shared-cloud Elo page renders frozen league baselines, not 1500 or demo results',()=>{
 render(<MemoryRouter><Elo/></MemoryRouter>);
 const table=within(screen.getByRole('region',{name:'Elo standings'}));
 expect(screen.getByText(/Historical calibration/)).toBeTruthy();
 expect(table.getByText(ELO_CALIBRATION.modes.all.rows[andrew.id].rating.toFixed(1))).toBeTruthy();
 expect(table.getByText(ELO_CALIBRATION.modes.all.rows[byName('brooks').id].rating.toFixed(1))).toBeTruthy();
 fireEvent.click(table.getByRole('button',{name:'Solo · 1v1'}));
 expect(table.getByText(ELO_CALIBRATION.modes.solo.rows[andrew.id].rating.toFixed(1))).toBeTruthy();
 expect(table.getByText(ELO_CALIBRATION.modes.solo.rows[byName('brooks').id].rating.toFixed(1))).toBeTruthy();
 expect(screen.getByText(/Earlier ratings are frozen at the cutover/)).toBeTruthy();
 expect(screen.getByText('No gains this week.')).toBeTruthy();
});

it('the game card and Compare stakes use the same actual post-cutover Elo movement',()=>{
 fixtures.games=[newMatch];fixtures.rivalries=[rivalry];fixtures.players=[josh,andrew];
 const computed=hybridEloRatings([newMatch],[rivalry],[josh,andrew],'all',Date.now());
 const change=computed.impacts.get(newMatch.id)!.changes.find(c=>c.player.id===josh.id)!;
 expect(computed.impacts.get(newMatch.id)?.method).toBe('standard');
 expect(change.before).toBeCloseTo(ELO_CALIBRATION.modes.all.rows[josh.id].rating,8);
 expect(change.after).toBeGreaterThan(change.before);

 render(<MemoryRouter><GameEloImpact gameId={newMatch.id}/></MemoryRouter>);
 const card=within(screen.getByRole('region',{name:'Elo changes'}));
 expect(card.getAllByText(/K = 32/)).toHaveLength(2);
 expect(card.getByRole('link',{name:/josh/i}).textContent).toContain(change.after.toFixed(1));

 cleanup();
 render(<MemoryRouter><CompareStakes fit={computed.fit} left={josh} right={andrew}/></MemoryRouter>);
 const stakes=within(screen.getByRole('region',{name:'Hypothetical Elo stakes'}));
 expect(stakes.getByText(/Past games are not refitted/)).toBeTruthy();
 fireEvent.click(stakes.getByRole('button',{name:/10–8 Close/}));
 expect(stakes.getByText(/If josh wins/)).toBeTruthy();
});
