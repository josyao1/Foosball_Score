import { useEffect, useState } from 'react';
import { ArrowUpRight, Film, Pause, Play, RotateCcw } from 'lucide-react';
import { PlayerJersey } from '../components/PlayerJersey';
import { clock, playingTimeLabel } from '../lib/stats';
import { CrownArt } from '../components/CrownArt';
import { crownStats, labels, plural, report, titleCase as cap } from './Crown';
import type { CrownId, Review, Story } from './season';

import { Scene } from './Scene';
import { Origins, Shuffle, Signature, Cameos, Credits } from './Personal';
type Props={s:Story;data:Review;chapter:number;visit:(name:string)=>void;openCrown:(k:CrownId)=>void};
const time=(ms:number)=>{
  const seconds=Math.round(ms/1000),h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60);
  return [h?h+'h':'',m?m+'m':'',seconds%60||!m&&!h?seconds%60+'s':''].filter(Boolean).join(' ');
};
function Link({id,label='Match report'}:{id:string;label?:string}){
  return <a className="quiet" href={report(id)} rel="noreferrer" target="_blank">{label}<ArrowUpRight size={16}/></a>;
}

function Rod({a,b,team=false}:{a:string;b:string;team?:boolean}){
  return <div className={'rod'+(team?' pair':'')}>
    <div><PlayerJersey name={a} decorative/><b>{a}</b></div><em>{team?'&':'vs'}</em>
    <div><PlayerJersey name={b} decorative/><b>{b}</b></div>
  </div>;
}

function Replay({s}:{s:Story}){
  const {points,partner,versus}=s.featured;
  const [step,setStep]=useState(points.length),[playing,setPlaying]=useState(false);
  const p=points[step-1];
  useEffect(()=>{
    if(!playing)return;
    if(step>=points.length){setPlaying(false);return;}
    const timer=setTimeout(()=>setStep(step+1),Math.max(250,Math.min(850,(points[step].at-(p?.at??0))/45)));
    return ()=>clearTimeout(timer);
  },[playing,step,p,points]);
  return <div className="replay">
    <div className="duel">
      {[[s.player,...(partner?[partner]:[])],versus].map((team,i)=><div key={i}>
        <div>{team.map(n=><PlayerJersey name={n} key={n} decorative/>)}</div>
        <span>{team.join(' & ')}</span>
      </div>)}
      <b>{p?.us??0}–{p?.them??0}</b>
    </div>
    <div className="event">{p?<>{clock(p.at)} · {p.by} {p.own?'own goal':p.rung}{p.save?' · Match point saved':''}</>:'0:00 · Kickoff'}</div>
    <div className="scrub">
      <button aria-label={playing?'Pause':step===points.length?'Replay goals':'Play'} onClick={()=>{
        if(step===points.length)setStep(0);
        setPlaying(!playing);
      }}>{playing?<Pause/>:step===points.length?<RotateCcw/>:<Play/>}</button>
      <input type="range" aria-label="Replay to goal" value={step} min={0} max={points.length}
        onChange={e=>{setPlaying(false);setStep(e.currentTarget.valueAsNumber);}}/>
      <span>{step}/{points.length}</span>
    </div>
  </div>
}

