import { SEASON_ONE_START } from '../lib/seasons';
import { leagueDays } from '../lib/weeklyFeature';
import { BackLink } from '../components/PageHistory';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Award, Activity, ChevronDown, Sparkles, Target } from 'lucide-react';
import { StatPodium } from '../components/StatPodium';
import { PlayerJersey } from '../components/PlayerJersey';
import { TabUnderline } from '../components/TabUnderline';
import { useStore } from '../lib/store';
import { useProfile } from '../lib/profile';
import { allPlayers, matchesProfile } from '../lib/participants';
import { divisionQualifiers } from '../lib/divisionRecords';
import { playerDivision, type DivisionFilter } from '../lib/divisions';
import { playerAppearance } from '../lib/playerAppearance';
import { boardEnd, buildLeaderboards, filterLeaderboards, LEADER_GROUPS, LEADER_METRICS, leaderValue } from '../lib/leaderboard';
import type { LeaderGroup, BoardPeriod, LeaderRow } from '../lib/leaderboard';
import './leaderboard.css';

const calendarPeriods = [['week', 'This week'], ['month', 'This month']] as const;
const periods = [...calendarPeriods, ['all', 'All time']] as const;
const seasonPeriods = [...calendarPeriods, ['season1', 'Season 1'], ['season0', 'Season 0'], ['all', 'All seasons']] as const;

const icons = {Goals:Target, Games:Activity, Specials:Sparkles, Achievements:Award};
const tint = (row:LeaderRow):CSSProperties => {
  const kit=playerAppearance(row.player);
  return {'--leader-color':kit.color,'--leader-trim':kit.trim} as CSSProperties;
};

function LeaderFilter({label,value,options,onChange,hint}:{label:string;hint?:string;value:string;options:readonly (readonly [string,string])[];onChange:(value:string)=>void}) {
  return <label className="leader-filter-control" title={hint}>
    <span aria-hidden="true">{options.find(([id])=>id===value)?.[1]}</span><ChevronDown size={12} aria-hidden="true"/>
    <select className="leader-filter" aria-label={label} aria-description={hint} value={value} onChange={e=>onChange(e.target.value)}>
      {options.map(([id,text])=><option key={id} value={id}>{text}</option>)}
    </select>
  </label>;
}

