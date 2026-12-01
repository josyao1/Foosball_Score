import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Award, Activity, ChevronDown, Sparkles, Target, Users } from 'lucide-react';
import { PlayerJersey } from '../components/PlayerJersey';
import { TabUnderline } from '../components/TabUnderline';
import { useStore } from '../lib/store';
import { useProfile } from '../lib/profile';
import { allPlayers, matchesProfile } from '../lib/participants';
import { playerDivision, type DivisionFilter } from '../lib/divisions';
import { playerAppearance } from '../lib/playerAppearance';
import { buildLeaderboards, filterLeaderboards, LEADER_GROUPS, LEADER_METRICS, leaderValue } from '../lib/leaderboard';
import type { LeaderGroup, LeaderPeriod, LeaderRow } from '../lib/leaderboard';
import { Divisions } from './Divisions';
import './leaderboard.css';

const icons = {Goals:Target, Games:Activity, Specials:Sparkles, Achievements:Award};
const tint = (row:LeaderRow):CSSProperties => {
  const kit=playerAppearance(row.player);
  return {'--leader-color':kit.color,'--leader-trim':kit.trim} as CSSProperties;
};

function LeaderFilter({label,value,options,onChange}:{label:string;value:string;options:readonly (readonly [string,string])[];onChange:(value:string)=>void}) {
  return <label className="leader-filter-control">
    <span aria-hidden="true">{options.find(([id])=>id===value)?.[1]}</span><ChevronDown size={12} aria-hidden="true"/>
    <select className="leader-filter" aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>
      {options.map(([id,text])=><option key={id} value={id}>{text}</option>)}
    </select>
  </label>;
}

