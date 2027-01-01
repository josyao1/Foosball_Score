import { classicScore } from '../lib/hallOfFame';
import { eloNumber } from '../lib/elo';
import { hybridEloRatings } from '../lib/hybridElo';
import { assignSignatures, bestWins, discoveries, origin, shuffle, single, label as matchLabel } from './discoveries';
import { divisionQualifiers } from '../lib/divisionRecords';
import { playerDivision, type Division } from '../lib/divisions';
import { allPlayers, goalPlayer, hasDistinctSides, sidePlayers } from '../lib/participants';
import { SEASON_ONE_START } from '../lib/seasons';
import { creditedSide, matchPointSide, orderedGoals, winner } from '../lib/stats';
import { eligible } from '../lib/tournaments';
import { otherSide, type Data, type Player, type Rung } from '../lib/types';
import { dateFormatter } from '../lib/time';

export type CrownId = 'league' | Division;
export type Result = { id:string; date:string; wonBy:string; lostBy:string; score:string };
export type Reign = { start:Result; defenses:Result[] };
export type Point = { us:number; them:number; at:number; by:string; rung:Rung; own:boolean; dunk:boolean; bank:boolean; save:boolean; number:number };
export type Match = {
  id:string; date:string; start:number; end:number; versus:string[]; partner?:string; won:boolean;
  score:string; points:Point[]; time:number[]; changes:number; deficit:number; stopped:number;
};
export type Film = Pick<Match,'id'|'date'|'versus'|'partner'|'score'|'points'>;
const day = dateFormatter({month:'short',day:'numeric'});
const format = (ours:number,theirs:number) => ours+'–'+theirs;

// The first result awards a crown. A successful defense never starts a new reign.
export function contest(reigns:Reign[], result:Result) {
  const current=reigns.at(-1);
  if (!current || result.lostBy===current.start.wonBy) reigns.push({start:result,defenses:[]});
  else if (result.wonBy===current.start.wonBy) current.defenses.push(result);
}

function frequency(games:Match[], key:(m:Match)=>string) {
  const counts=new Map<string,number>();
  for (const m of games) counts.set(key(m), (counts.get(key(m))??0)+1);
  return [...counts].sort((a,b)=>b[1]-a[1]);
}

