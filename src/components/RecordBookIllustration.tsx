import {LeagueRecordArt} from './LeagueRecordArt';
import {ShieldCheck} from 'lucide-react';
import type {BookRecord} from '../lib/recordBook';
import type {Game, Rivalry} from '../lib/types';
import {gameHighlights} from '../lib/records';
import {creditedSide, orderedGoals, score, winner} from '../lib/stats';
import {leagueDays, pacificDay, WEEKDAYS} from '../lib/weeklyFeature';
import {usePlayerAppearance} from '../lib/PlayerAppearanceContext';
import {goalPlayer, sidePlayers} from '../lib/participants';
import {GoalBall} from './GoalBall';
import {PlayerJersey} from './PlayerJersey';

export function RecordBookIllustration({record,games,rivalries}:{record:BookRecord;games:Map<string,Game>;rivalries:Map<string,Rivalry>}) {
 const entry=record.featured;
 const game=entry ? games.get(entry.gameIds[0]) : undefined;
 const rivalry=game ? rivalries.get(game.rivalry_id) : undefined;
 const a=usePlayerAppearance(rivalry ? sidePlayers(rivalry,'a')[0]?.name ?? '' : '');
 const b=usePlayerAppearance(rivalry ? sidePlayers(rivalry,'b')[0]?.name ?? '' : '');
 if(!entry)return null;
 const {id}=record;
 if(id==='quickest'||id==='longest')return <svg viewBox="0 0 180 180" className="book-stopwatch" aria-hidden="true"><circle cx="90" cy="100" r="62"/><circle cx="90" cy="100" r="52" strokeDasharray="1 12.6"/><path d="M90 38V22M78 22h24M138 45l10-10"/><path className="book-watch-hand" d={id==='quickest'?'M90 100L120 64M90 100l-15 18':'M90 100L55 65M90 100v32'}/><circle cx="90" cy="100" r="4"/><text x="90" y="137" textAnchor="middle">TABLETALK</text></svg>;
 if(id==='comeback'&&game&&entry.match?.moment?.side){
   const h=gameHighlights(game),m=entry.match.moment,side=m.side!,other=side==='a'?'b':'a';
   const start=h.scores[m.start+1],end=h.scores.at(-1)!;
   return <span className="book-comeback-story" aria-label={`From ${start[side]}–${start[other]} to ${end[side]}–${end[other]}`}><span><small>Behind</small><b>{start[side]}–{start[other]}</b></span><svg viewBox="0 0 100 35" aria-hidden="true"><path d="M2 31H23V24H45V16H68V5H94"/><path d="m85 0 9 5-9 5"/></svg><span><small>Won</small><b>{end[side]}–{end[other]}</b></span></span>;
 }
 if(id==='matchPoints')return <span className="book-pressure-marks" aria-hidden="true">{Array.from({length:Math.min(entry.value,10)},(_,i)=><ShieldCheck key={i} size={25}/>)}{entry.value>10&&<small>+{entry.value-10}</small>}</span>;
 if(id==='highest'&&game){const s=score(game.goals);return <span className="book-score-story" aria-label={`${s.a} plus ${s.b} goals`}><b style={{color:a.color}}>{s.a}</b><span>+</span><b style={{color:b.color}}>{s.b}</b></span>;}
 if(record.chapter==='scoring'&&game){
   const goals=orderedGoals(game.goals),h=gameHighlights(game);
   const m=id==='run'?h.moments.run:id==='triple'?h.moments.triple:undefined;
   const picked=m?goals.slice(m.start,m.end+1).filter(g=>creditedSide(g)===m.side):goals.filter(g=>id==='specials'?g.flags.length>0:id==='ownGoals'?g.flags.includes('own_goal'):id==='rung'?!g.flags.includes('own_goal')&&entry.match?.holders[0]?.side===g.actor_side&&entry.match?.holders[0]?.rung===g.rung:!g.flags.includes('own_goal')&&g.flags.includes(id==='dunks'?'dunk':'bank'));
   return <span className="book-goal-story" aria-label={`${picked.length} goals in the featured performance`}>{picked.slice(0,12).map(g=><GoalBall key={g.id} flags={g.flags} size={24}/>)}{picked.length>12&&<small>+{picked.length-12}</small>}</span>;
 }
 if(record.chapter==='league')return <LeagueRecordArt id={id} entry={entry} games={games} rivalries={rivalries}/>;
 if(['playerWins','playerGoals','playerTime','playerGames','opponents'].includes(id)){
   const days=leagueDays(Date.parse(entry.at));
   const counts=Array(7).fill(0) as number[],beaten=new Set<string>();
   const unit=id.includes('Time')?'min':id.includes('Goals')?'goals':id==='playerWins'?'wins':id==='opponents'?'new opponents':'games';
   entry.gameIds.forEach(key=>{
     const g=games.get(key);if(!g?.ended_at)return;
     const r=rivalries.get(g.rivalry_id);
     let n=1;
     if(id.includes('Time'))n=Math.max(0,...g.goals.map(goal=>goal.elapsed_ms))/60000;
     else if(id==='playerGoals')n=g.goals.filter(goal=>!goal.flags.includes('own_goal')&&r&&goalPlayer(goal,r)===entry.players[0]?.id).length;
     else if(id==='opponents'){
       const side=winner(g),before=beaten.size;
       if(r&&side)sidePlayers(r,side==='a'?'b':'a').forEach(p=>beaten.add(p.id));
       n=beaten.size-before;
     }
     const at=Date.parse(g.ended_at),day=new Date(`${pacificDay(at)}T12:00:00Z`).getUTCDay();
     counts[days.indexOf(WEEKDAYS[day])]+=n;
   });
   const indices=counts.map((_,i)=>i).filter(i=>!['Saturday','Sunday'].includes(days[i])||counts[i]>0);
   const visible=indices.map(i=>counts[i]),max=Math.max(1,...visible);
   const labels=indices.map(i=>days[i]);
   return <span className="book-week-story" aria-label={`${unit}, ${labels.join(', ')}: ${visible.map(n=>Math.round(n)).join(', ')}`}><span className="book-week-bars">{visible.map((n,i)=><span key={i} title={`${labels[i]}: ${Math.round(n)} ${unit}`}><i style={{height:`${n/max*30}px`}}/><small>{labels[i].slice(0,3)}</small></span>)}</span><small>{unit==='new opponents'?'First wins over each opponent':`${unit.charAt(0).toUpperCase()+unit.slice(1)} through the week`}</small></span>;
 }
 if(id==='partners'){
   const teammates=entry.gameIds.flatMap(key=>{
     const g=games.get(key),r=g?rivalries.get(g.rivalry_id):undefined,side=g?winner(g):null;
     return r&&side?sidePlayers(r,side).filter(p=>p.id!==entry.players[0].id):[];
   });
   return <span className="book-partners">{teammates.map(p=><span key={p.id} title={p.name}><PlayerJersey name={p.name} decorative/></span>)}</span>;
 }
 if(id==='streak'||id==='pairStreak'){
   const wins=entry.gameIds.flatMap(key=>{
     const g=games.get(key),r=g?rivalries.get(g.rivalry_id):undefined,side=g?winner(g):null;
     if(!g||!r||!side)return [];
     const opponents=sidePlayers(r,side==='a'?'b':'a'),s=score(g.goals);
     return [{game:g,opponents,result:`${s[side]}–${s[side==='a'?'b':'a']}`}];
   });
   return <span className="book-win-story" aria-label="Opponents beaten, first win to latest">{wins.slice(0,12).map((win,i)=><span className="book-streak-win" key={win.game.id} role="img" aria-label={`Win ${i+1} over ${win.opponents.map(p=>p.name).join(' & ')}: ${win.result}`} title={`Win ${i+1} over ${win.opponents.map(p=>p.name).join(' & ')} · ${win.result}`}><span className="book-streak-jerseys">{win.opponents.map(p=><PlayerJersey key={p.id} name={p.name} decorative/>)}</span><small>{win.result}</small></span>)}{wins.length>12&&<small>+{wins.length-12} wins</small>}</span>;
 }

 return null;
}
