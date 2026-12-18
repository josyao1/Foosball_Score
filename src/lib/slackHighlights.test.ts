import { expect, it } from 'vitest';
import { slackHighlights, slackStoryCandidates } from './slackHighlights';
import type { Game, Rivalry } from './types';
const rivalry:Rivalry={id:'r',player_a:'josh',player_b:'andrew',created_at:'2026-01-01'};
function game(seq:string,id='g',day=20):Game {return {id,rivalry_id:'r',started_at:`2026-11-${day}T18:00:00Z`,ended_at:`2026-11-${day}T18:10:00Z`,revision:1,goals:[...seq].map((side,i)=>({id:`${id}-${i}`,actor_side:side as 'a'|'b',rung:(['goalie','defender','middle','attacker'] as const)[i%4],flags:[],elapsed_ms:(i+1)*20000,occurred_at:`2026-11-${day}T18:00:00Z`}))};}
const ids=(g:Game,history:Game[]=[])=>slackStoryCandidates(g,rivalry,history).map(c=>c.id);
it('puts side-independent Scorigami first and excludes early or overplayed results',()=>{
 const g=game('bbbbbaaaaaaaaaa');
 expect(ids(g)[0]).toBe('scorigami');
 const old=game('aaaaabbbbbbbbbb','old',19);
 expect(ids(g,[old])).not.toContain('scorigami');
 expect(ids(game('aaaa'))).toEqual([]);
 expect(ids(game('aaaaaaaaaaa'))).toEqual([]);
});
it('orders late comeback, saves, huge comeback, first win and losing streak as agreed',()=>{
 const g=game('bbbbbbbbbaaaaaaaaaaa');
 const history=Array.from({length:6},(_,i)=>game('bbbbbbbbbb',`loss-${i}`,10+i));
 expect(ids(g,history).slice(0,7)).toEqual(['scorigami','lateComeback','saves','justInTime','hugeComeback','firstWin','longStreakBreak']);
 const deuce=game('ab'.repeat(8)+'bababaaa');
 expect(ids(deuce)).toContain('saves');
 expect(ids(deuce).indexOf('saves')).toBeLessThan(ids(deuce).indexOf('bothMatchPoint'));
});
it('first win requires previous losses and does not fire after an earlier win',()=>{
 const g=game('ababababababababaa');
 expect(ids(g,[game('bbbbbbbbbb','loss',19)])).not.toContain('firstWin');
 const history=[game('bbbbbbbbbb','l1',16),game('bbbbbbbbbb','l2',17),game('bbbbbbbbbb','l3',18)];
 expect(ids(g,history)).toContain('firstWin');
 expect(ids(g,[game('aaaaaaaaaa','win',15),...history])).not.toContain('firstWin');
 expect(ids(g,[...history,{...game('aaaaaaaaaa','deleted-win',15),deleted_at:'2026-11-16'}])).toContain('firstWin');
});
it('does not emit rejected categories and permits no story or extra',()=>{
 const g=game('ababababababababaa');
 const copy={...g,id:'old',started_at:'2026-11-19T18:00:00Z',ended_at:'2026-11-19T18:10:00Z'};
 expect(slackStoryCandidates(g,rivalry,[copy])).toEqual([]);
 // Fill the top 10; prior history also puts this result between milestone thresholds.
 const stronger=Array.from({length:12},(_,i)=>game('bbbbbbbbbaaaaaaaaaaa',`strong-${i}`,8+i));
 expect(slackHighlights(g,rivalry,[copy,...stronger],[rivalry])).toEqual([]);
});
it('omits rung-share stories and excludes own goals from special facts',()=>{
 const g=game('ababababababababaa');
 g.goals.forEach(goal=>{if(goal.actor_side==='a')goal.rung='middle';});
 const history=[game('ababababababababaa','old',19)];
 expect(slackStoryCandidates(g,rivalry,history).some(c=>c.id==='rung')).toBe(false);
 const own=game('ababababababababaa');
 own.goals[0].flags=['own_goal','bank'];
 expect(slackStoryCandidates(own,rivalry,history).some(c=>c.id==='specials')).toBe(false);
});
it('uses strict new records before Hall of Fame and never repeats the headline fact',()=>{
 const old=game('ababababababababaa','old',19);
 old.goals[0].flags=['bank'];
 const g=game('ababababababababaa');
 g.goals.filter(goal=>goal.actor_side==='a').slice(0,4).forEach(goal=>{goal.flags=['bank'];});
 const lines=slackHighlights(g,rivalry,[old],[rivalry]);
 expect(lines[0]).toBe('josh landed 4 banks.');
 expect(lines.filter(line=>line.includes('4 banks'))).toHaveLength(1);
 expect(lines).toHaveLength(2);
 const newScore=game('ab'.repeat(7)+'aaa');
 newScore.goals.slice(0,4).forEach(goal=>{goal.flags=['bank'];});
 expect(slackHighlights(newScore,rivalry,[old,game('aaaaabbbbbbbbbb','run-record',18)],[rivalry])).toEqual(['First-ever 10–7 finish at the table.','New table record: 4 banks.']);
 expect(slackHighlights(newScore,rivalry,[old,game('aaaaabbbbbbbbbb','run-record',18)],[rivalry],'tournament')).toEqual(['New table record: 4 banks.']);
});
it('keeps only major tournament moments outside the Hall of Fame',()=>{
 const history=Array.from({length:12},(_,i)=>game('bbbbbbbbbaaaaaaaaaaa',`better-${i}`,8+i));
 const g=game('ababababababababaa');
 g.goals.slice(0,4).forEach(goal=>{goal.flags=['bank'];});
 const previous={...g,id:'previous',ended_at:'2026-11-19T18:10:00Z'};
 expect(slackHighlights(g,rivalry,[...history,previous],[rivalry],'tournament')).toEqual([]);
 expect(slackHighlights(game('ab'.repeat(7)+'aaa'),rivalry,[...history,previous],[rivalry],'tournament')).toEqual(['First-ever 10–7 finish at the table.']);
});
it('allows HoF #10, excludes #11, and does not call tied records new',()=>{
 const g=game('ababababababababaa');
 const better=Array.from({length:10},(_,i)=>game('bbbbbbbbbaaaaaaaaaaa',`better-${i}`,10+i));
 const duplicate={...g,id:'old',started_at:'2026-11-10T17:00:00Z',ended_at:'2026-11-10T17:10:00Z'};
 expect(slackHighlights(g,rivalry,[...better.slice(0,8),duplicate],[rivalry])).toEqual(['🏆 Enters the Hall of Fame at #10.','josh reached 100 career goals.']);
 expect(slackHighlights(g,rivalry,[...better.slice(0,9),duplicate],[rivalry])).toEqual([]);
});
it('normalizes names for Slack without losing ampersands or allowing added message lines',()=>{
 const r={...rivalry,player_a:'josh & brooks\n<@everyone>'};
 const g=game('bbbbbbbbbaaaaaaaaaaa');
 const history=[game('bbbbbbbbbaaaaaaaaaaa','old',19)];
 const lines=slackHighlights(g,r,history,[r]);
 expect(lines[0]).toContain('josh & brooks &lt;@everyone&gt;');
 expect(lines[0]).not.toContain('\n');
});

