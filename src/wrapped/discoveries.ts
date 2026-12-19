import type { Match } from './season';

const cap=(name:string)=>name.charAt(0).toUpperCase()+name.slice(1);
export const single=(m:Match)=>!m.partner && m.versus.length===1;
export const label=(m:Match)=>({id:m.id,date:m.date,score:m.score,versus:m.versus,partner:m.partner});
const unique=(values:string[])=>new Set(values).size;
const words=(names:string[])=>new Intl.ListFormat('en',{type:'conjunction'}).format(names.map(cap));

export function origin(games:Match[], firstWins:Map<string,Match>, featuredId:string, id:string){
  const solo=games.filter(single);
  const first=solo.find(m=>m.won);
  const debut=solo[0];
  const step=(m:Match,caption:string)=>({...label(m),caption});
  function intro(title:string,body:string,steps:ReturnType<typeof step>[]){
    return {title,body,steps,gameNumber:games.indexOf(first??debut)+1,attempt:first?solo.indexOf(first)+1:0};
  }
  if(!first)return intro('Your first rival','Your singles season opened against '+cap(debut.versus[0])+'. You went on to face '+unique(solo.map(m=>m.versus[0]))+' different opponents.',[step(debut,'Singles debut')]);
  const opponent=first.versus[0], name=cap(opponent);
  const reverse=games.find(m=>m.id===firstWins.get(opponent)?.id);
  if(reverse && single(reverse) && !reverse.won && !(reverse===debut && solo[1]===first && reverse.date!==first.date)){
    const shared=games.find(m=>m.partner===opponent && m.won && m.end<Math.min(first.end,reverse.end) && m.id!==featuredId);
    const steps=[first,reverse].sort((a,b)=>a.end-b.end).map(m=>step(m,m.won?'Your first solo win':name+'’s first solo win'));
    if(shared) return intro('Teammates first','You and '+name+' won together before either of you won alone. Then you gave each other your first singles wins.',[step(shared,'A win together'),...steps]);
    return intro('A pair of firsts','You got your first singles win against '+name+'. '+name+' got theirs against you'+(first.date===reverse.date?' on the very same day.':'.'),steps);
  }
  const earlier=solo.find(m=>!m.won&&m.versus[0]===opponent&&m.end<first.end);
  if(earlier){
    const run=first.points.findIndex(p=>p.them>0);
    return intro('The rematch','You lost '+earlier.score+' to '+name+'. '+(run>=4?'You opened the rematch with '+run+' unanswered goals':'You came back for another shot')+' and earned your first singles win.',[step(earlier,'First meeting'),step(first,'First solo win')]);
  }
  const goals=first.points.filter(p=>p.by===id&&!p.own);
  const rungs=unique(goals.map(p=>p.rung));
  const last=first.points.at(-1)!;
  const finish=rungs===4?'You scored from every rung.':last.by===id&&!last.own?'You finished it from '+last.rung+'.':'It ended '+first.score+'.';
  const teamGames=games.indexOf(debut);
  const steps=debut!==first?[step(debut,'Singles debut')]:teamGames?[step(games[0],'League debut')]:[];
  return intro(debut===first?'First try':'The breakthrough',
    (teamGames?'After '+teamGames+' team '+(teamGames===1?'game':'games')+', you':'You')+(debut===first?' beat '+name+' on your singles debut. ':' beat '+name+' for your first singles win. ')+finish,
    [...steps,step(first,'First solo win')]);
}

// Three different partners from the same quartet give all possible pairings.
// Use one real game per pairing, in order. Keep the featured replay separate.
export function shuffle(games:Match[], used:Set<string>){
  const sessions=new Map<string,Match[]>();
  for(const m of games){
    if(!m.partner || m.versus.length!==2 || used.has(m.id))continue;
    const key=JSON.stringify([m.date,...[m.partner,...m.versus].sort()]);
    const group=sessions.get(key)??[];
    group.push(m);
    sessions.set(key,group);
  }
  const options=[];
  for(const group of sessions.values()){
    for(let i=0;i<group.length;i++){
      const round=new Map<string,Match>();
      for(const m of group.slice(i)){
        if(m.start-group[i].start>90*60000)break;
        if(!round.has(m.partner!))round.set(m.partner!,m);
        if(round.size===3){
          const lineup=[...round.values()];
          options.push({wins:lineup.filter(x=>x.won).length,games:lineup.map(m=>({...label(m),partner:m.partner!,won:m.won}))});
          break;
        }
      }
    }
  }
  return options.sort((a,b)=>b.wins-a.wins)[0]??null;
}

