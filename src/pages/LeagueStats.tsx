import { ActivityMap } from '../components/views/ActivityMap';
import { useView } from '../components/views/Views';
import { trackBars } from '../components/views/trackBars';
import {useMemo,useState,type CSSProperties} from 'react';
import {useSearchParams} from 'react-router-dom';
import {Activity,ArrowUpRight,Timer,Users,Swords,Gauge,Goal,Flag} from 'lucide-react';
import {SEASON_ONE_DAY} from '../lib/seasons';
import {useStore} from '../lib/store';
import {useAvailabilityDate} from '../lib/playerAvailability';
import {leagueStats,leaguePercent,LEAGUE_RUNGS} from '../lib/leagueStats';
import type {LeaderPeriod} from '../lib/leaderboard';
import type {GoalFlag} from '../lib/types';
import {clock,playingTimeLabel} from '../lib/stats';
import {gameDate} from '../lib/time';
import {CountUp} from '../components/CountUp';
import {GoalBall} from '../components/GoalBall';
import {ScoreAtlas} from './Scorigami';
import {LeagueGoalWall} from '../components/LeagueGoalWall';
import './league-stats.css';

const periods={all:'All time',week:'This week',month:'This month'};
const labels={attacker:'Attacker',middle:'Middle',defender:'Defender',goalie:'Goalie'};
const figures={attacker:3,middle:5,defender:2,goalie:3};
const goalTypes:{key:'regular'|'dunk'|'bank'|'combo'|'own';label:string;flags:GoalFlag[];color:string}[]=[
  {key:'regular',label:'Regular',flags:[],color:'#765d49'},
  {key:'dunk',label:'Dunks',flags:['dunk'],color:'#bc8828'},
  {key:'bank',label:'Banks',flags:['bank'],color:'#3d8a80'},
  {key:'combo',label:'Dunk + bank',flags:['dunk','bank'],color:'#81639b'},
  {key:'own',label:'Own goals',flags:['own_goal'],color:'#b35b53'},
];
const hourLabel=(hour:number)=>`${hour%12||12}${hour<12?'am':'pm'}`;

function ActivityChart({values,labels:axis,fullLabels,name}:{values:number[];labels:string[];fullLabels?:string[];name:string}) {
  const [selected,setSelected]=useState<number|null>(null);
  const max=Math.max(1,...values),total=values.reduce((a,b)=>a+b,0);
  const index=selected??values.indexOf(Math.max(...values));
  return <div className="league-activity-chart">
    <div className="league-chart-readout" aria-live="polite">{total?<><strong>{(fullLabels??axis)[index]}</strong><span>{values[index]} games <small>({leaguePercent(values[index],total)}%)</small></span></>:<span>No activity in this period</span>}</div>
    <div className="league-columns" {...trackBars(setSelected)} style={{'--columns':values.length} as CSSProperties} role="group" aria-label={name}>
      {values.map((value,i)=><button key={axis[i]} type="button" aria-label={`${(fullLabels??axis)[i]}: ${value} games`} aria-pressed={i===index&&total>0} onFocus={()=>setSelected(i)} onClick={()=>setSelected(i)}>
        <span className="league-column-space"><i style={{height:`${value/max*100}%`}}/><span>{value||''}</span></span><small>{axis[i]}</small>
      </button>)}
    </div>
  </div>;
}

