import { gameMilestones, milestoneText } from './goalMilestones';
import { crownHistories, crownIds } from './crowns';
import { gameHighlights } from './records';
import { rankedClassics } from './hallOfFame';
import { scorigamiRecords, type OddityId } from './scorigamiDiscoveries';
import { creditedSide, matchPointSide, score, winner } from './stats';
import { hasDistinctSides, sidePlayers } from './participants';
import { otherSide, type Game, type Rivalry, type Side } from './types';

export interface SlackStory { id:string; group:string; priority:number; strength:number; text:string }
export const slackText=(value:string)=>value.replace(/[\n\r\t]+/g,' ').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const earlier=(a:Game,b:Game)=>Date.parse(a.ended_at!)-Date.parse(b.ended_at!)||a.id.localeCompare(b.id);
const standard=(game:Game)=>!game.deleted_at&&!!game.ended_at&&!!gameHighlights(game).moments.quickest;
const scoreKey=(game:Game)=>Object.values(score(game.goals)).sort((a,b)=>b-a).join('–');

/** Fixed editorial priority, then strongest evidence within the same category. */
export function slackStoryCandidates(game:Game,rivalry:Rivalry,games:Game[]):SlackStory[] {
 if(!standard(game)||!hasDistinctSides(rivalry))return [];
 const h=gameHighlights(game), win=h.moments.quickest!.side as Side, final=h.scores.at(-1)!;
 const name=(side:Side)=>slackText(sidePlayers(rivalry,side).map(p=>p.name).join(' & '));
 const prior=games.filter(g=>g.id!==game.id&&!g.deleted_at&&g.ended_at&&earlier(g,game)<0);
 const stories:SlackStory[]=[];
 const add=(id:string,group:string,priority:number,strength:number,text:string)=>stories.push({id,group,priority,strength,text});
 if(!prior.some(g=>standard(g)&&scoreKey(g)===scoreKey(game)))add('scorigami','scorigami',1,0,`First-ever ${scoreKey(game)} finish at the table.`);
 // Use the hardest deficit while facing match point, even if the largest deficit was earlier.
 const late=h.scores.filter(s=>matchPointSide(s)===otherSide(win)&&s[otherSide(win)]-s[win]>=3)
  .sort((a,b)=>(b[otherSide(win)]-b[win])-(a[otherSide(win)]-a[win])||b[otherSide(win)]-a[otherSide(win)])[0];
 if(late)add('lateComeback','comeback',2,late[otherSide(win)]-late[win],`${name(win)} came back from ${late[win]}–${late[otherSide(win)]} to win.`);
 const saved=h.goals.filter((goal,i)=>creditedSide(goal)===win&&matchPointSide(h.scores[i])===otherSide(win)).length;
 if(saved>=3)add('saves','matchPoints',3,saved,`${name(win)} saved ${saved} match points.`);
 const lead=h.winningLead;
 if(lead && lead.share<0.10){
  const seconds=Number((lead.ms/1000).toFixed(1));
  const duration=seconds<0.1?'under a second':`just ${seconds} ${seconds===1?'second':'seconds'}`;
  const percent=lead.share>=0.0995?'under 10%':`${(lead.share*100).toFixed(1)}%`;
  add('justInTime','leadTime',4,1-lead.share,`${name(win)} won after leading for ${duration} (${percent} of the game).`);
 }
 const comeback=h.moments.comeback;
 if(comeback&&comeback.value>=5)add('hugeComeback','comeback',5,comeback.value,`${name(win)} overturned a ${comeback.value}-goal deficit.`);
 const rivalryHistory=prior.filter(g=>g.rivalry_id===rivalry.id).sort((a,b)=>earlier(b,a));
 const priorLosses=rivalryHistory.filter(g=>winner(g)===otherSide(win)).length;
 if(priorLosses>=3&&!rivalryHistory.some(g=>winner(g)===win))add('firstWin','history',6,priorLosses,`${name(win)} beats ${name(otherSide(win))} for the first time, after ${priorLosses} losses.`);
 let streak=0;
 for(const previous of rivalryHistory){if(winner(previous)!==otherSide(win))break;streak++;}
 if(streak>=5)add('longStreakBreak','history',7,streak,`${name(win)} ends a ${streak}-game losing streak against ${name(otherSide(win))}.`);
 if(h.hadMatchPoint.a&&h.hadMatchPoint.b)add('bothMatchPoint','matchPoints',8,0,'Both sides were one goal from winning.');
 if(comeback&&comeback.value>=3&&comeback.value<=4){
  const s=h.scores[comeback.start+1];
  add('comeback','comeback',9,comeback.value,`${name(win)} recovered from ${s[win]}–${s[otherSide(win)]} to win.`);
 }
 if(h.leadChanges>=4)add('leadChanges','leadChanges',10,h.leadChanges,`The lead changed hands ${h.leadChanges} times.`);
 const run=h.moments.run;
 if(run?.side&&run.value>=7)add('run','run',11,run.value,`${name(run.side)} scored ${run.value} unanswered goals.`);
 let closing=0;
 for(const goal of [...h.goals].reverse()){if(creditedSide(goal)!==win)break;closing++;}
 if(closing>=5)add('closing','run',12,closing,`${name(win)} scored the final ${closing} goals to take it.`);
 if(streak>=3&&streak<=4)add('streakBreak','history',13,streak,`${name(win)} ends a ${streak}-game losing streak against ${name(otherSide(win))}.`);
 for(const side of ['a','b'] as const){
  const goals=h.goals.filter(g=>g.actor_side===side&&!g.flags.includes('own_goal'));
  for(const flag of ['bank','dunk'] as const){
   const count=goals.filter(g=>g.flags.includes(flag)).length;
   if(count>=3)add('specials',flag==='bank'?'banks':'dunks',14,count+count/final[side],`${name(side)} landed ${count} ${flag}s.`);
  }
 }
 return stories.sort((a,b)=>a.priority-b.priority||b.strength-a.strength||a.text.localeCompare(b.text));
}

