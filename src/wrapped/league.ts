import { sidePlayers, goalPlayer, hasDistinctSides, allPlayers } from '../lib/participants';
import { eligible } from '../lib/tournaments';
import { creditedSide, matchPointSide, orderedGoals, winner } from '../lib/stats';
import { divisionQualifiers } from '../lib/divisionRecords';
import { SEASON_ONE_START } from '../lib/seasons';
import { gameDate } from '../lib/time';
import { otherSide, type Data, type Side } from '../lib/types';

const minute=60_000;
const hour=60*minute;
const key=(ids:string[])=>JSON.stringify([...ids].sort());
export type Fixture={
  id:string; end:number; winners:string[]; losers:string[]; score:string; date:string;
};
type Cycle={games:Fixture[]; span:number};
type Shot={number:number; name:string; jerseys:string[]; rung:string; game:Fixture; score:string; own:boolean};
function track(label:string,step:number){
  return {label,step,total:0,shots:[] as Shot[]};
}
function count(series:ReturnType<typeof track>,shot:Shot){
  series.total++;
  if(series.total===1||series.total%series.step===0)series.shots.push({...shot,number:series.total});
}
type Pair={names:string[]; meetings:number; wins:number; losses:number; game?:Fixture; fastest?:number};
type SaveSide={names:string[]; total:number; wins:number; best:number; game:Fixture};

