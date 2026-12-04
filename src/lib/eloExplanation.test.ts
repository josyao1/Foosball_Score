import { expect, it } from 'vitest';
import { eloRatings } from './elo';
import { eloExplanation } from './eloExplanation';
import type { Game, Player, Rivalry } from './types';
const p=(id:string):Player=>({id,name:id,created_at:''});
const rivalry:Rivalry={id:'r',created_at:'',player_a:'a',player_b:'b & c',members:{a:[p('a')],b:[p('b'),p('c')]}};
const game:Game={id:'g',rivalry_id:'r',revision:1,started_at:'2026-12-01T20:00:00Z',ended_at:'2026-12-01T20:10:00Z',goals:Array.from({length:11},(_,i)=>({id:String(i),actor_side:i<10?'a':'b',rung:'attacker',flags:[],elapsed_ms:(i+1)*1000,occurred_at:''}))};
it('explains the historical expectation, capped margin and actual uneven-game weight',()=>{
 const impact=eloRatings([game],[rivalry],[],'all',Date.parse('2026-12-03T20:00:00Z')).impacts.get('g')!;
 const reason=eloExplanation(impact,'a')!;
 expect(reason.format).toBe('1v2');expect(reason.formatWeight).toBe(.25);expect(reason.marginWeight).toBe(1.875);expect(reason.evidenceWeight).toBe(.46875);
 expect(reason.expected).toBeLessThan(.5);expect(reason.opponentRating).toBe(1500);expect(reason.extraPlayerAdjustment).toBe(100);
 expect(eloExplanation(impact,'b')!.expected).toBeCloseTo(1-reason.expected);
 expect(eloExplanation(impact,'other')).toBeNull();
});