export function discoveries(games:Match[],id:string,firsts:string[]){
  const mine=(m:Match)=>m.points.filter(p=>p.by===id&&!p.own);
  const finishes=games.filter(m=>{
    const goal=m.points.at(-1)!;
    return m.won && goal.by===id && !goal.own;
  });
  const winners=finishes.map(m=>{
    const p=m.points.at(-1)!;
    return {...label(m),rung:p.rung,extra:p.us>10,dunk:p.dunk,bank:p.bank};
  });
  const teamWins=games.filter(m=>m.won && m.partner).length;
  const team=winners.filter(m=>m.partner).length;
  const both=finishes.filter(m=>mine(m)[0]===m.points[0]).length;
  const all=finishes.filter(m=>unique(mine(m).map(p=>p.rung))===4).length;
  const goalie=winners.filter(m=>m.rung==='goalie').length;
  const extra=winners.filter(m=>m.extra).length;
  const saves=games.filter(m=>m.won&&mine(m).some(p=>p.save)).length;
  const escapes=games.filter(m=>m.won&&m.deficit>=3).length;
  const reach=unique(winners.flatMap(m=>m.versus));
  const quick=finishes.filter(m=>m.points.at(-1)!.at<300000&&m.time.every(Number.isFinite)).length;
  const runs=finishes.map(m=>{
    const firstReply=m.points.findIndex(p=>p.them>0);
    return firstReply<0?m.points.length:firstReply;
  }).filter(n=>n>=5);
  const banks=games.flatMap(m=>mine(m)).filter(p=>p.bank).length;
  const choices:{title:string;body:string;weight:number}[]=[];
  function add(weight:number,title:string,body:string){
    if(weight>0)choices.push({weight,title,body});
  }
  if(firsts.length>=3)add(110,'The Gatekeeper',words(firsts)+' all got their first singles win against you.');
  if(both>=5)add(both*1.8,'The Bookends','You opened the scoring and hit the winner in '+both+' games.');
  if(team>=2)add(team/teamWins*95,'The Closer','You scored the winner in '+team+' of your '+teamWins+' wins with a teammate.');
  if(team>=3)add(Math.min(team,7)*9,'The Finisher','You got the final touch in '+team+' team wins, alongside '+unique(winners.flatMap(m=>m.partner?[m.partner]:[]))+' different partners.');
  if(all>=3)add(all*3.8,'The Complete Kit','In '+all+' wins you scored from all four rungs and put away the winner yourself.');
  if(goalie>=2){
    add(goalie*5.5,'The Long Ranger','You scored '+goalie+' game-winners from goalie. The longest shot on the table became your last word.');
    add(goalie/winners.length*230,'The Sniper','From the back of the table, you hit '+goalie+' of your '+winners.length+' winning shots from goalie.');
  }
  if(extra>=2)add(extra*5,'Overtime Regular','You scored the deciding goal '+extra+' times after the score reached 9–9.');
  if(saves>=2)add(saves*6,'The Escape Artist','You personally saved match point in '+saves+' games that you went on to win.');
  if(escapes>=2)add(escapes*5,'The Comeback','You won '+escapes+' games after falling at least three goals behind.');
  if(quick>=2)add(quick*2.5,'The Sprinter','You hit the winning shot in '+quick+' games that took less than five minutes of table time.');
  if(runs.length)add(Math.max(...runs)*5,'The Head Start','You scored the winner after your side opened with '+Math.max(...runs)+' unanswered goals.');
  if(banks>=2)add(Math.min(banks*1.5,36),'The Banker','You put away '+banks+' bank shots this season. The wall was part of your attack.');
  if(reach>=2){
    const pair=winners.find(m=>m.versus.length===2);
    const count=winners.length===1?'1 winning shot':winners.length+' winning shots';
    const example=pair&&reach>winners.length?' One sealed a '+pair.score+' win over '+words(pair.versus)+'.':'';
    add(reach*3,'The Collector','You hit '+count+' against '+reach+' different opponents.'+example);
  }
  const rungs=unique(games.flatMap(m=>mine(m).map(p=>p.rung)));
  if(rungs===4)add(12,'The All-Rounder','You scored from all four rungs. Every rod on the table got a turn.');
  add(1,'The Regular','You played on '+unique(games.map(m=>m.date))+' different days and faced '+unique(games.flatMap(m=>m.versus))+' different players.');
  return {winners,choices:choices.sort((a,b)=>b.weight-a.weight)};
}