const recordPriority:OddityId[]=['matchPoints','comeback','leadChanges','run','banks','dunks','rung','specials','triple','ownGoals'];
const recordText=(id:OddityId,n:number)=>({
 matchPoints:`${n} match points saved.`,comeback:`a ${n}-goal winning comeback.`,leadChanges:`${n} lead changes.`,
 run:`${n} unanswered goals.`,banks:`${n} banks.`,dunks:`${n} dunks.`,rung:`${n} goals from one rung.`,
 specials:`${n} special goals.`,triple:`three goals in ${Number((n/1000).toFixed(1))} seconds.`,ownGoals:`${n} own goals.`,
})[id];

const tournamentStories = ['lateComeback','hugeComeback','saves','justInTime','scorigami','firstWin'];

function crownTakeover(game:Game,rivalry:Rivalry,others:Game[],rivalries:Rivalry[]):string|undefined {
 if(sidePlayers(rivalry,'a').length!==1 || sidePlayers(rivalry,'b').length!==1)return;
 // Reconstruct the titles at this finish, even when preparing a delayed notification.
 const history=crownHistories([...others.filter(g=>earlier(g,game)<0),game],rivalries,Date.parse(game.ended_at!));
 const changed=crownIds.filter(id=>history[id].length>1 && !history[id].at(-2)?.vacated && history[id].at(-1)!.start.id===game.id);
 if(!changed.length)return;
 const labels={league:'League',d1:'D1',d2:'D2','non-andrew':'Non-Andrew'};
 const titles=new Intl.ListFormat('en').format(changed.map(id=>labels[id]));
 const {winner,loser}=history[changed[0]].at(-1)!.start;
 return `👑 ${slackText(winner.name)} takes the ${titles} ${changed.length===1?'crown':'crowns'} from ${slackText(loser.name)}.`;
}

/** Tournament results have room for one standout moment. Milestones always follow. */
export function slackHighlights(game:Game,rivalry:Rivalry,games:Game[],rivalries:Rivalry[],mode:'regular'|'tournament'='regular'):string[] {
 if(!game.ended_at || game.deleted_at || rivalry.deleted_at || !hasDistinctSides(rivalry))return [];
 const milestones=(gameMilestones([...games.filter(g=>g.id!==game.id),game],rivalries).get(game.id)??[])
  .map(m=>milestoneText('kind' in m ? m : {...m,name:slackText(m.name)}));
 if(!standard(game))return milestones;
 const activeRivalries=rivalries.filter(r=>!r.deleted_at&&hasDistinctSides(r));
 const rivalryIds=new Set(activeRivalries.map(r=>r.id));
 const others=games.filter(g=>g.id!==game.id&&!g.deleted_at&&g.ended_at&&rivalryIds.has(g.rivalry_id));
 const crown=crownTakeover(game,rivalry,others,activeRivalries);
 if(crown&&mode==='tournament')return [crown,...milestones];
 const primary=!crown&&mode==='regular' ? slackStoryCandidates(game,rivalry,others)[0] : undefined;
 const lines=crown?[crown]:primary?[primary.text]:[];
 const validOthers=others.filter(standard);
 const oldRecords=scorigamiRecords(validOthers),currentRecords=scorigamiRecords([game]);
 const record=validOthers.length?recordPriority.find(id=>{
  // A combined special total also repeats a banks/dunks headline for this game.
  if(primary&&(primary.group===id||(id==='specials'&&['banks','dunks'].includes(primary.group))))return false;
  const before=oldRecords.find(r=>r.id===id)!,now=currentRecords.find(r=>r.id===id)!;
  return now.matches.length>0&&(id==='triple'?before.matches.length>0&&now.value<before.value:now.value>before.value);
 }):undefined;
 if(record){
  lines.push(`New table record: ${recordText(record,currentRecords.find(r=>r.id===record)!.value)}`);
 }else{
  const rank=rankedClassics([...others,game],activeRivalries).findIndex(entry=>entry.game.id===game.id)+1;
  if(rank>=1&&rank<=10)lines.push(`🏆 Enters the Hall of Fame at #${rank}.`);
 }
 if(mode==='tournament'&&!lines.length){
  const stories=slackStoryCandidates(game,rivalry,others);
  const moment=tournamentStories.map(id=>stories.find(story=>story.id===id)).find(Boolean);
  if(moment)lines.push(moment.text);
 }
 return [...lines,...milestones];
}

export function withSlackHighlights(message:string,lines:string[]) {
 return [message,...lines.map(line=>/^\p{Extended_Pictographic}/u.test(line)?line:`     ${line}`)].join('\n');
}