it('adds each personal milestone to the existing story and only on the crossing game',()=>{
 const history=Array.from({length:9},(_,i)=>game('ababababababababaa',`prior-${i}`,10+i));
 const crossing=game('ababababababababaa');
 expect(slackHighlights(crossing,rivalry,history,[rivalry])).toContain('josh reached 100 career goals.');
 const next=game('ababababababababaa','next',21);
 expect(slackHighlights(next,rivalry,[...history,crossing],[rivalry]).some(line=>line.includes('career goals'))).toBe(false);
 // Career totals include early finishes too, like the player profiles.
 const early=game('aaaaaaaaaa'.slice(0,5),'early',21);
 const extra=game('aaaaa','extra',19);
 expect(slackHighlights(early,rivalry,[...history,extra],[rivalry])).toEqual(['josh reached 100 career goals.']);
});

it('adds table game and goal milestones only on the crossing game, including own goals',()=>{
 const history=Array.from({length:49},(_,i)=>game('aaaaa',`prior-${i}`,10));
 const crossing=game('bbbbbb','crossing',20);
 crossing.goals[0].flags=['own_goal'];
 const lines=slackHighlights(crossing,rivalry,history,[rivalry]);
 expect(lines).toContain('The 50th game in foosball history.');
 expect(lines).toContain('The 250th goal in foosball history was scored in this game.');
 const next=game('b','next',21);
 expect(slackHighlights(next,rivalry,[...history,crossing],[rivalry]).some(line=>line.includes('foosball history'))).toBe(false);
});