function story(person:Player, games:Match[],firstWins:Map<string,Match>) {
  const solo=games.filter(single);
  const duos=games.filter(x=>x.partner);
  const opponents=frequency(solo,x=>x.versus[0]);
  const partners=frequency(duos,x=>x.partner!);
  // Prefer a recurring series where both players won. Balance the record
  // against the overall goal gap, tight finishes and a capped sample bonus.
  const duel=opponents.map(([name,n])=>{
    const series=solo.filter(m=>m.versus[0]===name);
    const wins=series.filter(m=>m.won).length;
    const scores=series.map(m=>m.points.at(-1)!);
    const us=scores.reduce((sum,p)=>sum+p.us,0);
    const them=scores.reduce((sum,p)=>sum+p.them,0);
    const close=scores.filter(p=>Math.abs(p.us-p.them)<=2).length;
    const turns=series.filter((m,i)=>i>0&&m.won!==series[i-1].won).length;
    const tier=wins && wins<n ? (n>=3?2:1) : 0;
    const balance=2*Math.min(wins,n-wins)/n;
    const weight=40*balance+25/(1+Math.abs(us-them)/n)+20*close/n+15*Math.min(n,12)/12;
    return {name,series,tier,weight,stats:{wins,us,them,close,turns}};
  }).sort((a,b)=>b.tier-a.tier||b.weight-a.weight||b.series.length-a.series.length||a.name.localeCompare(b.name))[0];
  const {series,name:rival}=duel;
  const days=new Map<string,number>();
  let total=0,longest:{id:string;ms:number}|null=null;
  for(const m of games){
    if(!m.time.every(Number.isFinite))continue;
    const ms=m.points.at(-1)!.at;
    total+=ms;
    days.set(m.date,(days.get(m.date)??0)+ms);
    if(!longest||ms>longest.ms)longest={id:m.id,ms};
  }
  const peak=[...days].sort((a,b)=>b[1]-a[1])[0];
  const table=longest?{total,days:days.size,longest,peak:{date:peak[0],ms:peak[1]}}:null;
  const partner=partners[0]?.[0];
  const tandem=duos.filter(x=>x.partner===partner);
  // If the opening story already covers the Cast rivalry, widen the clock
  // chapter to the whole singles season rather than showing the pair again.
  const wholeSeason=firstWins.get(rival)?.versus[0]===person.name && firstWins.get(person.name)?.versus[0]===rival && opponents.length>1;
  const timed=(wholeSeason?solo:series).filter(x=>x.time.every(Number.isFinite));
  const time=[0,1,2].map(i=>timed.reduce((s,x)=>s+x.time[i],0));
  const wins=solo.filter(x=>x.won);
  const revenge=solo.flatMap((m,i)=>{
    const prev=solo[i-1], gap=m.start-prev?.end;
    if (prev && !prev.won && m.won && gap>=0 && gap<=600000 && prev.versus[0]===m.versus[0])
      return [{before:matchLabel(prev),after:matchLabel(m),gap}];
    return [];
  }).sort((a,b)=>a.gap-b.gap);
  const switches=solo.flatMap(loss=>{
    if (loss.won) return [];
    const win=duos.find(m=>m.won && m.partner===loss.versus[0] && m.start>=loss.end && m.start-loss.end<=600000);
    return win ? [{before:matchLabel(loss),after:matchLabel(win),gap:win.start-loss.end}] : [];
  }).sort((a,b)=>a.gap-b.gap);
  const streak=[...wins].sort((a,b)=>b.stopped-a.stopped)[0];
  const busy=frequency(games,x=>x.date).map(([date,n])=>{
    const thatDay=games.filter(m=>m.date===date);
    return {date,n,people:[...new Set(thatDay.flatMap(x=>x.versus))],wins:thatDay.filter(x=>x.won).length};
  }).sort((a,b)=>b.people.length-a.people.length)[0];
  const personal=(x:Match)=>x.points.filter(p=>p.by===person.id&&!p.own);
  const saves=(x:Match)=>personal(x).filter(p=>p.save).length;
  const finish=(x:Match)=>x.won&&personal(x).at(-1)===x.points.at(-1);
  const pick=(list:Match[],metric:(x:Match)=>number)=>[...list].sort((a,b)=>metric(b)-metric(a))[0];
  const shortest=pick(wins.filter(x=>Number.isFinite(x.time[0])),x=>-x.time[0]);
  const circuit=games.flatMap(x=>x.points.flatMap((p,i)=>{
    const run=x.points.slice(i,i+4);
    if(new Set(run.map(o=>o.rung)).size!==4 || !run.every(o=>o.by===person.id&&!o.own))return [];
    return [{x,gap:run[3].at-p.at,run}];
  })).sort((a,b)=>a.gap-b.gap)[0];
  const milestone=games.flatMap(x=>personal(x).filter(p=>p.number%1000===0).map(p=>({x,p}))).at(-1);
  const double=pick(duos.filter(finish),x=>personal(x).length);
  const comeback=pick(wins,x=>saves(x));
  const stand=pick(solo,saves);
  const film=(m:Match,headline:string,title:string,body:string)=>({
    ...matchLabel(m),points:m.points,headline,title,body
  });
  const name=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
  // Pick an editorial theme per player for the preview. All numbers and
  // lineups are derived from the source game and the replay always follows it.
  function highlight() {
    const n=person.name.toLowerCase();
    if(n==='josh' && shortest) {
      const x=shortest;
      return film(x,(x.time[0]/1000).toFixed(1)+' sec','was all you needed.',
        'Down '+x.deficit+' against '+name(x.versus[0])+', you came back to win '+x.score+'. That’s all the time you spent in front.');
    }
    if(n==='brooks' && streak?.stopped) return film(streak,streak.stopped+' wins','and then came you.',
      name(streak.versus[0])+' had won that many singles games in a row. You ended the run '+streak.score+(streak.deficit?'':' without ever trailing')+'.');
    if(n==='andrew' && circuit) return film(circuit.x,Math.round(circuit.gap/1000)+' sec','to use every rung.',
      'Four straight goals against '+name(circuit.x.versus[0])+'. '+circuit.run.map(p=>name(p.rung)).join(' → ')+'.');
    if(n==='drew' && milestone) return film(milestone.x,'#'+milestone.p.number.toLocaleString('en-US'),'has your name on it.',
      'You scored the league’s '+milestone.p.number.toLocaleString('en-US')+'th goal from '+milestone.p.rung+' to make it '+format(milestone.p.us,milestone.p.them)+' against '+name(milestone.x.versus[0])+'.');
    if(n==='jeremy'){
      const x=duos.find(m=>finish(m)&&personal(m).length===2&&personal(m)[0].rung==='goalie'&&personal(m)[1].rung==='attacker');
      if(x) return film(x,Math.round((personal(x)[1].at-personal(x)[0].at)/1000)+' sec','from end to end.',
        'You scored twice. Once from goalie, then from attacker to win it for you and '+name(x.partner!)+'.');
    }
    if(n==='thomas'||n==='aiden'){
      const x=pick(duos.filter(m=>finish(m)&&personal(m).at(-1)?.rung===(n==='thomas'?'attacker':'goalie')),m=>personal(m).length)??double;
      if(x) {
        const last=personal(x).at(-1)!;
        return film(x,personal(x).length+' of '+last.us,'and the final word.',
          'You and '+name(x.partner!)+' won '+x.score+'. '+(saves(x)?'You saved match point and hit the winner':'You hit the winner')+' from '+last.rung+'.');
      }
    }
    if(n==='frank'&&saves(stand)) return film(stand,saves(stand)+' saves','one more ball.',
      name(stand.versus[0])+' had match point. You answered '+saves(stand)+' times in a '+Math.floor(stand.points.at(-1)!.at/60000)+'-minute game that finished '+stand.score+'.');
    if(comeback && saves(comeback)) {
      const x=comeback, count=saves(x);
      if(x.deficit===count && x.stopped===count)return film(x,[count,count,count].join(' · '),name(x.versus[0])+' knows why.',
        count+' goals down. '+count+' match points saved. And you ended a '+count+'-win singles streak.');
      const middle=x.points.map(p=>p.by===person.id&&!p.own&&p.rung==='middle'?'m':'-').join('').match(/m+/g);
      const longest=Math.max(0,...(middle??[]).map(run=>run.length));
      if(longest>=5&&finish(x))return film(x,longest+' straight','all from middle.',
        'You saved '+count+' match points against '+name(x.versus[0])+'. The goal that sealed it came from '+x.points.at(-1)!.rung+'.');
      return film(x,count+' saves','from the brink.',
        'You fell behind by '+x.deficit+' against '+name(x.versus[0])+'. You survived '+count+' match '+(count===1?'point':'points')+' and won '+x.score+'.');
    }
    const x=pick(games,m=>personal(m).length);
    return film(x,x.score,'your biggest haul.', 'You scored '+personal(x).length+' goals on '+x.date+'.');
  }
  const featured=highlight();
  const pair=tandem.find(m=>m.won)??tandem[0];
  return {
    player:person.name,division:playerDivision(person,SEASON_ONE_START-1),games:games.length,
    solo:solo.length,rival,duel:duel.stats,table,opponents:opponents.length,meetings:series.length,
    series:series.map(m=>({won:m.won,...matchLabel(m)})),
    partner,partners:partners.length,together:tandem.length,togetherWins:tandem.filter(x=>x.won).length,
    pair:pair && matchLabel(pair),faced:games.filter(x=>x.versus.includes(partner)).length,
    time,wholeSeason,changes:timed.reduce((s,x)=>s+x.changes,0),timed:timed.length,
    closest:timed.length?matchLabel([...timed].sort((a,b)=>b.time[1]-a.time[1])[0]):null,
    featured,revenge,switches,busy,
    streak:streak?.stopped && streak.id!==featured.id?{...matchLabel(streak),length:streak.stopped}:null
  };
}