type Candidate=ReturnType<typeof discoveries>['choices'][number];
// Reserve the most distinctive titles first. A second strong story is better
// than giving out the same title repeatedly, but never invent a qualification.
export function assignSignatures(roster:{player:string;choices:Candidate[]}[]){
  const assigned=new Map<string,Candidate>();
  const taken=new Set<string>();
  const ranked=roster.flatMap(s=>s.choices.map(choice=>({player:s.player,choice})))
    .sort((a,b)=>b.choice.weight-a.choice.weight);
  for(const {player,choice} of ranked){
    if(taken.has(choice.title)||assigned.has(player)||choice.weight<10)continue;
    taken.add(choice.title);
    assigned.set(player,choice);
  }
  return roster.map(s=>{
    const {title,body}=assigned.get(s.player)??s.choices[0];
    return {title,body};
  });
}

type CastMember={
  player:string; rival:string; partner?:string; together:number;
  featured:ReturnType<typeof label>; table:{longest:{id:string}}|null;
};
export function cameos(player:string, games:Match[], roster:CastMember[], firstWins:Map<string,Match>, used:Set<string>){
  const appearances=[];
  for(const other of roster){
    const name=other.player;
    if(name===player)continue;
    const meetings=games.filter(m=>m.partner===name||m.versus.includes(name));
    if(!meetings.length)continue;
    const candidates:{m:Match;reason:string;weight:number}[]=[];
    for(const m of meetings){
      const withThem=m.partner===name;
      const role=withThem?'Teammate':'Opponent';
      if(m.id===other.featured.id)candidates.push({m,reason:role+' in their featured game',weight:10});
      if(m.id===firstWins.get(name)?.id)candidates.push({m,reason:'Their first singles win',weight:9});
      if(m.id===other.table?.longest.id)candidates.push({m,reason:role+' in their longest game',weight:8});
    }
    const partners=meetings.filter(m=>m.partner===name);
    if(other.partner===player&&partners.length>=3)candidates.push({m:partners.at(-1)!,reason:'Most frequent teammate · '+partners.length+' games',weight:6});
    const solos=meetings.filter(single);
    if(other.rival===player&&solos.length>=3)candidates.push({m:solos.at(-1)!,reason:'Your rivalry made their recap',weight:7});
    const close=meetings.filter(m=>m.points.at(-1)!.us>=9&&m.points.at(-1)!.them>=9);
    if(close.length)candidates.push({m:close.at(-1)!,reason:'Overtime '+(close.at(-1)!.partner===name?'together':'as rivals')+' · '+close.at(-1)!.score,weight:4});
    if(partners.length)candidates.push({m:partners[0],reason:'First game as teammates',weight:3});
    candidates.push({m:meetings[0],reason:'Your first meeting',weight:1});
    const best=candidates.sort((a,b)=>b.weight-a.weight).find(c=>!used.has(c.m.id));
    if(best)appearances.push({name,reason:best.reason,weight:best.weight,...label(best.m)});
  }
  const ids=new Set<string>();
  return appearances.sort((a,b)=>b.weight-a.weight).filter(c=>{
    if(ids.has(c.id))return false;
    ids.add(c.id);
    return true;
  }).slice(0,3);
}