export function Leaderboard() {
  const {games,rivalries,players,training}=useStore();
  const profile=useProfile();
  const [params,setParams]=useSearchParams();
  const [now,setNow]=useState(Date.now);
  const heading=useRef<HTMLHeadingElement>(null);
  const grid=useRef<HTMLDivElement>(null);
  const previousMetric=useRef<string|null>(null);
  const metric=LEADER_METRICS.find(m=>m.id===params.get('metric'));
  const showDivisions=!metric && params.get('group')==='Divisions';
  const group:LeaderGroup=metric?.group ?? LEADER_GROUPS.find(g=>g===params.get('group')) ?? 'Goals';
  const options = now >= SEASON_ONE_START ? seasonPeriods : periods;
  const period: BoardPeriod = options.find(([id]) => id === params.get('period'))?.[0] ?? 'week';
  const selectedPlayer=useMemo(()=>allPlayers(rivalries,players).find(p=>matchesProfile(p,profile)),[rivalries,players,profile]);
  const previousProfile=useRef(profile);
  const explicitDivision=params.get('division');
  const division:DivisionFilter=previousProfile.current===profile && (explicitDivision==='all'||explicitDivision==='d1'||explicitDivision==='d2')
    ? explicitDivision : 'all';
  // The minute tick refreshes calendar boundaries, but incoming games need a fresh
  // cutoff immediately rather than being treated as future-dated until that tick.
  const allBoards=useMemo(()=>buildLeaderboards(games,rivalries,players??[],period,Math.max(now,Date.now()),training),[games,rivalries,players,period,now,training]);
  const asOf=useMemo(()=>boardEnd(period,Math.max(now,Date.now())),[period,now,games,rivalries]);
  const qualified=useMemo(()=>division==='all'?undefined:divisionQualifiers(games,rivalries,asOf),[division,games,rivalries,asOf]);
  const boards=useMemo(()=>filterLeaderboards(allBoards,division,qualified,asOf),[allBoards,division,qualified,asOf]);
  useLayoutEffect(() => {
    const container = grid.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const cards = Array.from(container.querySelectorAll<HTMLElement>('.leader-card-link'));
    // Keep the links in reading order while each column stacks independently.
    const stackCards = () => {
      const style = getComputedStyle(container);
      const columns = Number(style.getPropertyValue('--leader-columns'));
      if (!columns) return;
      const gap = parseFloat(style.columnGap);
      const heights = cards.map(card => card.getBoundingClientRect().height);
      const offsets = Array<number>(columns).fill(0);
      cards.forEach((card, index) => {
        const column = index % columns;
        card.style.gridArea = `1 / ${column + 1}`;
        card.style.marginBlockStart = `${offsets[column]}px`;
        offsets[column] += heights[index] + gap;
      });
    };
    stackCards();
    const observer = new ResizeObserver(stackCards);
    cards.forEach(card => observer.observe(card));
    window.addEventListener('resize', stackCards);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', stackCards);
    };
  }, [group, metric, boards, profile]);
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
  const href=(nextGroup:LeaderGroup, nextMetric?:string, target:BoardPeriod=period)=>{
    const query=new URLSearchParams({group:nextGroup,period:target});
    if(explicitDivision==='all'||explicitDivision==='d1'||explicitDivision==='d2')query.set('division',explicitDivision);
    if(nextMetric)query.set('metric',nextMetric);
    return `/leaderboard?${query}`;
  };
  const Icon=icons[group];
  const metrics=LEADER_METRICS.filter(m=>m.group===group);
  const featured=metrics.find(m=>boards[m.id].some(row=>row.value>0));
  const rows=metric ? boards[metric.id].filter(row=>row.value>0) : [];
  const mine=rows.find(row=>matchesProfile(row.player,profile));
  if (showDivisions) return <Navigate to="/divisions" replace/>;
  return <section className="leader-page">
    <header className="leader-heading">
      <h1>Leaderboard</h1>
      <div className="leader-filters">
        <LeaderFilter label="Leaderboard division" value={division} options={[["all","All league"],["d1","D1"],["d2","D2"]]} onChange={value=>{
          const next=new URLSearchParams(params);next.set('division',value);setParams(next);
        }}/>
        <LeaderFilter label="Leaderboard period" hint={period==='week'?`Since ${leagueDays(Math.max(now,Date.now()))[0]}, Pacific time · All formats`:period==='month'?'Since the 1st, Pacific time · All formats':period==='all'?'All completed games · All formats':undefined} value={period} options={options} onChange={value=>{
          const next=new URLSearchParams(params);next.set('period',value);setParams(next);
        }}/>
      </div>
    </header>
    <nav className="leader-groups tab-underline-row" aria-label="Leaderboard categories">
      {LEADER_GROUPS.map(category=>{const CategoryIcon=icons[category];return <Link key={category} to={href(category)} aria-current={category===group?'page':undefined}><CategoryIcon size={16} aria-hidden="true"/>{category}</Link>;})}
      <TabUnderline selection={group}/>
    </nav>
    {metric ? <section className="leader-detail" aria-label={`${metric.label} rankings`}>
      <BackLink className="leader-back" to={href(group)}>{`All ${group.toLowerCase()} leaders`}</BackLink>
      <header className="leader-detail-heading"><Icon size={22} aria-hidden="true"/><h2 ref={heading} tabIndex={-1}>{metric.label}</h2></header>
      <details className="leader-rule" key={metric.id}><summary>How it’s counted</summary>{metric.note}</details>
      {profile && <p className="leader-standing">{mine?`Your position: #${mine.rank} · ${leaderValue(metric.id,mine.value)}`:selectedPlayer && qualified && !qualified.has(selectedPlayer.id)?'Play 10 singles games to qualify.':selectedPlayer && division!=='all' && playerDivision(selectedPlayer,asOf)!==division?'Your profile is in the other division.':'You have no entries for this stat in this period.'}</p>}
      {!rows.length && <p className="leader-empty">No {metric.label.toLowerCase()} recorded in this period yet.</p>}
      {rows.length > 0 && <ol className="leader-ranking">
        {rows.map(row=><li key={row.player.id} className={matchesProfile(row.player,profile)?'is-mine':''} style={tint(row)} value={row.rank}>
          <span className="leader-rank">#{row.rank}</span>
          <PlayerJersey name={row.player.name} appearance={playerAppearance(row.player)} decorative/>
          <span className="leader-player-name">{row.player.name}{matchesProfile(row.player,profile)&&<small>You</small>}</span>
          <strong>{leaderValue(metric.id,row.value)}</strong>
        </li>)}
      </ol>}
    </section> : <>
      {!featured && <section className="leader-quiet">
        <div className="leader-rod" aria-hidden="true">{[0,1,2,3,4].map(i=><i key={i}/>)}<span/>{[5,6,7,8,9].map(i=><i key={i}/>)}</div>
        <strong>{group==='Goals' && period==='week' ? 'Who’s on the board first?' : 'No entries yet'}</strong>
        <p>{group==='Goals' && period==='week' ? 'No goals yet this week.' : 'No results for this selection.'}</p>
        {period!=='all' && <Link to={href(group,undefined,'all')}>See all-time leaders <ArrowUpRight size={16} aria-hidden="true"/></Link>}
      </section>}
      <div ref={grid} className="leader-grid">
      {metrics.map(m=>{
        const ranking=boards[m.id].filter(row=>row.value>0),top=ranking[0],personal=ranking.find(row=>matchesProfile(row.player,profile));
        const leaders=ranking.filter(row=>row.rank===1),joint=leaders.length>1;
        const nextPlaces=ranking.filter(row=>row.rank===4 || row.rank===5);
        const showPersonal=personal && personal.rank>5;
        const inScope=profile && (!selectedPlayer || division==='all' || (qualified?.has(selectedPlayer.id)&&playerDivision(selectedPlayer,asOf)===division));
        return <Link className={'leader-card-link '+(!top?'is-empty':m===featured?'is-featured':'is-summary')} key={m.id} data-metric={m.id} to={href(group,m.id)} aria-label={`View ${m.label.toLowerCase()} rankings`}>
          <article className={`leader-card${joint?' leader-card-shared':''}`} style={top?tint(top):undefined}>
            {joint && <div className="leader-shared-colors" aria-hidden="true">{leaders.map(row=><span key={row.player.id} style={tint(row)}/>)}</div>}
            <header><h2>{m.label}</h2><ArrowUpRight size={17} aria-hidden="true"/></header>
            {top && m!==featured && <div className="leader-summary">
              {!joint && <PlayerJersey name={top.player.name} appearance={playerAppearance(top.player)} decorative/>}
              <span>{joint ? leaders.length+' tied' : top.player.name}</span>
              <strong>{leaderValue(m.id,top.value)}</strong>
              {personal && <small>You #{personal.rank}{personal.rank>1 && ' · '+leaderValue(m.id,personal.value)}</small>}
            </div>}
            {top && <StatPodium compact entries={ranking.map(row=>({
              id:row.player.id,name:row.player.name,rank:row.rank,value:leaderValue(m.id,row.value),
              portrait:<PlayerJersey name={row.player.name} appearance={playerAppearance(row.player)} decorative/>
            }))}/>}
            {nextPlaces.length > 0 && <ol className="leader-next-places" aria-label="Fourth and fifth places">{nextPlaces.map(row => <li key={row.player.id} value={row.rank} className={matchesProfile(row.player,profile)?'is-mine':undefined} style={tint(row)}>
              <span className="leader-next-rank">{row.rank}</span>
              <PlayerJersey name={row.player.name} appearance={playerAppearance(row.player)} decorative />
              <span className="leader-next-name">{row.player.name}{matchesProfile(row.player,profile) && <small>You</small>}</span>
              <strong>{leaderValue(m.id,row.value)}</strong>
            </li>)}</ol>}
            {top && inScope && (showPersonal || !personal) && <footer className={personal?'is-mine':undefined} style={personal?tint(personal):undefined}>{personal ? <><span>You</span><b>#{personal.rank}</b><span>· {leaderValue(m.id,personal.value)}</span></> : <span>No entry for you yet</span>}<ArrowUpRight size={14} aria-hidden="true"/></footer>}

          </article>
        </Link>;
      })}
    </div></>}
  </section>;
}