export function Leaderboard() {
  const {games,rivalries,players}=useStore();
  const profile=useProfile();
  const [params,setParams]=useSearchParams();
  const [now,setNow]=useState(Date.now);
  const heading=useRef<HTMLHeadingElement>(null);
  const grid=useRef<HTMLDivElement>(null);
  const previousMetric=useRef<string|null>(null);
  const metric=LEADER_METRICS.find(m=>m.id===params.get('metric'));
  const showDivisions=!metric && params.get('group')==='Divisions';
  const group:LeaderGroup=metric?.group ?? LEADER_GROUPS.find(g=>g===params.get('group')) ?? 'Goals';
  const period:LeaderPeriod=params.get('period')==='all' ? 'all' : params.get('period')==='month' ? 'month' : 'week';
  const selectedPlayer=useMemo(()=>allPlayers(rivalries,players).find(p=>matchesProfile(p,profile)),[rivalries,players,profile]);
  const previousProfile=useRef(profile);
  const explicitDivision=params.get('division');
  const division:DivisionFilter=previousProfile.current===profile && (explicitDivision==='all'||explicitDivision==='d1'||explicitDivision==='d2')
    ? explicitDivision : 'all';
  // The minute tick refreshes calendar boundaries, but incoming games need a fresh
  // cutoff immediately rather than being treated as future-dated until that tick.
  const allBoards=useMemo(()=>buildLeaderboards(games,rivalries,players??[],period,Math.max(now,Date.now())),[games,rivalries,players,period,now]);
  const boards=useMemo(()=>filterLeaderboards(allBoards,division),[allBoards,division]);
  useEffect(()=>{
    if(previousProfile.current===profile)return;
    previousProfile.current=profile;
    if(params.has('division')){
      const next=new URLSearchParams(params);next.delete('division');setParams(next,{replace:true});
    }
  },[profile,params,setParams]);
  useEffect(()=>{
    const timer=window.setInterval(()=>setNow(Date.now()),60000);
    const update=()=>{if(!document.hidden)setNow(Date.now());};
    document.addEventListener('visibilitychange',update);
    return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',update);};
  },[]);
  useEffect(()=>{
    if(metric){heading.current?.focus();previousMetric.current=metric.id;}
    else if(previousMetric.current){
      grid.current?.querySelector<HTMLAnchorElement>(`[data-metric="${previousMetric.current}"]`)?.focus();
      previousMetric.current=null;
    }
  },[metric]);
  const href=(nextGroup:LeaderGroup, nextMetric?:string)=>{
    const query=new URLSearchParams({group:nextGroup,period});
    if(explicitDivision==='all'||explicitDivision==='d1'||explicitDivision==='d2')query.set('division',explicitDivision);
    if(nextMetric)query.set('metric',nextMetric);
    return `/leaderboard?${query}`;
  };
  const Icon=icons[group];
  const rows=metric ? boards[metric.id] : [];
  const mine=rows.find(row=>matchesProfile(row.player,profile));
  return <section className="leader-page">
    <header className="leader-heading">
      <h1>Leaderboard</h1>
      {!showDivisions && <div className="leader-filters">
        <LeaderFilter label="Leaderboard division" value={division} options={[["all","All league"],["d1","D1"],["d2","D2"]]} onChange={value=>{
          const next=new URLSearchParams(params);next.set('division',value);setParams(next);
        }}/>
        <LeaderFilter label="Leaderboard period" value={period} options={[["week","This week"],["month","This month"],["all","All time"]]} onChange={value=>{
          const next=new URLSearchParams(params);next.set('period',value);setParams(next);
        }}/>
      </div>}
      <p>The people setting the pace.</p>
    </header>
    <nav className="leader-groups tab-underline-row" aria-label="Leaderboard categories">
      {LEADER_GROUPS.map(category=>{const CategoryIcon=icons[category];return <Link key={category} to={href(category)} aria-current={!showDivisions && category===group?'page':undefined}><CategoryIcon size={16} aria-hidden="true"/>{category}</Link>;})}
      <Link to={`/leaderboard?group=Divisions&period=${period}`} aria-current={showDivisions?'page':undefined}><Users size={16} aria-hidden="true"/>Divisions</Link>
      <TabUnderline selection={showDivisions?'Divisions':group}/>
    </nav>
    {showDivisions ? <Divisions/> : <>
    <p className="leader-scope">{period==='all'?'All completed games':period==='week'?'Since Monday · Pacific time':'Since the 1st · Pacific time'} · All game formats</p>
    {metric ? <section className="leader-detail" aria-label={`${metric.label} rankings`}>
      <Link className="leader-back" to={href(group)}><ArrowLeft size={16} aria-hidden="true"/>All {group.toLowerCase()} leaders</Link>
      <header className="leader-detail-heading"><Icon size={22} aria-hidden="true"/><h2 ref={heading} tabIndex={-1}>{metric.label}</h2></header>
      <p className="leader-rule">{metric.note}</p>
      {profile && <p className="leader-standing">{mine?`Your position: #${mine.rank} · ${leaderValue(metric.id,mine.value)}`:selectedPlayer && division!=='all' && playerDivision(selectedPlayer)!==division?'Your profile is in the other division.':'You have no entries for this stat in this period.'}</p>}
      {!rows.some(row=>row.value>0) && <p className="leader-empty">No {metric.label.toLowerCase()} recorded in this period yet.</p>}
      {rows.length > 0 && <ol className="leader-ranking">
        {rows.map(row=><li key={row.player.id} className={matchesProfile(row.player,profile)?'is-mine':''} style={tint(row)} value={row.rank}>
          <span className="leader-rank">#{row.rank}</span>
          <PlayerJersey name={row.player.name} appearance={playerAppearance(row.player)} decorative/>
          <span className="leader-player-name">{row.player.name}{matchesProfile(row.player,profile)&&<small>You</small>}</span>
          <strong>{leaderValue(metric.id,row.value)}</strong>
        </li>)}
      </ol>}
      <p className="leader-footnote">Equal totals share a rank.</p>
    </section> : <div ref={grid} className="leader-grid">
      {LEADER_METRICS.filter(m=>m.group===group).map(m=>{
        const standings=boards[m.id],ranking=standings.filter(row=>row.value>0),top=ranking[0],personal=standings.find(row=>matchesProfile(row.player,profile));
        const leaders=ranking.filter(row=>row.rank===1),joint=leaders.length>1;
        const runners=ranking.filter(row=>row.rank!==1).slice(0,2);
        return <Link className="leader-card-link" key={m.id} data-metric={m.id} to={href(group,m.id)} aria-label={`View ${m.label.toLowerCase()} rankings`}>
          <article className={`leader-card${joint?' leader-card-shared':''}`} style={top?tint(top):undefined}>
            {joint && <div className="leader-shared-colors" aria-hidden="true">{leaders.map(row=><span key={row.player.id} style={tint(row)}/>)}</div>}
            <header><h2>{m.label}</h2><ArrowUpRight size={17} aria-hidden="true"/></header>
            {top ? <>
              {joint ? <div className="leader-winner leader-winner-shared">
                <span>{leaders.length===2?'Joint leaders':`${leaders.length} joint leaders`}</span>
                <div className={`leader-shared-people${leaders.length>2?' leader-shared-group':''}`} role="group" aria-label={`Joint leaders: ${leaders.map(row=>row.player.name).join(', ')}`}>
                  {leaders.slice(0,3).map(row=><div className="leader-shared-person" key={row.player.id} title={row.player.name}>
                    <PlayerJersey name={row.player.name} appearance={playerAppearance(row.player)} decorative/>
                    {leaders.length===2 && <h3>{row.player.name}</h3>}
                  </div>)}
                  {leaders.length>3 && <span className="leader-shared-more">+{leaders.length-3}</span>}
                </div>
                <strong>{leaderValue(m.id,top.value)}</strong>
              </div> : <div className="leader-winner"><PlayerJersey name={top.player.name} appearance={playerAppearance(top.player)} decorative/><div><span>Leading the table</span><h3>{top.player.name}</h3></div><strong>{leaderValue(m.id,top.value)}</strong></div>}
              <ol className="leader-runners">{runners.map(row=><li key={row.player.id} value={row.rank} style={tint(row)}><span>#{row.rank}</span><span className="leader-runner-name">{row.player.name}</span><b>{leaderValue(m.id,row.value)}</b></li>)}</ol>
            </> : <div className="leader-card-empty"><Icon size={26} aria-hidden="true"/><p>No entries yet</p></div>}
            <footer className={personal?'is-mine':undefined} style={personal?tint(personal):undefined}>{profile && (!selectedPlayer || division==='all' || playerDivision(selectedPlayer)===division) ? personal ? <><span>You</span><b>#{personal.rank}</b><span>· {leaderValue(m.id,personal.value)}</span></> : <span>No entry for you yet</span> : <span>View full ranking</span>}<ArrowUpRight size={14} aria-hidden="true"/></footer>
          </article>
        </Link>;
      })}
    </div>}
    </>}
  </section>;
}
