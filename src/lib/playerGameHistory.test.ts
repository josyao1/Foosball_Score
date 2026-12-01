import { describe, expect, it } from 'vitest';
import { playerGameHistory } from './playerGameHistory';
import type { Game, Rivalry } from './types';

const player=(id:string,name:string)=>({id,name,created_at:'2026-01-01'});
const solo:Rivalry={id:'solo',player_a:'Josh',player_b:'Brooks',created_at:'2026-01-01',members:{a:[player('j','Josh')],b:[player('b','Brooks')]}};
const team:Rivalry={id:'team',player_a:'Josh and Ada',player_b:'Brooks and Cy',created_at:'2026-01-01',members:{a:[player('j','Josh'),player('a','Ada')],b:[player('b','Brooks'),player('c','Cy')]}};
function game(id:string,rivalry_id:string,ended:string,winning:'a'|'b'='a'):Game {
  return {id,rivalry_id,revision:1,started_at:ended,ended_at:ended,goals:[{id:id+'g',actor_side:winning,rung:'attacker',flags:[],elapsed_ms:1000,occurred_at:ended}]};
}
describe('playerGameHistory',()=>{
  it('returns every finished game newest first with correct solo/team classification',()=>{
    const entries=playerGameHistory([
      game('first','solo','2026-01-01'),game('second','team','2026-02-01','b'),
      game('unfinished','solo','2026-03-01'),{...game('deleted','solo','2026-04-01'),deleted_at:'2026-04-02'},
    ],[solo,team],'j');
    expect(entries.map(x=>x.game.id)).toEqual(['second','first','unfinished']);
    expect(entries.map(x=>x.team)).toEqual([true,false,false]);
    expect(entries[0]).toMatchObject({opponent:'Brooks and Cy',teammates:['Ada'],own:0,against:1,result:'L'});
  });
  it('ignores live and deleted games and does not match a teammate by partial name',()=>{
    const entries=playerGameHistory([
      {...game('live','solo','2026-03-01'),ended_at:null},
      {...game('gone','solo','2026-03-01'),deleted_at:'2026-03-02'},
      game('one','team','2026-03-01'),
    ],[solo,team],'a');
    expect(entries.map(x=>x.game.id)).toEqual(['one']);
  });
});