function Twist({s}:{s:Story}){
  const flip=s.switches.length>=2, back=s.revenge.length>=3;
  if(flip||back||(!s.streak && s.revenge.length)){
    const events=flip?s.switches:s.revenge;
    const {before,after,gap}=events[0];
    const other=before.versus[0];
    const n=events.length;
    const body=flip?'You lost to '+cap(other)+' in singles. Just '+time(gap)+' later you started a game together and won '+after.score+'.':
      'You lost to '+cap(other)+', started a rematch '+time(gap)+' later and won '+after.score+'.';
    return <Scene value={n===1?'Once':n+' times'} title={flip?'you switched sides.':'you got even.'}
      body={body+' '+(n===1?'':flip?'You pulled off this turnaround within ten minutes each time.':'Each comeback started within ten minutes of a singles loss.')}
      art={<div className="stubs">{[before,after].map((m,i)=><a key={m.id} href={report(m.id)} target="_blank" rel="noreferrer">
        <PlayerJersey name={other} decorative/><span><small>{m.date}</small>{i&&flip?'With':'vs'} {other}</span><b>{m.score}</b><ArrowUpRight size={16}/>
      </a>)}</div>}
      stats={[['Fastest restart',time(gap)],['First result',before.score],['Second result',after.score]]}/>;
  }
  if(s.streak?.length && s.streak.length>=3){
    const x=s.streak;
    return <Scene value={x.length+' wins'} title="until you showed up." body={cap(x.versus[0])+' had won '+x.length+' singles games in a row. You stopped the streak on '+x.date+'.'}
      art={<><Rod a={s.player} b={x.versus[0]}/><div className="print-score">{x.score}</div></>} action={<Link id={x.id}/>}
      stats={[['Opponent',x.versus[0]],['Winning streak',x.length],['Your win',x.score]]}/>;
  }
  const x=s.busy;
  return <Scene value={plural(x.people.length,'opponent')} title="in a single day." body={'On '+x.date+', you played '+plural(x.n,'game')+' and faced '+x.people.length+' different opponents. That was your season high.'}
    art={<div className="lineup">{x.people.map(n=><span key={n}><PlayerJersey name={n} decorative/>{n}</span>)}</div>}
    stats={[['Date',x.date],['Games',x.n],['Wins',x.wins]]}/>;
}

function PersonalCrown({s,data,openCrown}:Omit<Props,'chapter'|'visit'>){
  const [id,setId]=useState<CrownId>(s.earned.at(-1)??'league');
  const chain=data.crowns[id], stats=crownStats(chain).find(r=>r.name===s.player);
  const first=chain.find(r=>r.start.wonBy===s.player);
  const challenges=chain.flatMap(r=>r.defenses.filter(d=>d.lostBy===s.player));
  const margin=(score:string)=>{const [a,b]=score.split('–').map(Number);return a-b;};
  const closest=challenges.sort((a,b)=>margin(a.score)-margin(b.score))[0];
  const current=chain.at(-1)?.start.wonBy;
  const opening=first===chain[0];
  return <Scene value={stats?plural(stats.reigns,'reign'):closest?plural(challenges.length,'challenge'):'Up for grabs'}
    title={stats?'with the '+labels[id]+' crown.':closest?'for the '+labels[id]+' crown.':'the '+labels[id]+' crown.'}
    body={first&&stats?(opening?'You were the first holder.'+(stats.reigns>1?' You won it back '+(stats.reigns-1)+' more '+(stats.reigns===2?'time':'times')+'.':''):'You first took it from '+cap(first.start.lostBy)+' on '+first.start.date+', '+first.start.score+'.')+
      (s.player===current?' It’s yours right now.':stats.best?' Your best run was '+plural(stats.best,'defense')+'.':' Your next challenger took it.') :
      closest?(challenges.length===1?'You challenged ':'Your closest shot came against ')+cap(closest.wonBy)+' on '+closest.date+'. They held on, '+closest.score+'.':
      'You haven’t challenged for this crown yet. '+(current?cap(current)+' has the crown right now.':'The first singles winner takes it.')}
    action={<button className="quiet" onClick={()=>openCrown(id)}>See every handoff <ArrowUpRight size={17}/></button>}
    art={<div className="personal"><CrownArt crown={id} holder={current??s.player}/><div className="pick-crown">{(['league',s.division] as const).map(k=><button aria-pressed={id===k} key={k} onClick={()=>setId(k)}>{labels[k]}</button>)}</div></div>}
    stats={stats?[['Your defenses',stats.defenses],['Best run',stats.best],['Current holder',current??'—']]:[['Holders',crownStats(chain).length],['Handoffs',Math.max(0,chain.length-1)],['Current holder',current??'—']]}/>;
}