export function seasonReview(data:Data,asOf=Date.now(),{includeCrowns=true}={}){
  const now=Math.min(asOf,SEASON_ONE_START-1);
  const rivalries=new Map(data.rivalries.filter(r=>!r.deleted_at&&hasDistinctSides(r)).map(r=>[r.id,r]));
  const players=allPlayers([...rivalries.values()],data.players);
  const cleanPlayers=players.map(({id,name,created_at,appearance})=>({id,name,created_at,appearance}));
  const names=new Map(players.map(p=>[p.id,p.name]));
  const games=data.games.filter(g=>!g.deleted_at&&g.ended_at&&Date.parse(g.ended_at)<=now&&eligible(g)&&winner(g)&&rivalries.has(g.rivalry_id))
    .sort((a,b)=>Date.parse(a.ended_at!)-Date.parse(b.ended_at!)||a.id.localeCompare(b.id));
  const qualified=divisionQualifiers(games,data.rivalries,now);
  const history=new Map<string,Match[]>(),runs=new Map<string,number>();
  const crowns:Record<CrownId,Reign[]>={league:[],d1:[],d2:[]};
  let number=0;
  for(const game of games){
    const r=rivalries.get(game.rivalry_id)!;
    const sides={a:sidePlayers(r,'a'),b:sidePlayers(r,'b')};
    const win=winner(game)!,loss=otherSide(win);
    const a=sides[win][0],b=sides[loss][0];
    const isSolo=sides.a.length===1 && sides.b.length===1;
    const date=day(game.ended_at!);
    let last=0,changes=0,leader='',valid=true;
    const scores={a:0,b:0},time={a:0,b:0,tied:0},deficit={a:0,b:0};
    const points=orderedGoals(game.goals).map(g=>{
      const k=creditedSide(g),t=g.elapsed_ms;
      const save=matchPointSide(scores)===otherSide(k);
      valid=valid&&Number.isFinite(t)&&t>=last;
      time[scores.a===scores.b?'tied':scores.a>scores.b?'a':'b']+=t-last;
      last=t;
      scores[k]++;
      if(scores.a!==scores.b){
        const next=scores.a>scores.b?'a':'b';
        if(leader&&leader!==next) changes++;
        leader=next;
      }
      const l=otherSide(k);
      deficit[l]=Math.max(deficit[l],scores[k]-scores[l]);
      return {...scores,at:t,by:goalPlayer(g,r)??'',rung:g.rung,own:g.flags.includes('own_goal'),dunk:g.flags.includes('dunk'),bank:g.flags.includes('bank'),save,number:++number};
    });
    const stopped=isSolo?(runs.get(b.id)??0):0;
    if(isSolo){
      runs.set(a.id,(runs.get(a.id)??0)+1);
      runs.set(b.id,0);
      if(includeCrowns){
        const result={id:game.id,date,wonBy:a.name,lostBy:b.name,score:format(scores[win],scores[loss])};
        contest(crowns.league,result);
        const division=playerDivision(a,now);
        if(division===playerDivision(b,now)&&qualified.has(a.id)&&qualified.has(b.id))contest(crowns[division],result);
      }
    }
    for(const k of ['a','b'] as const)for(const p of sides[k]){
      const l=otherSide(k);
      const list=history.get(p.id)??[];
      list.push({id:game.id,date,start:Date.parse(game.started_at),end:Date.parse(game.ended_at!),
        versus:sides[l].map(o=>o.name),partner:sides[k].find(o=>o.id!==p.id)?.name,
        won:k===win,score:format(scores[k],scores[l]),changes,stopped:k===win?stopped:0,
        deficit:deficit[k],time:valid&&last>0?[time[k],time.tied,time[l]]:[NaN,NaN,NaN],
        points:points.map(q=>({...q,us:q[k],them:q[l]}))});
      history.set(p.id,list);
    }
  }
  const firstWins=new Map<string,Match>();
  for(const p of players){
    const first=history.get(p.id)?.find(m=>single(m)&&m.won);
    if(first&&qualified.has(p.id))firstWins.set(p.name,first);
  }
  const elo=hybridEloRatings(games,data.rivalries,data.players,'solo',now);
  // Compute game drama once, shared by both players in a doubles win.
  const drama=new Map(games.map(g=>[g.id,classicScore(g)?.total??0]));
  const ratings=new Map(elo.rows.map(r=>[r.player.id,eloNumber(r.rating)]));
  const roster=players.filter(p=>qualified.has(p.id))
    .sort((a,b)=>a.name.localeCompare(b.name)).map(p=>{
      const s=story(p,history.get(p.id)!,firstWins);
      s.featured.points=s.featured.points.map(q=>({...q,by:names.get(q.by)??''}));
      const matches=history.get(p.id)!;
      const start=origin(matches,firstWins,s.featured.id,p.id);
      const used=new Set([s.featured.id,...start.steps.map(m=>m.id)]);
      const rotation=shuffle(matches,used);
      const firsts=[...firstWins].filter(([,m])=>m.versus[0]===s.player).map(([name])=>name);
      const {winners,choices}=discoveries(matches,p.id,firsts);
      const best=bestWins(matches,p.id,drama,m=>elo.impacts.get(m.id)?.changes.find(c=>c.player.id===p.id)?.expected);
      return {...s,best,debut:matches[0].date,start,rotation,winners,choices,elo:ratings.get(p.id)!};
    });
  const signatures=assignSignatures(roster);
  const stories=roster.map(({choices,...s},i)=>{
    const earned=(['league',s.division] as const).filter(k=>crowns[k].some(r=>r.start.wonBy===s.player));
    const used=new Set([s.featured.id,...s.start.steps.map(m=>m.id)]);
    const rotation=s.rotation && s.rotation.wins>=2?s.rotation:null;
    const third=rotation?'Shuffle':s.together>=4 && (s.partner!==s.rival||s.together>=10)?'Same side':
      earned.length && (s.switches.length>=2||s.revenge.length>=3)?'Plot twist':'Dead heat';
    if(rotation)for(const m of rotation.games)used.add(m.id);
    if(third==='Same side'&&s.pair)used.add(s.pair.id);
    if(third==='Dead heat'&&s.closest){
      if(used.has(s.closest.id))s.closest=null;
      else used.add(s.closest.id);
    }
    const clean=(e:typeof s.revenge[number])=>!used.has(e.before.id)&&!used.has(e.after.id);
    const switches=s.switches.filter(clean),revenge=s.revenge.filter(clean);
    const streak=s.streak&&!used.has(s.streak.id)?s.streak:null;
    const seventh=earned.length?'The crown':'Plot twist';
    if(third==='Plot twist'||seventh==='Plot twist'){
      const event=switches.length>=2?switches[0]:revenge.length>=3||!streak?revenge[0]:undefined;
      if(event){used.add(event.before.id);used.add(event.after.id);}
      else if(streak)used.add(streak.id);
    }
    if(s.table)used.add(s.table.longest.id);
    for(const win of s.best)used.add(win.id);
    const chapters=['Origins','The cast',third,'The moment','Signature','Table time',seventh,s.best.length?'Best wins':'Best effort','End credits'];
    return {...s,used:[...used],rotation,streak,switches,revenge,earned,chapters,signature:signatures[i],ticket:i+1};
  });
  return {crowns,stories,players:cleanPlayers,asOf:now,count:games.length,goals:number};
}
export type Review=ReturnType<typeof seasonReview>;
export type Story=Review['stories'][number];
