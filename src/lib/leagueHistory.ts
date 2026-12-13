import { goalPlayer, hasDistinctSides, rosterKey, sidePlayers } from './participants';
import { gameHighlights } from './records';
import { orderedGoals, score, winner } from './stats';
import { playerDivision } from './divisions';
import { otherSide, type Game, type Player, type Rivalry } from './types';

export type HistoryCategory = 'milestones' | 'players' | 'firsts' | 'records' | 'rivalries';
export type HistoryKind = 'hours' | 'games' | 'goals' | 'debut' | 'first-win' | 'scoreline' | 'upset' | 'rivalry' | 'run' | 'comeback' | 'high-score';
export interface HistoryMoment {
  kind: HistoryKind; category: HistoryCategory; title: string; detail?: string;
  value?: number; unit?: string; goalId?: string; playerIds: string[];
}
export interface LeagueHistoryEntry {
  game: Game; rivalry: Rivalry; players: Player[]; at: string;
  moments: HistoryMoment[]; score: {a:number;b:number};
}
const BREAKTHROUGH_LOSSES = 3;
const count=(n:number)=>n.toLocaleString('en-US');

/** Rebuild from completed results, ordered by completion, start, then stable ID.
 * A milestone belongs to the completed game that first brings the league over it.
 * Division firsts use the current mapping until historical membership is supported.
 */
export function leagueHistory(games:Game[],rivalries:Rivalry[],now=Date.now()):LeagueHistoryEntry[] {
  const parents=new Map(rivalries.filter(r=>!r.deleted_at&&hasDistinctSides(r)&&['a','b'].every(s=>{
    const members=sidePlayers(r,s as 'a'|'b');return members.length<=2&&new Set(members.map(p=>p.id)).size===members.length;
  })).map(r=>[r.id,r]));
  const completed=games.filter(g=>!g.deleted_at&&g.ended_at&&parents.has(g.rivalry_id)&&Number.isFinite(Date.parse(g.started_at))&&Date.parse(g.started_at)<=Date.parse(g.ended_at)&&Date.parse(g.ended_at)<=now)
    .sort((a,b)=>Date.parse(a.ended_at!)-Date.parse(b.ended_at!)||Date.parse(a.started_at)-Date.parse(b.started_at)||a.id.localeCompare(b.id));
  const entries:LeagueHistoryEntry[]=[],debuted=new Set<string>(),scorelines=new Set<string>(),wins=new Set<string>(),defeats=new Map<string,number>(),meetings=new Map<string,number>();
  let goals=0,time=0,upset=false;
  const records={run:0,comeback:0,'high-score':0};
  completed.forEach((game,index)=>{
    const rivalry=parents.get(game.rivalry_id)!,a=sidePlayers(rivalry,'a'),b=sidePlayers(rivalry,'b'),players=[...a,...b],ids=players.map(p=>p.id);
    const entry:LeagueHistoryEntry={game,rivalry,players,at:game.ended_at!,moments:[],score:score(game.goals)};
    const add=(m:Omit<HistoryMoment,'playerIds'>&{playerIds?:string[]})=>entry.moments.push({...m,playerIds:m.playerIds??ids});
    if((index+1)%50===0)add({kind:'games',category:'milestones',title:`${count(index+1)} games played`,value:index+1,unit:'games'});
    const ms=game.goals.reduce((max,g)=>Number.isFinite(g.elapsed_ms)?Math.max(max,g.elapsed_ms):max,0);
    for(let threshold=(Math.floor(time/14400000)+1)*14400000;threshold<=time+ms;threshold+=14400000)
      add({kind:'hours',category:'milestones',title:`${threshold/3600000} hours at the table`,value:threshold/3600000,unit:'hours'});
    time+=ms;
    const sorted=orderedGoals(game.goals);
    for(let threshold=(Math.floor(goals/500)+1)*500;threshold<=goals+sorted.length;threshold+=500){
      const goalIndex=threshold-goals-1,goal=sorted[goalIndex],scorer=players.find(p=>p.id===goalPlayer(goal,rivalry));
      add({kind:'goals',category:'milestones',title:`${count(threshold)} league goals`,value:threshold,unit:'goals',goalId:goal.id,
        detail:`Goal ${goalIndex+1} of this game${scorer?` · ${goal.flags.includes('own_goal')?'own goal by':'scored by'} ${scorer.name}`:''}`});
    }
    goals+=sorted.length;
    for(const player of players)if(!debuted.has(player.id)){
      debuted.add(player.id);add({kind:'debut',category:'players',title:`${player.name} joins the league`,detail:'First recorded game',playerIds:[player.id]});
    }
    const final=entry.score,key=`${Math.max(final.a,final.b)}–${Math.min(final.a,final.b)}`;
    if(!scorelines.has(key)){scorelines.add(key);add({kind:'scoreline',category:'firsts',title:`${key} makes its debut`,detail:'First recorded scoreline',unit:key});}
    const w=winner(game);
    if(w&&a.length===1&&b.length===1){
      const victor=sidePlayers(rivalry,w)[0],loser=sidePlayers(rivalry,otherSide(w))[0];
      const pair=JSON.stringify([victor.id,loser.id]),reverse=JSON.stringify([loser.id,victor.id]);
      if(!wins.has(pair)){
        // Remember even an unfeatured first win, so a later rematch cannot qualify.
        wins.add(pair);
        const losses=defeats.get(pair)??0;
        if(losses>=BREAKTHROUGH_LOSSES){
          add({kind:'first-win',category:'firsts',title:`${victor.name} beats ${loser.name} for the first time`,
            detail:`After ${losses} previous defeats · 1v1`});
        }
      }
      defeats.set(reverse,(defeats.get(reverse)??0)+1);
      if(!upset&&playerDivision(victor)==='d2'&&playerDivision(loser)==='d1'){
        upset=true;add({kind:'upset',category:'firsts',title:'Division 2 breaks through',detail:`${victor.name} delivers the first 1v1 win over Division 1, against ${loser.name}`});
      }
    }
    const rivalryKey=rosterKey(a,b),n=(meetings.get(rivalryKey)??0)+1;meetings.set(rivalryKey,n);
    if(n===25||n%50===0)add({kind:'rivalry',category:'rivalries',title:`${n} meetings. One rivalry.`,value:n,unit:'meetings'});
    const highlights=gameHighlights(game);
    const candidates=[{kind:'run' as const,value:highlights.moments.run?.value??0,label:'Longest scoring run',unit:'straight goals'},
      {kind:'comeback' as const,value:highlights.moments.comeback?.value??0,label:'Biggest comeback',unit:'goals down'},
      {kind:'high-score' as const,value:sorted.length,label:'Highest-scoring game',unit:'combined goals'}];
    for(const c of candidates){const old=records[c.kind];if(c.value>old){
      records[c.kind]=c.value;
      if(old>0){
        const side=c.kind==='high-score'?null:highlights.moments[c.kind]?.side;
        const holder=side?`${sidePlayers(rivalry,side).map(p=>p.name).join(' & ')} · `:'';
        add({kind:c.kind,category:'records',title:c.label,value:c.value,unit:c.unit,detail:`${holder}${c.value} ${c.unit} · previous record: ${old}`});
      }
    }}
    if(entry.moments.length)entries.push(entry);
  });
  return entries.reverse();
}