export function leagueReview(data:Data,asOf=Date.now()){
  const now=Math.min(asOf,SEASON_ONE_START-1);
  const rivals=new Map(data.rivalries.filter(r=>!r.deleted_at&&hasDistinctSides(r)).map(r=>[r.id,r]));
  const games=data.games.flatMap(game=>{
    if(game.deleted_at||!game.ended_at||!eligible(game)||!rivals.has(game.rivalry_id))return [];
    const end=Date.parse(game.ended_at);
    if(!Number.isFinite(end)||end>now)return [];
    const win=winner(game);
    return win?[{game,win,end}]:[];
  }).sort((a,b)=>a.end-b.end||a.game.id.localeCompare(b.game.id));
  const players=allPlayers([...rivals.values()],data.players).map(({id,name,appearance,created_at})=>({id,name,appearance,created_at}));
  const qualified=divisionQualifiers(games.map(entry=>entry.game),data.rivalries,now);
  const names=new Map(players.map(p=>[p.id,p.name]));
  const cast=new Map<string,{name:string; debut:Fixture; first?:Shot; games:number; wins:number}>();
  const latestDuel=new Map<string,Fixture>();
  const pairs=new Map<string,Pair>();
  const savesBySide=new Map<string,SaveSide>();
  const saveGames:{game:Fixture; winnerSaves:number; loserSaves:number}[]=[];
  // Only the Credits illustration assigns these two legacy doubles goals.
  const openingCredits=['josh','brooks'];
  // A → B followed by B → C. Only the latest opening edge matters for a shortest loop.
  const lostTo=new Map<string,Map<string,Fixture>>();
  const paths=new Map<string,Map<string,[Fixture,Fixture]>>();
  const all=track('Goals',1000),dunks=track('Dunks',100),banks=track('Banks',100),ownGoals=track('Own goals',50);
  const winners=track('Game-winners',100),survivals=track('Match points saved',50);
  const touches:{id:string;shot:Shot;gameNumber:number;tableMs:number;occurredAt:string}[]=[];
  const latest=new Map<string,number>();
  let start=0,finish=0,shortest=Infinity;
  const days=new Map<string,Fixture[]>(), teams=new Set<string>();
  let solos=0, closeCalls=0, duos=0, reversals=0;
  let time=0, playerTime=0;
  let loop:Cycle|undefined;
  for(const [i,{game,win,end}] of games.entries()){
    const r=rivals.get(game.rivalry_id)!;
    const loss=otherSide(win);
    const w=sidePlayers(r,win), l=sidePlayers(r,loss);
    const dayKey=gameDate(end),date=dayKey.split(',')[0];
    const fixture:Fixture={id:game.id,end,date,score:'',winners:w.map(p=>p.name),losers:l.map(p=>p.name)};
    if(!days.has(dayKey))days.set(dayKey,[]);
    days.get(dayKey)!.push(fixture);
    for(const side of [w,l]){
      for(const p of side){
        if(!cast.has(p.id))cast.set(p.id,{name:p.name,debut:fixture,games:0,wins:0});
        const entry=cast.get(p.id)!;
        entry.games++;
        if(side===w)entry.wins++;
      }
      if(side.length===2)teams.add(key(side.map(p=>p.id)));
    }
    const scores:Record<Side,number>={a:0,b:0};
    const saves={a:0,b:0};
    let ms=0;
    const ordered=orderedGoals(game.goals);
    for(const g of ordered){
      const side=creditedSide(g), danger=matchPointSide(scores)===otherSide(side);
      if(danger)saves[side]++;
      scores[side]++;
      const score=scores[win]+'–'+scores[loss];
      ms=g.elapsed_ms;
      const actors=g.actor_side===win?w:l;
      const id=actors.length===1?actors[0].id:goalPlayer(g,r), own=g.flags.includes('own_goal');
      const jerseys=id && names.has(id)?[names.get(id)!]:actors.map(p=>p.name);
      const shot={number:all.total+1,game:fixture,score,own,rung:g.rung,jerseys,name:jerseys.join(' & ')};
      count(all,shot);
      if(own)count(ownGoals,shot);
      else {
        if(g.flags.includes('dunk'))count(dunks,shot);
        if(g.flags.includes('bank'))count(banks,shot);
        if(id&&qualified.has(id)){
          // The oldest of the latest goals is the tightest possible start for this finish.
          latest.delete(id);
          latest.set(id,touches.length);
          touches.push({id,shot,gameNumber:i+1,tableMs:time+ms,occurredAt:g.occurred_at});
          if(latest.size===qualified.size){
            const oldest=latest.values().next().value!;
            const span=shot.number-touches[oldest].shot.number+1;
            if(span<shortest){shortest=span;start=oldest;finish=touches.length;}
          }
        }
      }
      if(g===ordered.at(-1)&&side===win)count(winners,shot);
      if(danger)count(survivals,shot);
      if(id&&!own&&cast.has(id))cast.get(id)!.first??=shot;
      if(!id&&!own&&openingCredits.length){
        const duo=actors;
        if(key(duo.map(p=>p.name.trim().toLowerCase()))===key(['josh','brooks'])){
          const next=openingCredits.shift();
          const player=duo.find(p=>p.name.trim().toLowerCase()===next)!;
          cast.get(player.id)!.first??={...shot,name:player.name,jerseys:[player.name]};
        }
      }
    }
    fixture.score=scores[win]+'–'+scores[loss];
    if(ms>0&&Number.isFinite(ms)){time+=ms;playerTime+=ms*(w.length+l.length);}
    if(saves[win])closeCalls++;
    if(saves.a+saves.b){
      saveGames.push({game:fixture,winnerSaves:saves[win],loserSaves:saves[loss]});
      for(const side of [win,loss]){
        if(!saves[side])continue;
        const ids=key((side===win?w:l).map(p=>p.id));
        const entry=savesBySide.get(ids)??{names:side===win?fixture.winners:fixture.losers,total:0,wins:0,best:0,game:fixture};
        entry.total+=saves[side];
        if(side===win)entry.wins++;
        if(saves[side]>entry.best){entry.best=saves[side];entry.game=fixture;}
        savesBySide.set(ids,entry);
      }
    }
    if(w.length===1&&l.length===1){
      solos++;
      const a=w[0].id,b=l[0].id;
      const pair=key([a,b]);
      latestDuel.set(pair,fixture);
      const record=pairs.get(pair)??{names:[w[0].name,l[0].name],meetings:0,wins:0,losses:0};
      record.meetings++;
      pairs.set(pair,record);
      const path=paths.get(a)?.get(b);
      if(path && end-path[0].end<(loop?.span??Infinity))
        loop={games:[...path,fixture],span:end-path[0].end};
      if(!paths.has(b))paths.set(b,new Map());
      for(const [start,first] of lostTo.get(a)??[]){
        if(start===b)continue;
        const prev=paths.get(b)!.get(start);
        if(!prev||first.end>prev[0].end)paths.get(b)!.set(start,[first,fixture]);
      }
      if(!lostTo.has(b))lostTo.set(b,new Map());
      lostTo.get(b)!.set(a,fixture);
    }
    if(w.length===2&&l.length===2){
      duos++;
      for(const side of [w,l]){
        const pair=key(side.map(p=>p.id));
        const record:Pair=pairs.get(pair)??{names:side.map(p=>p.name),meetings:0,wins:0,losses:0};
        if(side===w)record.wins++;
        else record.losses++;
        record.game??=fixture;
        pairs.set(pair,record);
        const duel=latestDuel.get(pair);
        if(!duel||side!==w)continue;
        const gap=Date.parse(game.started_at)-duel.end;
        if(gap>=0&&gap<hour){
          reversals++;
          if(gap<(record.fastest??Infinity)){record.fastest=gap;record.game=fixture;}
        }
      }
    }
  }
  // Show each player's first appearance in the winning stretch, in scoring order.
  const firsts=new Map<string,typeof touches[number]>();
  for(let i=start;i<finish;i++){
    const touch=touches[i];
    if(!firsts.has(touch.id))firsts.set(touch.id,touch);
  }
  // Start both clocks at the opening goal, even if the run starts mid-game.
  const rollCall=Array.from(firsts.values(),({id,shot,gameNumber,tableMs,occurredAt})=>{
    const playMs=tableMs-touches[start].tableMs;
    const elapsedMs=Date.parse(occurredAt)-Date.parse(touches[start].occurredAt);
    return {id,shot,gameNumber,runGoal:shot.number-touches[start].shot.number+1,
      playMs,elapsedMs:elapsedMs>=playMs?elapsedMs:null};
  });
  const truces=[...pairs.values()].filter((p):p is Pair & {game:Fixture}=>p.meetings>0 && !!p.game)
    .sort((a,b)=>b.meetings-a.meetings||b.wins-a.wins);
  const rescuers=[...savesBySide.values()].sort((a,b)=>b.total-a.total||b.wins-a.wins);
  saveGames.sort((a,b)=>b.winnerSaves+b.loserSaves-a.winnerSaves-a.loserSaves||b.winnerSaves-a.winnerSaves);
  // Sorted by finish time, so equal totals keep the earliest day.
  const peak=[...days.values()].reduce((best,list)=>list.length>best.length?list:best,[] as Fixture[]);
  return {asOf:now,players,cast:[...cast.values()],lineup:players.filter(p=>qualified.has(p.id)).map(p=>p.name),
    count:games.length,goals:all.total,playerTime,solos,duos,days:days.size,time,teams:teams.size,peak,
    loop,truces,reversals,rescuers,saveGames,saved:survivals.total,closeCalls,rollCall,
    milestones:[all,dunks,banks,ownGoals,survivals,winners].filter(series=>series.total)};
}
export type League=ReturnType<typeof leagueReview>;