function Cast({s}:{s:Story}){
  const {wins,us,them,close,turns}=s.duel;
  const rival=cap(s.rival), n=s.meetings, losses=n-wins, gap=Math.abs(us-them);
  const split=wins===losses;
  let value=wins+'–'+losses, title='against '+rival+'.';
  let body='Your first meeting finished '+s.series[0].score+' on '+s.series[0].date+'.';
  if(split && !gap){
    title='against '+rival+'.';
    body='You each won '+plural(wins,'game')+'. Even counting every goal couldn’t break the tie. You both scored '+us+'.';
  }else if(gap<=n && wins && losses){
    value=gap?plural(gap,'goal'):'All square';
    title=gap?'between you and '+rival+'.':'on goals with '+rival+'.';
    body=split?'You split '+n+' games, '+wins+' wins each. Add up all '+(us+them)+' goals and '+(us>them?'you edge '+rival:rival+' edges you')+' '+Math.max(us,them)+'–'+Math.min(us,them)+'.':
      'You went '+wins+'–'+losses+' against '+rival+'. '+(close?close+' of '+n+' games finished within two goals. ':'')+
      (turns>=5?'The winner changed '+turns+' times.':'The total score was '+us+'–'+them+'.');
  }else if(close){
    value=close+' of '+n;
    title='went down to the wire.';
    body='You and '+rival+' finished within two goals in '+plural(close,'game')+'. '+(turns>=3?'The winner changed '+turns+' times across the series.':'Your last meeting ended '+s.series.at(-1)!.score+'.');
  }
  const tightest=s.series.filter(m=>!s.used.includes(m.id)).sort((a,b)=>{
    const [x,y]=a.score.split('–').map(Number),[u,v]=b.score.split('–').map(Number);
    return Math.abs(x-y)-Math.abs(u-v)||u+v-x-y;
  })[0];
  return <Scene value={value} title={title} body={body}
    action={tightest&&<Link id={tightest.id} label={tightest.date+' · '+tightest.score}/>}
    art={<><Rod a={s.player} b={s.rival}/><div className="form"><div>{s.series.map(m=><i key={m.id} className={m.won?'won':''}/>)}</div>
      <small>Oldest to latest · Gold marks your wins</small></div></>}
    stats={[[cap(s.player)+' wins',wins],[rival+' wins',losses],['Total goals',us+'–'+them]]}/>;
}

// Approximate theatrical runtime, rounded to the minute (BBFC, Toy Story 1995).
const filmMinutes=81;
function TableTime({s}:{s:Story}){
  const t=s.table;
  if(!t)return <Scene value={plural(s.games,'game')} title="at the table." body="No game clocks were recorded this season."
    art={<Rod a={s.player} b={s.rival}/>} stats={[['Singles',s.solo],['Team games',s.games-s.solo],['Opponents',s.opponents]]}/>;
  const minutes=Math.round(t.total/60000);
  const days=Math.floor(minutes/480),extra=minutes%480;
  const movies=Math.floor(minutes/filmMinutes),left=minutes%filmMinutes;
  const body=days?'That’s '+(days===1?'one full eight-hour workday':days+' full eight-hour workdays')+
    (extra?', plus '+playingTimeLabel(extra*60000)+' of overtime.':'.'):
    'Start at 9 AM and you’d play straight through to '+new Date(Date.UTC(2000,0,1,9,minutes)).toLocaleTimeString('en-US',{timeZone:'UTC',hour:'numeric',minute:'2-digit'})+
    '. That’s '+Math.round(minutes/480*100)+'% of an eight-hour workday.';
  return <Scene value={playingTimeLabel(t.total)} title="at the table." body={body}
    action={<Link id={t.longest.id} label="Your longest game"/>}
    art={<div className="cinema">
      <div className="cinema-ticket">
        <div><small><Film size={16}/> Table Talk Cinema</small><b>Toy Story</b><span>1995 · {filmMinutes} min</span></div>
        <strong>{movies?'×'+movies:minutes+'m'}<small>{movies===1?'show':movies?'shows':'played'}</small></strong>
      </div>
      <span>{!movies?'You’d be '+minutes+' minutes into the movie.':left?plural(left,'minute')+' left for a popcorn run.':'Right to the final credits.'}</span>
    </div>}
    stats={[['Days played',t.days],['Peak · '+t.peak.date,playingTimeLabel(t.peak.ms)],['Longest game',clock(t.longest.ms)]]}/>;
}

