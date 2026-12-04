import { describe, expect, it } from 'vitest';
import { onlineEloRatings } from './onlineElo';
import type { Game, Player, Rivalry } from './types';

const now=Date.parse('2026-12-04T20:00:00Z');
const player=(id:string):Player=>({id,name:id,created_at:''});
const rivalry=(id:string,a:string[],b:string[]):Rivalry=>({
  id,player_a:a.join(' and '),player_b:b.join(' and '),created_at:'',
  members:{a:a.map(player),b:b.map(player)},
});
function game(id:string,rivalry_id:string,a:number,b:number,at='2026-12-01T12:00:00Z'):Game {
  return {id,rivalry_id,revision:1,started_at:at,
    ended_at:new Date(Date.parse(at)+60_000).toISOString(),
    goals:[...Array(a).fill('a'),...Array(b).fill('b')].map((side,i)=>({
      id:`${id}-${i}`,actor_side:side,rung:'attacker',flags:[],elapsed_ms:i*1000,occurred_at:at,
    }))};
}
const ab=rivalry('ab',['a'],['b']),bc=rivalry('bc',['b'],['c']);
const lookup=(data:ReturnType<typeof onlineEloRatings>,id:string)=>data.rows.find(r=>r.player.id===id)!;

describe('Non-retroactive Bayesian Bradley–Terry preview',()=>{
  it('never changes an absent player when a former opponent improves later',()=>{
    const first=game('a-beats-b','ab',10,8);
    const later=game('b-beats-c','bc',10,0,'2026-12-02T12:00:00Z');
    const before=onlineEloRatings([first],[ab,bc],[],'all',now);
    const after=onlineEloRatings([first,later],[ab,bc],[],'all',now);
    expect(lookup(after,'a').rating).toBeCloseTo(lookup(before,'a').rating,9);
    expect(lookup(after,'a').history).toEqual(lookup(before,'a').history);
    expect(lookup(after,'a').history).toHaveLength(1);
    expect(lookup(after,'b').rating).toBeGreaterThan(lookup(before,'b').rating);
  });
  it('uses the opponent strength known before a game, rather than future results',()=>{
    const boost=game('b-beats-c','bc',10,0,'2026-12-01T12:00:00Z');
    const matchup=game('a-beats-b','ab',10,8,'2026-12-02T12:00:00Z');
    const noBoost=onlineEloRatings([matchup],[ab,bc],[],'all',now);
    const strengthened=onlineEloRatings([boost,matchup],[ab,bc],[],'all',now);
    expect(lookup(strengthened,'a').rating).toBeGreaterThan(lookup(noBoost,'a').rating);
    const reversed=onlineEloRatings([
      {...boost,started_at:'2026-12-03T12:00:00Z',ended_at:'2026-12-03T12:01:00Z'},
      matchup,
    ],[ab,bc],[],'all',now);
    expect(lookup(reversed,'a').rating).toBeCloseTo(lookup(noBoost,'a').rating,9);
  });
  it('weights larger margins while capping blowout weight at ten goals',()=>{
    const small=onlineEloRatings([game('one','ab',10,8)],[ab],[],'all',now);
    const big=onlineEloRatings([game('one','ab',10,0)],[ab],[],'all',now);
    const bigger=onlineEloRatings([game('one','ab',20,0)],[ab],[],'all',now);
    expect(lookup(big,'a').rating).toBeGreaterThan(lookup(small,'a').rating);
    expect(lookup(bigger,'a').rating).toBeCloseTo(lookup(big,'a').rating,9);
  });
  it('supports 2v2, 1v2, and reversed sides without double-crediting teams',()=>{
    const doubles=rivalry('doubles',['a','b'],['c','d']);
    const uneven=rivalry('uneven',['a','b'],['c']);
    const soloResult=onlineEloRatings([game('s','ab',10,8)],[ab],[],'all',now);
    const teamResult=onlineEloRatings([game('t','doubles',10,8)],[ab,doubles],[],'all',now);
    expect(teamResult.rows).toHaveLength(0); // team-only participants cannot enter rankings.
    const both=onlineEloRatings([game('s','ab',10,8),game('t','doubles',10,8)],[ab,doubles],[],'all',now);
    expect(lookup(both,'a').history).toHaveLength(2);
    expect(Math.abs(lookup(both,'a').history[1].delta))
      .toBeLessThan(Math.abs(lookup(soloResult,'a').history[0].delta));
    const extra=onlineEloRatings([game('u','uneven',10,8),game('s','ab',10,8)],[ab,uneven],[],'all',now);
    expect(extra.rows.every(r=>Number.isFinite(r.rating))).toBe(true);
  });
  it('enforces the same game and roster eligibility as the original model',()=>{
    const normal=game('normal','ab',10,8);
    const malformed=game('invalid','ab',10,8);
    const overlap=rivalry('overlap',['a'],['a']);
    const bad=[
      {...normal,id:'deleted',deleted_at:'now'},
      {...normal,id:'live',ended_at:null},
      {...normal,id:'future',started_at:'2027-01-01T00:00:00Z',ended_at:'2027-01-01T00:01:00Z'},
      {...malformed,started_at:'garbage'},
      game('orphan','missing',10,1),
      game('same','overlap',10,1),
    ];
    expect(onlineEloRatings([normal,...bad],[ab,overlap],[],'all',now).gameCount).toBe(1);
    expect(onlineEloRatings(bad,[ab,overlap],[],'all',now).rows).toEqual([]);
  });
  it('counts own goals for the opposition and recalculates later results after edits',()=>{
    const first=game('first','ab',10,8),second=game('second','ab',10,8,'2026-12-02T12:00:00Z');
    const normal=onlineEloRatings([first,second],[ab],[],'all',now);
    const correction={...first,goals:first.goals.map(g=>g.actor_side==='a'
      ?{...g,flags:['own_goal' as const]}:g)};
    const revised=onlineEloRatings([correction,second],[ab],[],'all',now);
    expect(lookup(revised,'a').losses).toBe(1);
    expect(lookup(revised,'a').history[1].before).not.toBeCloseTo(lookup(normal,'a').history[1].before,6);
    expect(lookup(normal,'a').history[0].after).toBeCloseTo(lookup(normal,'a').history[1].before,8);
  });
  it('filters modes while preserving 1v1 entry eligibility',()=>{
    const doubles=rivalry('doubles',['a','c'],['b','d']);
    const matches=[game('s','ab',10,8),game('t','doubles',10,8)];
    const solo=onlineEloRatings(matches,[ab,doubles],[],'solo',now);
    const team=onlineEloRatings(matches,[ab,doubles],[],'team',now);
    expect(solo.gameCount).toBe(1);
    expect(team.gameCount).toBe(1);
    expect(solo.rows.map(r=>r.player.id).sort()).toEqual(['a','b']);
    expect(team.rows.map(r=>r.player.id).sort()).toEqual(['a','b']);
  });
});