it('prioritizes an under-10% win above ordinary comebacks, below Scorigami and match-point saves',()=>{
 const g=game('bbbbbbbbaaaaaaaaaa');
 g.goals.at(-2)!.elapsed_ms=392136-7356;
 g.goals.at(-1)!.elapsed_ms=392136;
 const history=[game('ab'.repeat(8)+'aa','old',19)];
 expect(ids(g).slice(0,3)).toEqual(['scorigami','justInTime','hugeComeback']);
 expect(slackHighlights(g,rivalry,history,[rivalry])[0]).toBe('josh won after leading for just 7.4 seconds (1.9% of the game).');
 g.goals.at(-1)!.elapsed_ms=400000;
 g.goals.at(-2)!.elapsed_ms=380000;
 expect(slackStoryCandidates(g,rivalry,history)[0].text).toContain('5.0% of the game');
 g.goals.at(-2)!.elapsed_ms=360000;
 expect(ids(g)).not.toContain('justInTime');
 g.goals.at(-2)!.elapsed_ms++;
 expect(slackStoryCandidates(g,rivalry,history)[0].text).toContain('under 10%');
 const saves=game('bbbbbbbbb'+'a'.repeat(11));
 saves.goals.at(-1)!.elapsed_ms=383000;
 expect(ids(saves).slice(0,4)).toEqual(['scorigami','lateComeback','saves','justInTime']);
});

it('leads with a takeover even on a comeback, keeping tournament milestones and ignoring later games',()=>{
 const old=game('bbbbbbbbbb','old',10);
 const defenses=Array.from({length:9},(_,i)=>game('ab'.repeat(10)+'bb','defense-'+i,11+i));
 const g=game('bbbbbbbbbaaaaaaaaaaa');
 const history=[old,...defenses,g,game('bbbbbbbbbb','later',21)];
 const line='👑 josh takes the League and D1 crowns from andrew.';
 expect(slackHighlights(g,rivalry,history,[rivalry])[0]).toBe(line);
 const milestones=slackHighlights(g,rivalry,history,[rivalry],'tournament');
 expect(milestones).toEqual([line,'josh reached 100 career goals.']);
});

it('uses a single line for overlapping titles and skips defenses, opening awards and team games',()=>{
 const r={...rivalry,player_a:'frank',player_b:'drew'};
 const first=game('bbbbbbbbbb','old',11);
 const g=game('aaaaaaaaaa');
 const alerts=(current:Game,history:Game[],pair=r)=>slackHighlights(current,pair,history,[pair]).filter(line=>line.includes('👑'));
 expect(alerts(first,[])).toEqual([]);
 expect(alerts(game('bbbbbbbbbb'),[first])).toEqual([]);
 expect(alerts(g,[first])).toEqual(['👑 frank takes the League and Non-Andrew crowns from drew.']);
 expect(alerts(g,[first],{...r,player_a:'josh and brooks'})).toEqual([]);
 const opener={...rivalry,id:'opener'};
 const history=[{...game('aaaaaaaaaa','other',10),rivalry_id:opener.id},first];
 expect(slackHighlights(g,r,history,[r,opener])[0]).toBe('👑 frank takes the Non-Andrew crown from drew.');
});