export function Chapter({s,data,chapter,openCrown,visit}:Props){
  const opponent=cap(s.rival);
  const f=s.featured;
  const title=s.chapters[chapter];
  if(title==='Origins')return <Origins s={s}/>;
  if(title==='Shuffle')return <Shuffle s={s}/>;
  if(title==='Signature')return <Signature s={s}/>;
  if(title==='Cameos')return <Cameos s={s} visit={visit}/>;
  if(title==='End credits')return <Credits s={s}/>;
  if(title==='The cast')return <Cast s={s}/>;
  if(title==='Same side' && s.pair){
    return <Scene value={plural(s.together,'game')} title={'alongside '+cap(s.partner)+'.'}
      body={(s.faced?'You faced '+cap(s.partner)+' in '+plural(s.faced,'game')+' across all formats. ':'You never faced each other. ')+
        (s.togetherWins?'Together you won '+s.togetherWins+' of '+s.together+'.':'Your first game together finished '+s.pair.score+'.')}
      action={<Link id={s.pair.id} label={s.togetherWins?'First win together':'First game together'}/>}
      art={<><Rod a={s.player} b={s.partner} team/><div className="print-score">{s.togetherWins}W – {s.together-s.togetherWins}L</div></>}
      stats={[['Different teammates',s.partners],['With '+cap(s.partner),s.together],['Against '+cap(s.partner),s.faced]]}/>;
  }
  if(title==='Same side')return <Scene value={plural(s.opponents,'opponent')} title="a solo season." body="You played every game without a teammate. Here’s who you met on your busiest day." art={<div className="lineup">{s.busy.people.map(n=><span key={n}><PlayerJersey name={n} decorative/>{n}</span>)}</div>} stats={[['Date',s.busy.date],['Games',s.busy.n],['Wins',s.busy.wins]]}/>;
  if(title==='Dead heat'){
    const [ahead,tied,behind]=s.time,total=ahead+tied+behind;
    if(!total)return <Scene value={s.meetings+' games'} title="from first to last." body={'Your singles series with '+opponent+' started on '+s.series[0].date+'.'} art={<Rod a={s.player} b={s.rival}/>} stats={[['First game',s.series[0].score],['Latest',s.series.at(-1)!.score],['Meetings',s.meetings]]}/>;
    return <Scene value={time(tied)} title="locked level." body={'That’s how long '+(s.wholeSeason?'the score was tied across all your singles games':'you and '+opponent+' were tied across '+plural(s.timed,'singles game'))+', including every opening 0–0. The lead changed hands '+s.changes+' times.'}
      action={s.closest&&<Link id={s.closest.id} label="Longest time tied"/>}
      art={<div className="watch">
        <div style={{background:'conic-gradient(#fff4dd 0 '+ahead/total*100+'%,#f9c456 0 '+(ahead+tied)/total*100+'%,#89c1ae 0)'}}>
          <div><b>{Math.round(tied/total*100)}%</b>tied</div>
        </div>
        <small>{time(total)} {s.wholeSeason?'in singles':'across your singles series'}</small>
      </div>}
      stats={[[cap(s.player)+' ahead',time(ahead)],['Tied',time(tied)],[s.wholeSeason?'Behind':opponent+' ahead',time(behind)]]}/>;
  }
  if(title==='The moment')return <Scene value={f.headline} title={f.title} body={f.body} action={<Link id={f.id}/>} art={<Replay s={s}/>}
    stats={[['Played',f.date],['Final',f.score],['Game clock',clock(f.points.at(-1)!.at)]]}/>;
  if(title==='Plot twist')return <Twist s={s}/>;
  if(title==='Table time')return <TableTime s={s}/>;
  return <PersonalCrown s={s} data={data} openCrown={openCrown}/>;
}