export function LeagueStats() {
  const {games,rivalries,players=[],training}=useStore(),[params,setParams]=useSearchParams(),today=useAvailabilityDate();
  const {view,tabs}=useView({overview:'Overview',activity:'Activity',scorigami:'Scorigami',goals:'Goals'});
  const wrappedAvailable=today>=SEASON_ONE_DAY || (import.meta.env.DEV && params.has('wrappedPreview'));
  const show=(section:string)=>view===section;
  const requested=params.get('period'),period:LeaderPeriod=requested==='week'||requested==='month'?requested:'all';
  const s=useMemo(()=>leagueStats(games,rivalries,period,Date.now(),training),[games,rivalries,period,today,training]);
  const scored=s.goals-s.types.own;
  const visibleDays=s.dayLabels.map((label,i)=>({label,count:s.days[i]})).filter(day=>!['Sun','Sat'].includes(day.label)||day.count>0);
  const visibleHours=s.hours.map((count,hour)=>({count,hour})).filter(({count,hour})=>(hour>=9&&hour<19)||count>0);
  let offset=0;
  const wheel=goalTypes.map(type=>{const start=offset;offset+=s.goals?s.types[type.key]/s.goals*100:0;return `${type.color} ${start}% ${offset}%`;}).join(',');
  const formatRows=[{name:'1v1',count:s.formats.singles},{name:'2v2',count:s.formats.doubles},{name:'1v2',count:s.formats.uneven}];
  return <section className="league-stats-page">
    <header className="league-stats-heading">
      <h1>League stats</h1>
      {wrappedAvailable && <a className="league-recap" href="/wrapped.html?league&from=stats">
        <Flag size={16} aria-hidden="true"/> League Wrapped · Season 0 <ArrowUpRight size={15} aria-hidden="true"/>
      </a>}
      <label className="league-stats-period"><select aria-label="League stats period" value={period} onChange={e=>{const next=new URLSearchParams(params);next.set('period',e.target.value);setParams(next,{replace:true});}}>{Object.entries(periods).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>
    </header>
    {tabs('League stats views')}
    {show('overview')&&<dl className="league-total-strip"  aria-label="League totals">
      {[{label:'Games',value:s.played,icon:Activity},{label:'Goals',value:s.goals,icon:null},{label:'At the table',value:s.totalMs,icon:Timer,format:playingTimeLabel},{label:'Players',value:s.players,icon:Users},{label:'Rivalries',value:s.rivalries,icon:Swords}].map(item=><div key={item.label}><dt>{item.icon?<item.icon size={15} aria-hidden="true"/>:<GoalBall size={16}/>} {item.label}</dt><dd><CountUp value={item.value} replayKey={period} format={item.format}/></dd></div>)}
    </dl>}
    {!s.played?<div className="league-stats-empty"><h2>No completed games {period==='all'?'yet':period==='week'?'this week':'this month'}</h2><p>{period==='all'?'League stats will build as games finish.':'Try All time to explore the league’s history.'}</p>{period!=='all'&&<button className="text-button" onClick={()=>setParams({...Object.fromEntries(params),period:'all'})}>Show all time <ArrowUpRight size={14}/></button>}</div>:<>
      {show('goals')&&<div className="league-scoring-spread"  key={`scoring-${period}`}>
        <section className="league-rungs" aria-labelledby="league-rungs-title"><header><h2 id="league-rungs-title">Where goals come from</h2><span>{scored.toLocaleString()} goals, excluding own goals</span></header>
          <div className="league-pitch"><div className="league-pitch-markings" aria-hidden="true"/>{LEAGUE_RUNGS.map(rung=><div className="league-pitch-row" key={rung}>
            <div className="league-rung-label"><span>{labels[rung]}</span><strong>{leaguePercent(s.rungs[rung],scored)}<small>%</small></strong></div>
            <div className="league-rung-rod" aria-hidden="true"><span className="league-rod-shaft"/><span className="league-rod-figures">{Array.from({length:figures[rung]},(_,i)=><svg key={i} viewBox="-6 0 12 30"><circle cy="6" r="3.5"/><path d="M-5 11Q-5 9-3 9H3Q5 9 5 11V17H3V22H4V26H-4V22H-3V17H-5Z"/></svg>)}</span><span className="league-rung-fill" style={{width:`${leaguePercent(s.rungs[rung],scored)}%`}}/></div>
            <span className="league-rung-count">{s.rungs[rung].toLocaleString()}<small>goals</small></span>
          </div>)}</div>
        </section>
        <section className="league-goal-types" aria-labelledby="league-types-title"><header><h2 id="league-types-title">Every kind of goal</h2></header><div className="league-type-body">
          <div className="league-goal-wheel" style={{background:s.goals?`conic-gradient(${wheel})`:'var(--line)'}} role="img" aria-label={`${s.goals} goals: ${goalTypes.map(t=>`${s.types[t.key]} ${t.label.toLowerCase()}`).join(', ')}`}><div><GoalBall size={28}/><strong>{s.goals.toLocaleString()}</strong><span>total goals</span></div></div>
          <ul className="league-type-legend">{goalTypes.map(type=><li key={type.key}><GoalBall flags={type.flags} size={24}/><span>{type.label}</span><b>{s.types[type.key].toLocaleString()}</b><small>{leaguePercent(s.types[type.key],s.goals)}%</small></li>)}</ul>
        </div></section>
      </div>}
      {show('activity')&&<section className="league-activity"  aria-labelledby="league-activity-title"><header className="league-section-head"><div><h2 id="league-activity-title">When the table comes alive</h2><span className="activity-zone">Starts · Pacific time</span></div><span>{s.busiest&&<>Busiest date <b>{gameDate(`${s.busiest[0]}T12:00:00-08:00`)}</b> · {s.busiest[1]} games</>}</span></header>
        <div className="league-activity-pair"><div><h3>Day of the week</h3><ActivityChart key={`days-${period}-${visibleDays.map(d=>d.label).join()}`} values={visibleDays.map(d=>d.count)} labels={visibleDays.map(d=>d.label)} name="Games by weekday"/></div><div><h3>Time of day</h3><ActivityChart key={`hours-${period}-${visibleHours.map(h=>h.hour).join()}`} values={visibleHours.map(h=>h.count)} labels={visibleHours.map(h=>hourLabel(h.hour))} fullLabels={visibleHours.map(h=>`${hourLabel(h.hour)}–${hourLabel((h.hour+1)%24)}`)} name="Games by hour"/></div></div>
        <ActivityMap key={period+s.dayLabels[0]} activity={s.activity} days={s.dayLabels}/>
      </section>}
      {show('overview')&&<section className="league-match-texture"  aria-labelledby="league-match-title"><header className="league-section-head"><div><h2 id="league-match-title">How the games play out</h2></div></header>
        <div className="league-game-facts">
          <div><Timer aria-hidden="true"/><strong>{s.medianMs===null?'—':clock(s.medianMs)}</strong><span>Median game length</span></div>
          <div><Gauge aria-hidden="true"/><strong>{s.pace===null?'—':s.pace.toFixed(2)}</strong><span>Goals per minute</span></div>
          <div><strong>{s.popular?.[0]??'—'}</strong><span>Most common score</span><small>{s.popular?.[1]??0} games</small></div>
          <div><Goal aria-hidden="true"/><strong>{s.goalsPerGame?.toFixed(1)??'—'}</strong><span>Goals per game</span></div></div>
        <div className="league-match-bottom"><div className="league-format-breakdown"><h3>Match formats</h3><div className="league-format-ribbon" aria-hidden="true">{formatRows.map((r,i)=><i key={r.name} style={{width:`${r.count/s.played*100}%`,'--format-color':['#5a705b','#b58944','#88779c'][i]} as CSSProperties}/>)}</div><dl>{formatRows.map(r=><div key={r.name}><dt>{r.name}</dt><dd><b>{r.count}</b><small>{leaguePercent(r.count,s.played)}%</small></dd></div>)}</dl>
          <h3 className="league-length-title">Game length</h3><div className="league-length-bars">{['Under 5m','5–10m','10–15m','15m+'].map((label,i)=><div key={label}><span>{label}</span><span className="league-length-track"><i style={{width:`${s.lengths[i]/Math.max(1,...s.lengths)*100}%`}}/></span><b>{s.lengths[i]}</b></div>)}</div>
        </div><dl className="league-drama-ledger">{[
          {label:'Close finishes',value:s.close,denominator:s.decided,note:'Decided by 2 goals'},
          {label:'Comeback wins',value:s.comebacks,denominator:s.decided,note:'Won from 3+ goals behind'},
          {label:'Reached 9–9',value:s.deuce,denominator:s.played,note:'Games that went to deuce'},
          {label:'First scorer won',value:s.openerWins,denominator:s.openerGames,note:'Opening goal → match winner'},
        ].map(fact=><div key={fact.label}><dt>{fact.label}<small>{fact.note}</small></dt><dd><strong>{fact.value}</strong><span style={{'--rate':leaguePercent(fact.value,fact.denominator)+'%'} as CSSProperties}>{fact.denominator?`${leaguePercent(fact.value,fact.denominator)}%`:'—'}</span></dd></div>)}</dl></div>
      </section>}
      {show('scorigami')&&<ScoreAtlas key={`scores-${period}`} games={s.completedGames} rivalries={rivalries}/>}
      {show('goals')&&<LeagueGoalWall key={period} games={s.completedGames} rivalries={rivalries} players={players}/>}
    </>}
  </section>;
}
