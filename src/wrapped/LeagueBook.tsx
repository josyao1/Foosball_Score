import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Flag, Pause, Play, RotateCcw, ShieldCheck, Trophy } from 'lucide-react';
import { PlayerJersey } from '../components/PlayerJersey';
import { GoalBall } from '../components/GoalBall';
import { clock, playingTimeLabel } from '../lib/stats';
import { dateFormatter, gameDate, shortTime } from '../lib/time';
import { useTabPosition } from '../lib/useTabPosition';
import { Scene } from './Scene';
import { wrappedBacklog } from './backlogPreview';
import { report, titleCase as cap } from './Crown';
import { raceTargets, type Fixture, type League } from './league';
import './league-book.css';

const number=(n:number)=>n.toLocaleString('en-US');
const names=(team:string[])=>team.map(cap).join(' & ');
const minutes=(ms:number)=>ms<60000?Math.floor(ms/1000)+' sec':playingTimeLabel(ms);
function Kit({name}:{name:string}){
  return <span className="lb-kit"><PlayerJersey name={name} decorative/>{name}</span>;
}
function MatchLink({game,label}:{game:Fixture;label:string}){
  return <a className="quiet" href={report(game.id)} target="_blank" rel="noreferrer">{label}<ArrowUpRight size={16}/></a>;
}
const hourLabel=dateFormatter({hour:'numeric'});
function DayChart({games}:{games:Fixture[]}){
  const hours=new Map<string,Highlight[]>();
  for(const game of games){
    const label=hourLabel(game.end);
    if(!hours.has(label))hours.set(label,[]);
    hours.get(label)!.push({
      game,kits:[],label:game.winners.join(' & ')+' vs '+game.losers.join(' & '),
      detail:shortTime(game.end)+' PT',value:game.score
    });
  }
  return <Ticker hourly views={Array.from(hours,([label,rows])=>({label,rows}))}/>;
}
type Highlight={game:Fixture; kits:string[]; label:string; detail:string; value:string};
type Reel={label:string; rows:Highlight[]};
function Ticker({views,hourly=false}:{views:Reel[];hourly?:boolean}){
  const max=Math.max(...views.map(v=>v.rows.length));
  const [view,setView]=useState(()=>hourly?views.findIndex(v=>v.rows.length===max):0);
  const [page,setPage]=useState(0);
  const [playing,setPlaying]=useState(()=>!hourly&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [hover,setHover]=useState(false);
  const {rows}=views[view];
  const pages=Math.ceil(rows.length/4);
  useEffect(()=>{
    if(!playing||hover||pages<2)return;
    const timer=window.setInterval(()=>setPage(p=>(p+1)%pages),8000);
    return ()=>window.clearInterval(timer);
  },[playing,hover,pages]);
  function step(n:number){
    setPlaying(false);
    setPage((page+n+pages)%pages);
  }
  return <div className="lb-ticker">
    <div className={hourly?'lb-hours':'lb-switch'}>{views.map(({label,rows},i)=>
      <button key={label} aria-pressed={view===i} aria-label={hourly?label+' Pacific · '+rows.length+(rows.length===1?' game':' games'):undefined}
        onClick={()=>{setView(i);setPage(0);setPlaying(false);}}>
        {hourly?<><b style={{height:rows.length/max*39+4}}><span>{rows.length}</span></b>{label.replace(' ','')}</>:label}
      </button>)}</div>
    <div className="lb-reel" aria-live={playing?'off':'polite'} onMouseEnter={()=>setHover(true)}
      onMouseLeave={()=>setHover(false)} onFocus={()=>setPlaying(false)}>
      {rows.slice(page*4,page*4+4).map(({game,kits,label,detail,value},i)=>
        <a key={page+'-'+i} href={report(game.id)} target="_blank" rel="noreferrer">
          {kits.length>0&&<span className="lb-uniforms">{kits.map(n=><PlayerJersey key={n} name={n} decorative/>)}</span>}
          <span><b>{label}</b><small>{detail}</small></span>
          <strong>{value}</strong><ArrowUpRight size={15}/>
        </a>)}
    </div>
    {pages>1&&<div className="lb-controls">
      <button aria-label="Previous highlights" onClick={()=>step(-1)}><ArrowLeft size={17}/></button>
      <span>{page+1} / {pages}</span>
      <button aria-label="Next highlights" onClick={()=>step(1)}><ArrowRight size={17}/></button>
      <button aria-label={playing?'Pause highlights':'Play highlights'} onClick={()=>setPlaying(!playing)}>
        {playing?<Pause size={15}/>:<Play size={15}/>}
      </button>
    </div>}
  </div>;
}
const saveLabel=(n:number)=>n+(n===1?' save':' saves');
// These unassigned doubles credits are local to the milestone illustration.
const milestoneCredits=new Map([
  ['Banks',{game:'0645b14b-4809-448d-8608-27afe5cedb16',player:'josh'}],
  ['Own goals',{game:'4a56ecd7-e482-4966-89c6-0466d8f9610a',player:'brooks'}],
  ['Match points saved',{game:'c63b778e-4343-48c7-bdad-5dde11f403c3',player:'josh'}],
]);
function milestoneKits(label:string,shot:League['milestones'][number]['shots'][number]){
  const {game,jerseys}=shot;
  const credit=milestoneCredits.get(label);
  if(shot.number!==1||jerseys.length!==2||credit?.game!==game.id)return jerseys;
  const duo=jerseys.map(n=>n.trim().toLowerCase());
  if(!duo.includes('josh')||!duo.includes('brooks'))return jerseys;
  return [jerseys[duo.indexOf(credit.player)]];
}
function RaceTeam({team}:{team:string[]}){
  return <span className="lb-race-team">
    <span>{team.map(name=><PlayerJersey key={name} name={name} decorative/>)}</span>
    {team.join(' & ')}
  </span>;
}
function FiveIsALie({data}:{data:League}){
  const [target,setTarget]=useState(5);
  const [page,setPage]=useState(0);
  const i=target-1;
  const games=data.comebacks.filter(row=>row.deficits[i]>0)
    .sort((a,b)=>b.deficits[i]-a.deficits[i]);
  const count=games.length, total=data.reached[i], pages=Math.ceil(count/3);
  const winners=new Set(games.flatMap(row=>row.game.winners));
  const divisionWinners=data.lineup.filter(name=>winners.has(name)).length;
  const cleanLeads=games.filter(row=>row.deficits[i]===target).length;
  const detail=target===10?'What if reaching 10 was enough, without winning by two?':
    target===1?'What if the opening goal decided the game?':
    'What if we stopped at '+target+'? '+(cleanLeads?
      'A '+target+'–0 lead slipped away '+(cleanLeads===1?'once':cleanLeads===2?'twice':cleanLeads+' times')+'.':
      'The first side there lost '+count+' times.');
  return <Scene value={number(count)+(count===1?' game':' games')} title="would flip."
    body={detail}
    action={<label className="lb-race">
      <strong>First to {target}</strong>
      <span className="lb-race-chart" aria-hidden="true">
        {raceTargets.map((n,k)=><span key={n} className={target===n?'picked':''}>
          <i style={{height:100*data.flips[k]/Math.max(...data.flips)+'%'}}/>{n}
        </span>)}
      </span>
      <input type="range" min="1" max={raceTargets.length} value={target} aria-label="First to"
        aria-valuetext={target+' goals, '+count+' games would flip'}
        onChange={e=>{setTarget(e.currentTarget.valueAsNumber);setPage(0);}}/>
    </label>}
    art={<div className="lb-flips">
      <h3>Biggest comebacks</h3>
      <div className="lb-flip-list" aria-live="polite">
        {games.slice(3*page,3*page+3).map(({game,deficits})=>
          <a key={game.id} href={report(game.id)} target="_blank" rel="noreferrer">
            <RaceTeam team={game.winners}/>
            <span className="lb-flip-score">
              <small>{game.date} <ArrowUpRight size={13}/></small>
              <b>{target-deficits[i]}–{target} <ArrowRight size={17}/> <strong>{game.score}</strong></b>
            </span>
            <RaceTeam team={game.losers}/>
          </a>)}
        {!count&&<p>{total?'The first side there always won.':'No games reached this score.'}</p>}
      </div>
      {pages>1&&<div className="lb-flip-pages">
        <button aria-label="Previous comebacks" onClick={()=>setPage((page+pages-1)%pages)}><ArrowLeft size={17}/></button>
        <span>{page*3+1}–{Math.min(page*3+3,count)} of {count}</span>
        <button aria-label="Next comebacks" onClick={()=>setPage((page+1)%pages)}><ArrowRight size={17}/></button>
      </div>}
    </div>}
    stats={[['of games flipped',total?(100*count/total).toFixed(1)+'%':'—'],
      ['biggest deficit',count?games[0].deficits[i]+(games[0].deficits[i]===1?' goal':' goals'):'—'],
      data.lineup.length?['division players who rallied',divisionWinners+' / '+data.lineup.length]:['players who rallied',winners.size]]}/>;
}
function FullCircle({loop:{games,span}}:{loop:NonNullable<League['loop']>}){
  const n=games.length, first=games[0], last=games[n-1];
  const [index,select]=useState(n-1);
  const [playing,play]=useState(false);
  const current=games[index];
  function show(i:number){play(false);select((i+n)%n);}
  useEffect(()=>{
    if(!playing)return;
    const timer=window.setTimeout(()=>{
      select(index+1);
      if(index+1===n-1)play(false);
    },2000);
    return ()=>window.clearTimeout(timer);
  },[playing,index,n]);
  const hours=Math.round(span/3600000);
  const elapsed=hours<24?minutes(span):Math.floor(hours/24)+'d '+hours%24+'h';
  const opener=cap(first.winners[0]);
  return <Scene value={elapsed} title={'to go full circle.'}
    body={'The fastest loop through '+n+' players started with '+opener+' beating '+cap(first.losers[0])+'. Each loser went on to beat the next player, until '+cap(last.winners[0])+' beat '+opener+' '+last.score+'.'}
    action={<div className="lb-circle-controls">
      <button onClick={()=>{if(index===n-1)select(0);play(!playing);}}>
        {playing?<Pause size={16}/>:<Play size={16}/>}{playing?'Pause':index===n-1?'Play the loop':'Resume'}
      </button>
      <button aria-label="Previous game in circle" onClick={()=>show(index-1)}><ArrowLeft size={18}/></button>
      <span>{index+1} / {n}</span>
      <button aria-label="Next game in circle" onClick={()=>show(index+1)}><ArrowRight size={18}/></button>
    </div>}
    art={<div className="lb-circle">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="29" fill="none" stroke="currentColor" strokeWidth=".3" opacity=".42"/>
        {games.map((game,i)=>{
          const angle=Math.PI/n;
          const dx=29*Math.sin(angle), y=50-29*Math.cos(angle);
          return <g key={game.id} transform={'rotate('+(i+.5)*360/n+' 50 50)'} opacity={i===index?1:.48}>
            {i===index&&<path d={'M'+(50-dx)+' '+y+' A29 29 0 0 1 '+(50+dx)+' '+y} fill="none" stroke="currentColor" strokeWidth="1"/>}
            <path d="M48 19 L51 21 L48 23" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round"/>
          </g>;
        })}
      </svg>
      {games.map((game,i)=>{
        const angle=i*2*Math.PI/n;
        return <button key={game.id} aria-pressed={i===index} onClick={()=>show(i)}
          aria-label={game.winners[0]+' beat '+game.losers[0]+' '+game.score+' on '+game.date}
          style={{left:50+41*Math.sin(angle)+'%',top:50-41*Math.cos(angle)+'%'}}>
          <Kit name={game.winners[0]}/>
        </button>;
      })}
      <a aria-live={playing?'off':'polite'} href={report(current.id)} target="_blank" rel="noreferrer">
        <small>{current.date} <ArrowUpRight size={13}/></small>
        <b>{current.winners[0]}</b>
        <strong>{current.score}</strong>
        <b>{current.losers[0]}</b>
      </a>
    </div>}
    stats={[[ 'First win',first.date],['Players',n],['Circle closed',last.date]]}/>;
}

function LeagueScene({data:d,title}:{data:League;title:string}){
  const [index,pick]=useState(0);
  const {peak,loop,rollCall,cast}=d;
  if(title==='Kickoff'){
    const first=d.milestones[0].shots[0];
    const rows=d.lineup.length===11?[d.lineup.slice(0,3),d.lineup.slice(3,8),d.lineup.slice(8)]:
      Array.from({length:Math.ceil(cast.length/5)},(_,i)=>cast.slice(5*i,5*i+5).map(p=>p.name));
    return <Scene value={number(d.goals)} title="goals later."
      body={names(first.game.winners)+' beat '+names(first.game.losers)+' '+first.game.score+' on '+first.game.date+'. Across all '+cast.length+' players, the table clock ran for the equivalent of '+(d.time/28800000).toFixed(1)+' eight-hour workdays.'}
      action={<MatchLink game={first.game} label="Go back to game one"/>}
      art={<div className="lb-team"><small>Season 0 · {d.lineup.length===11?'Division lineup':'The players'}</small>
        {rows.map((row,i)=><div className="lb-rod" key={i}>{row.map(name=><Kit key={name} name={name}/>)}</div>)}</div>}
      stats={[['games',d.count],['days played',d.days],['on the clock',playingTimeLabel(d.time)]]}/>;
  }
  if(title==='Big picture'){
    const record=91,years=Math.floor(d.goals/record),extra=d.goals%record;
    const beads=10;
    return <Scene value={years+'×'} title="Messi’s 2012."
      body={'Lionel Messi scored 91 goals for club and country that year. In '+d.days+' days of play, our table matched that '+years+' times'+(extra?' with '+extra+' goals to spare.':'.')}
      action={<a className="quiet" href="https://www.fcbarcelona.com/en/football/first-team/news/1670444/-91-" target="_blank" rel="noreferrer">Messi’s record year <ArrowUpRight size={16}/></a>}
      art={<div className="lb-abacus">
        <strong>{number(d.goals)} goals</strong>
        <div aria-hidden="true">{Array.from({length:Math.ceil(years/beads)},(_,row)=>
          <div key={row}>{Array.from({length:Math.min(beads,years-row*beads)},(_,n)=><i key={n}/>)}</div>)}</div>
        <small>Each bead is 91 goals{extra?' · '+extra+' more on the board':''}</small>
      </div>}
      stats={[['per goal',Math.round(d.time/d.goals/1000)+' sec'],['90-minute matches',(d.time/5400000).toFixed(1)],['combined player time',playingTimeLabel(d.playerTime)]]}/>;
  }
  if(title==='Busiest day'){
    const crowd=new Set(peak.flatMap(g=>[...g.winners,...g.losers]));
    const first=peak[0],last=peak.at(-1)!;
    const goals=peak.reduce((sum,g)=>sum+g.score.split('–').reduce((n,v)=>n+Number(v),0),0);
    return <Scene value={peak.length+' games'} title={'on '+first.date+'.'}
      body={crowd.size+' players scored '+number(goals)+' goals on the busiest day of the season. Pick an hour to see who took the table.'}
      art={<DayChart games={peak}/>}
      stats={[['first finish',shortTime(first.end)],['last finish',shortTime(last.end)],['goals',number(goals)]]}/>;
  }
  if(title==='Full circle'&&loop)return <FullCircle loop={loop}/>;
  if(title==='Five is a lie')return <FiveIsALie data={d}/>;
  if(title==='Survival'&&d.saved){
    const both=d.saveGames.filter(g=>g.winnerSaves&&g.loserSaves).length;
    const best=d.saveGames[0];
    return <Scene value={number(d.saved)} title="match points saved."
      body={'Both sides saved match point in '+both+' games. Pick a player or team to see their most saves in a single game.'}
      art={<Ticker views={[
        {label:'Season totals',rows:d.rescuers.map(p=>({
          game:p.game,kits:p.names,label:p.names.join(' & '),value:saveLabel(p.total),
          detail:'Best '+p.best+' · '+p.wins+(p.wins===1?' win':' wins')+' after saving'
        }))},
        {label:'By game',rows:d.saveGames.map(({game,winnerSaves,loserSaves})=>({
          game,kits:[],label:game.winners.join(' & ')+' vs '+game.losers.join(' & '),
          detail:game.date+' · '+game.score+' · saves '+winnerSaves+'–'+loserSaves,value:saveLabel(winnerSaves+loserSaves)
        }))}
      ]}/>}
      stats={[['games with saves',d.saveGames.length],['wins after saving',d.closeCalls],['most saves in a game',best.winnerSaves+best.loserSaves]]}/>;
  }
  if(title==='Roll call'){
    const first=rollCall[0],last=rollCall.at(-1)!;
    const previous=rollCall.at(-2)!;
    const wait=last.runGoal-previous.runGoal;
    const date=first.shot.game.date===last.shot.game.date?'On '+first.shot.game.date:'From '+first.shot.game.date+' to '+last.shot.game.date;
    const finish=wait===1?'on the next goal':number(wait)+' goals later';
    return <Scene value={'All '+rollCall.length+' scored'} title={'in '+number(last.runGoal)+' goals.'}
      body={date+', '+cap(first.shot.name)+' started the shortest stretch in which every division player scored. '+(rollCall.length>2?cap(previous.shot.name)+' made it '+(rollCall.length-1)+' of '+rollCall.length+' at goal #'+number(previous.runGoal)+'. ':'')+cap(last.shot.name)+' completed the set '+finish+'.'}
      action={<MatchLink game={last.shot.game} label={"See "+cap(last.shot.name)+"’s game"}/>}
      art={<div className="lb-roll">
        <small>First goal in the run · Time played</small>
        <div>{rollCall.map(({id,shot,runGoal,playMs})=>
          <a key={id} href={report(shot.game.id)} target="_blank" rel="noreferrer"
            title={shot.game.date+' · '+shot.rung+' · '+shot.score} aria-label={shot.name+' · goal #'+number(runGoal)+' in the run · '+clock(playMs)+' played'}>
            <Kit name={shot.name}/><small><b>#{number(runGoal)}</b> <span>{clock(playMs)}</span></small>
          </a>)}</div>
      </div>}
      stats={[['games',last.gameNumber-first.gameNumber+1],['time played',clock(last.playMs)],['including breaks',last.elapsedMs!=null?playingTimeLabel(last.elapsedMs):'—']]}/>;
  }
  if(title==='Milestones'){
    return <div className="lb-wall">
      {d.milestones.map(({label,total,shots})=>
        <section key={label} aria-label={label}>
          <h2><span aria-hidden="true">{label==='Game-winners'?<Trophy size={19}/>:label==='Match points saved'?<ShieldCheck size={20}/>:
            <GoalBall size={20} flags={label==='Dunks'?['dunk']:label==='Banks'?['bank']:label==='Own goals'?['own_goal']:[]}/>}</span>
            {label}<strong>{number(total)}</strong>
          </h2>
          <div>
            {shots.map(shot=>{
              const {number:n,game,score,rung,own}=shot;
              const jerseys=milestoneKits(label,shot),name=jerseys.join(' & ');
              const tag=label+' #'+number(n)+' · '+name+(own?' · own goal':'');
              return <a key={n} href={report(game.id)} target="_blank" rel="noreferrer" aria-label={tag}
                title={tag+' · '+game.date+' · '+rung+' · '+score+' · '+names(game.winners)+' beat '+names(game.losers)+' '+game.score}>
                <span className="lb-uniforms">{jerseys.map(j=><PlayerJersey key={j} name={j} decorative/>)}</span>
                <b><span>#</span>{n%1000===0?n/1000+'k':number(n)}</b>
                <span>{name}{own&&label!=='Own goals'&&<small> OG</small>}</span>
              </a>;
            })}
          </div>
        </section>)}
    </div>;
  }
  const p=cast[index],first=p.first;
  return <Scene value={cap(p.name)} title={first?'scored goal #'+number(first.number)+'.':'made the team sheet.'}
    body={(first?'Their first goal came from the '+first.rung+' rung on '+first.game.date+'. ':'Their first game was on '+p.debut.date+'. ')+'Pick a jersey to find another debut.'}
    action={<MatchLink game={first?.game??p.debut} label={first?'Open first scoring game':'Open debut'}/>}
    art={<div className="lb-cast">{cast.map((person,i)=><button key={person.name} aria-pressed={i===index} onClick={()=>pick(i)}><Kit name={person.name}/></button>)}</div>}
    stats={[['debut',p.debut.date],['games',p.games],['wins',p.wins]]}/>;
}

export function LeagueBook({data,preview,fromStats,backlog}:{data:League;preview:boolean;fromStats:boolean;backlog:boolean}){
  const back=backlog?wrappedBacklog:fromStats ? (preview?'/league-stats?wrappedPreview=1':'/league-stats') : (preview?'/?wrappedPreview=1&banner=selected':'/');
  const chapters=['Kickoff',data.goals>=91&&'Big picture','Busiest day',data.flips[4]>0&&'Five is a lie',data.saved>0&&'Survival',
    data.rollCall.length>1&&'Roll call',data.loop&&'Full circle','Milestones','Credits'].filter((s):s is string=>!!s);
  const [chapter,setChapter]=useState(()=>Math.max(0,Math.min(chapters.length-1,(Number(new URLSearchParams(location.search).get('chapter'))|0)-1)));
  const start=useRef<[number,number]|null>(null);
  const {page,holdPosition}=useTabPosition();
  const title=chapters[chapter];
  function go(i:number){
    if(i<0||i>=chapters.length)return;
    holdPosition();
    setChapter(i);
    const url=new URL(location.href);
    url.searchParams.set('chapter',String(i+1));
    history.replaceState(null,'',url);
  }
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.target instanceof HTMLInputElement||e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.key==='ArrowLeft')go(chapter-1);
      if(e.key==='ArrowRight')go(chapter+1);
    }
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  });
  if(!data.count)return <p className="edition">No completed games yet. <a href={back}>{backlog?'Backlog':fromStats?'League stats':'Home'}</a></p>;
  const colors=['#18574c','#314283','#914327','#84334b','#185175','#75441a','#4e3673','#522f6b','#155748'];
  const next=(chapter+1)%chapters.length;
  return <main ref={page} className="season league-book" style={{'--accent':colors[chapter]} as CSSProperties}>
    <header className="mast"><strong>tabletalk.</strong><a className="return-profile" href={back}><ArrowLeft size={16}/>{backlog?'Backlog':fromStats?'League stats':'Home'}</a></header>
    <section className="headline"><h1>League Wrapped</h1><span>Season <b className="season-zero">0</b></span></section>
    <nav className="chapters" aria-label="Chapters">{chapters.map((label,i)=><button key={label} aria-label={label} aria-current={i===chapter?'step':undefined} onClick={()=>go(i)}><span>{label}</span></button>)}</nav>
    <article className={title==='Milestones'?'ticket lb-milestones':'ticket'} onTouchStart={e=>{
      start.current=(e.target as Element).closest('button,a,input')||e.touches.length!==1?null:[e.touches[0].clientX,e.touches[0].clientY];
    }} onTouchEnd={e=>{
      if(!start.current)return;
      const dx=e.changedTouches[0].clientX-start.current[0],dy=e.changedTouches[0].clientY-start.current[1];
      if(Math.abs(dx)>55&&Math.abs(dx)>1.5*Math.abs(dy))go(chapter+(dx<0?1:-1));
      start.current=null;
    }}>
      <div className="byline"><span><Flag size={17}/>The whole league</span><span>{title} · {chapter+1} / {chapters.length}</span></div>
      <div key={title} className="appear"><LeagueScene data={data} title={title}/></div>
    </article>
    <nav className="turn" aria-label="Turn page">
      <button disabled={!chapter} onClick={()=>go(chapter-1)}><ArrowLeft size={17}/>Back</button>
      <button onClick={()=>go(next)}>{next?<>{chapters[next]}<ArrowRight size={17}/></>:<><RotateCcw size={16}/>Start over</>}</button>
    </nav>
    <footer className="edition">Season 0{preview?' preview':''} · Through {gameDate(data.asOf)} · {data.count} games</footer>
  </main>;
}
