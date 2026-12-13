// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';
import { team } from '../lib/doubles';
import { bracket, ticket, type Tournament } from '../lib/tournaments';
import type { Game } from '../lib/types';
import { TournamentRecords } from './TournamentRecords';

afterEach(cleanup);
const created = '2026-12-07T12:00:00Z';
const entries = ['Ada','Bea','Cy','Dee'].map(id => ({ id, name:id, rating:1500, penalty:0 }));
const draw: Tournament = {
  id:'solo', name:'Winter', created, revision:1, double:false, best:1,
  rounds:{}, forfeits:{}, entries:entries.slice(0,2),
};
function show(tournament: Tournament, games: Game[] = []) {
  render(<MemoryRouter><TournamentRecords tournaments={[tournament]} games={games}/></MemoryRouter>);
  return within(screen.getByRole('region',{name:tournament.doubles?'Duos tournament stats':'Solos tournament stats'}));
}
function win(t: Tournament): Game {
  const match = bracket(t,[]).matches.find(m => m.ready)!;
  const [a,b] = entries.map(p=>({...p,created_at:created}));
  return {
    id:'game', revision:1, rivalry_id:'r', started_at:created, ended_at:created,
    tournament:ticket(t,match,{id:'r',player_a:a.name,player_b:b.name,created_at:created,members:{a:[a],b:[b]}}),
    goals:[{id:'g',actor_side:'a',rung:'attacker',flags:[],elapsed_ms:1000,occurred_at:created}],
  };
}
it('collapses unplayed doubles brackets into one message without empty podiums or zero tables',()=>{
  const duos=show({...draw,doubles:true,entries:[team(entries[0],entries[1]),team(entries[2],entries[3])]});
  expect(duos.getByText('No doubles results yet')).toBeTruthy();
  expect(duos.queryByText('Full rankings')).toBeNull();
  expect(duos.queryByText('1st')).toBeNull();
});
it('keeps game streaks visible before anyone wins a title',()=>{
  const cup={...draw,best:3 as const};
  const solos=show(cup,[win(cup)]);
  expect(solos.getByText('No singles champion yet')).toBeTruthy();
  expect(solos.getByText('Game win streak')).toBeTruthy();
  expect(solos.getByText('Ada')).toBeTruthy();
  expect(solos.queryByText('Tournament titles')).toBeNull();
});
it('restores title podiums when the first champion is decided',()=>{
  const solos=show(draw,[win(draw)]);
  expect(solos.queryByText('No singles champion yet')).toBeNull();
  expect(solos.getByText('Tournament titles')).toBeTruthy();
  expect(solos.getByText('Most dominant title run')).toBeTruthy();
});
