import { trainingTime } from '../lib/training';
import { useSinglesSchedule } from '../lib/useElo';
import { opponentElo, scheduleRank, type Schedule } from '../lib/schedule';
import { Chemistry } from '../components/Chemistry';
import { playerChemistry } from '../lib/chemistry';
import type { PlayerChemistry } from '../lib/chemistry';
import { TabUnderline } from "../components/TabUnderline";
import { NewPlayer } from '../components/NewPlayer';
import { useProfile, profileFirst } from "../lib/profile";
import { divisionQualifiers } from '../lib/divisionRecords';
import { playerDivision } from '../lib/divisions';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronDown, Plus, Users } from 'lucide-react';
import { useStore } from '../lib/store';
import { activeAvailability, useAvailabilityDate } from '../lib/playerAvailability';
import { FINISH_LABELS, FINISH_TYPES, playerPassports, RUNG_LABELS } from '../lib/players';
import type { FinishType, PlayerPassport } from '../lib/players';
import { RUNGS } from '../lib/types';
import type { GoalFlag, Rung } from '../lib/types';
import { clock, playingTimeLabel } from '../lib/stats';
import { gameDate, gameTime } from '../lib/time';
import { GoalBall } from '../components/GoalBall';
import { PassportGameList } from '../components/PassportGameList';
import { Achievements } from '../components/Achievements';
import { MasteryBadges } from '../components/MasteryBadges';
import { usePageState } from '../components/PageHistory';
import { PlayerCarousel } from '../components/PlayerCarousel';
import { usePlayerAppearance } from '../lib/PlayerAppearanceContext';
import { PlayerJersey } from '../components/PlayerJersey';
import { useScoutingManager } from '../lib/useScoutingManager';
import '../players.css';
import { PlayerAvailabilityInline, PlayerOutJerseyTag } from '../components/PlayerAvailability';
import type { AvailabilityDraft } from '../lib/types';

const flags: Record<FinishType, GoalFlag[]> = {dunk:['dunk'],bank:['bank'],combo:['dunk','bank'],own_goal:['own_goal']};
const figures: Record<Rung, number> = {goalie:3,defender:2,middle:5,attacker:3};
const share = (count: number, total: number) => total ? Math.round(count/total*100) : 0;


function Specialty({label, title, count, percentage, children}: {
  label:string; title:string; count:number; percentage:number; children:ReactNode;
}) {
  const tied = count > 1;
  const shareLabel = <small className="passport-overview-share" title={title}>{percentage}%{tied && ' each'}</small>;
  return <>
    <div className="passport-specialty-heading"><h3>{label}</h3>{tied && shareLabel}</div>
    <p className={`passport-specialty${tied ? ' is-tied' : ''}`}>
      {count ? <>{children}{!tied && <> {shareLabel}</>}</> : 'Not set yet'}
    </p>
  </>;
}

const passportTabs = ['overview','scoring','chemistry','badges','recent'] as const;
export type PassportTab = typeof passportTabs[number];
export function PlayerPassportCard({ player: p, qualified, profilePath, schedule, players, tab, setTab, recordsOpen, setRecordsOpen, chemistry, availability }: { qualified?:boolean; profilePath?:string; recordsOpen:boolean; setRecordsOpen:(open:boolean)=>void; player: PlayerPassport; schedule?:Schedule; players:PlayerPassport[]; tab:PassportTab; setTab:(tab:PassportTab)=>void; chemistry?:PlayerChemistry; availability?:AvailabilityDraft|null }) {
  const jerseyOut=availability?.status==='out';
  const kit = usePlayerAppearance(p.name);
  const team = kit.subtitle;
  const tabId = useId();
  const tabsRef = useRef<HTMLDivElement>(null);
  const scrollBeforeSwitch = useRef<{x:number;anchorTop:number;page:HTMLElement|null;pageTop:number;list:HTMLElement|null;left:number;top:number}|null>(null);
  function selectPage(next:PassportTab) {
    if(next===tab)return;
    rememberPosition();
    setTab(next);
  }
  function rememberPosition() {
    const list=tabsRef.current?.closest<HTMLElement>('.player-carousel-list')??null;
    const y=window.scrollY,page=tabsRef.current?.closest<HTMLElement>('.players-page')??null;
    const anchorTop=tabsRef.current?.getBoundingClientRect().top??0;
    const pageRect=page?.getBoundingClientRect();
    scrollBeforeSwitch.current={x:window.scrollX,anchorTop,page,pageTop:(pageRect?.top??0)+y,list,left:list?.scrollLeft??0,top:list?.scrollTop??0};
    // Hold the document open through the commit so a shorter panel cannot clamp
    // the scroll position before we restore the clicked tab's viewport position.
    if(page && pageRect)page.style.minHeight=`${pageRect.height}px`;
  }
  useLayoutEffect(()=>{
    const tabs=tabsRef.current,active=tabs?.querySelector<HTMLElement>('[aria-selected="true"]');
    if(tabs&&active){
      if(active.offsetLeft<tabs.scrollLeft)tabs.scrollLeft=active.offsetLeft;
      else if(active.offsetLeft+active.offsetWidth>tabs.scrollLeft+tabs.clientWidth)
        tabs.scrollLeft=active.offsetLeft+active.offsetWidth-tabs.clientWidth;
    }
    const previous=scrollBeforeSwitch.current;
    if(!previous)return;
    scrollBeforeSwitch.current=null;
    if(previous.list){
      if(previous.list.scrollLeft!==previous.left)previous.list.scrollLeft=previous.left;
      if(previous.list.scrollTop!==previous.top)previous.list.scrollTop=previous.top;
    }
    const currentY=window.scrollY;
    const anchorTop=tabsRef.current?.getBoundingClientRect().top??previous.anchorTop;
    const targetY=Math.max(0,currentY+anchorTop-previous.anchorTop);
    // Reserve only enough space to keep this viewport valid, not the old card
    // heights. Cards can shrink naturally, including rows above the active one.
    if(previous.page)previous.page.style.minHeight=`${Math.max(0,targetY+window.innerHeight-previous.pageTop)}px`;
    if(window.scrollY!==targetY||window.scrollX!==previous.x)
      window.scrollTo({left:previous.x,top:targetY,behavior:'instant'});
  },[tab,recordsOpen]);
  const bests = [
    {label:'Biggest run',caption:'Goal run',record:p.bestRun,value:`${p.bestRun?.value} straight`},
    {label:'Winning comeback',caption:'Comeback',record:p.bestComeback,value:`${p.bestComeback?.value} down`},
    {label:'Quickest win',caption:'Quickest win',record:p.quickestWin,value:clock(p.quickestWin?.value ?? 0)},
  ];
  const summary = <>
    <header className="passport-header">
      <div className="passport-kit"><div className={`passport-portrait${jerseyOut?' passport-portrait-out':''}`}><PlayerJersey name={p.name} showHeadshot/>{jerseyOut&&<PlayerOutJerseyTag/>}</div><span className="passport-division">{qualified?(playerDivision(p)==='d1'?'Division 1':'Division 2'):'Unranked'}</span></div>
      <div className="passport-identity"><h2>{p.name}{profilePath && <ArrowUpRight size={15} aria-hidden="true"/>}</h2>{team && <span className="passport-team">{team}</span>}{jerseyOut?<PlayerAvailabilityInline draft={availability!}/>:<span>{p.firstPlayed ? `Playing since ${gameDate(p.firstPlayed)}` : 'First game still to come'}</span>}</div>
      <div className="passport-winrate"><strong>{p.played ? `${share(p.wins,p.played)}%` : '—'}</strong><span>win rate</span></div>
    </header>
    <dl className="passport-totals">
      <div><dt>Record</dt><dd>{p.wins}W <span>–</span> {p.losses}L{p.draws > 0 && <small> · {p.draws}D</small>}</dd></div>
      <div><dt>Goals scored</dt><dd>{p.goals}</dd></div>
      <div><dt>At the table</dt><dd>{playingTimeLabel(p.playingMs)}</dd></div>
    </dl>
  </>;
  return <article className="player-passport" aria-label={`${p.name} passport`} style={{'--passport-jersey':kit.color,'--passport-trim':kit.trim} as CSSProperties}>
    {profilePath ? <Link className="passport-profile-link" to={profilePath} aria-label={`View ${p.name}’s profile`}>
      {summary}
    </Link> : summary}
    <div ref={tabsRef} className="passport-tabs tab-underline-row" role="tablist" aria-label={`${p.name} passport pages`} onKeyDown={e=>{
      const keys=passportTabs;
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      const next=e.key==='Home'?keys[0]:e.key==='End'?keys.at(-1)!:keys[(keys.indexOf(tab)+(e.key==='ArrowRight'?1:keys.length-1))%keys.length];
      selectPage(next);e.currentTarget.querySelector<HTMLButtonElement>(`[data-page="${next}"]`)?.focus({preventScroll:true});
    }}>
      {passportTabs.map(page=><button key={page} type="button" role="tab" data-page={page} id={`${tabId}-${page}`} aria-controls={`${tabId}-panel-${page}`} aria-selected={tab===page} tabIndex={tab===page?0:-1} onClick={()=>selectPage(page)}>
        {page==='overview'?'Overview':page==='scoring'?'Scoring':page==='recent'?'Recent games':page==='chemistry'?'Chemistry':'Badges'}
      </button>)}
      <TabUnderline selection={tab} />
    </div>
    <div className={`passport-page passport-page-${tab}`} role="tabpanel" id={`${tabId}-panel-${tab}`} aria-labelledby={`${tabId}-${tab}`} tabIndex={0}>
      {tab==='overview'&&<>
    <div className="passport-overview-style">
      <section className="passport-rungs">
        <Specialty label="Favorite rung" title="Share of goals scored, excluding own goals"
          count={p.favoriteRungs.length} percentage={share(p.rungs[p.favoriteRungs[0]] ?? 0,p.goals)}>
          {p.favoriteRungs.map(rung=>RUNG_LABELS[rung]).join(' / ')}
        </Specialty>
      </section>
      <section className="passport-finishes">
        <Specialty label="Signature finish" title="Share of recorded goals, including own goals"
          count={p.signatureTypes.length} percentage={share(p.types[p.signatureTypes[0]] ?? 0,p.goals+p.types.own_goal)}>
          {p.signatureTypes.map(type=><span className="passport-signature-finish" key={type}>
            <span aria-hidden="true"><GoalBall flags={flags[type]} size={20}/></span>
            <span>{FINISH_LABELS[type]}</span>
          </span>)}
        </Specialty>
      </section>
    </div>
    <section className="passport-form" aria-label="Recent form">
      <h3>Recent form</h3>
      {p.recent.length ? <ol aria-label="Oldest to latest">{p.recent.map(result=><li key={result.game.id}><Link className={`form-stamp result-${result.result}`} to={`/game/${result.game.id}`} title={`${result.result === 'W' ? 'Won' : result.result === 'L' ? 'Lost' : 'Drew'} ${result.own}–${result.against} vs ${result.opponent} · ${gameDate(result.game.started_at)}, ${gameTime(result.game.started_at)}`} aria-label={`${result.result === 'W' ? 'Won' : result.result === 'L' ? 'Lost' : 'Drew'} ${result.own}–${result.against} against ${result.opponent}, ${gameDate(result.game.started_at)}, ${gameTime(result.game.started_at)}`}>{result.result}</Link></li>)}</ol> : <span className="passport-muted">No finished games</span>}
    </section>
    <section className="passport-bests" aria-label="Personal bests">
      <button type="button" className="passport-bests-heading" aria-expanded={recordsOpen} aria-controls={`${tabId}-bests`}
        onClick={()=>{rememberPosition();setRecordsOpen(!recordsOpen);}}>
        <span>Personal bests</span>
        <span>Best streak <strong>{p.bestStreak}W</strong></span>
        <ChevronDown size={15} aria-hidden="true"/>
      </button>
      <div id={`${tabId}-bests`} hidden={!recordsOpen}>
      <dl className="passport-records">
        {bests.map(({label,caption,record,value})=><div key={label}>
          <dt>{caption}</dt>
          <dd>{record ? <Link to={`/game/${record.game.id}`} aria-label={`${p.name}: ${label}, ${value}. View game`}>{value}<ArrowUpRight size={13} aria-hidden="true"/></Link> : '—'}</dd>
        </div>)}
      </dl>
      <div className="passport-singles-context" aria-label="Singles statistics">
        <span>1v1</span>
        <span>Avg. game <strong>{p.singlesTimedGames ? clock(Math.round(p.singlesTimedMs / p.singlesTimedGames)) : '—'}</strong></span>
        <span>Schedule strength <strong>{scheduleRank(schedule)}</strong>{schedule && ` · ${opponentElo(schedule)} avg. opponent Elo`}</span>
      </div>
      </div>
    </section>
      </>}
      {tab==='scoring'&&<>
    <div className="passport-style">
      <section className="passport-rungs" aria-label="Rung profile">
        <h3>Favorite rung</h3><p className="passport-specialty">{p.favoriteRungs.length ? p.favoriteRungs.map(rung=>RUNG_LABELS[rung]).join(' / ') : 'Not set yet'}</p>
        <div className="passport-rung-lineup">{RUNGS.map(rung=><div key={rung} className={p.favoriteRungs.includes(rung) ? 'is-favorite' : ''} aria-label={`${RUNG_LABELS[rung]}: ${p.rungs[rung]} goals, ${share(p.rungs[rung],p.goals)} percent${p.favoriteRungs.includes(rung) ? ', favorite' : ''}`}>
          <span className="passport-mini-rod" aria-hidden="true">{Array.from({length:figures[rung]},(_,i)=><i key={i}/>)}</span>
          <span>{RUNG_LABELS[rung]}</span><strong>{share(p.rungs[rung],p.goals)}%</strong><small className="passport-goal-count">{p.rungs[rung]} {p.rungs[rung]===1?'goal':'goals'}</small>
        </div>)}</div>
      </section>
      <section className="passport-finishes" aria-label="Goal type profile">
        <h3 title="Share of all your recorded goals, including regular and own goals">Signature finish</h3><p className="passport-specialty">{p.signatureTypes.length ? p.signatureTypes.map(type=>FINISH_LABELS[type]).join(' / ') : 'Not set yet'}</p>
        <div className="passport-type-lineup">{FINISH_TYPES.map(type=><div key={type} className={p.signatureTypes.includes(type) ? 'is-favorite' : ''} aria-label={`${FINISH_LABELS[type]}: ${p.types[type]} goals, ${share(p.types[type],p.goals+p.types.own_goal)} percent${p.signatureTypes.includes(type) ? ', signature' : ''}`}>
          <span aria-hidden="true"><GoalBall flags={flags[type]} size={22}/></span><span>{type==='combo' ? 'Dunk + bank' : FINISH_LABELS[type]}</span><strong>{share(p.types[type],p.goals+p.types.own_goal)}%</strong><small className="passport-goal-count">{p.types[type]} {p.types[type]===1?'goal':'goals'}</small>
        </div>)}</div>
      </section>
    </div>
      </>}
      {tab==='chemistry'&&<Chemistry name={p.name} data={chemistry}/>}
      {tab==='badges'&&<>
    <MasteryBadges progress={p.mastery}/>
    <Achievements name={p.name} earned={p.achievements} history={p.achievementHistory} players={players}/>
      </>}
      {tab==='recent' && <>
        {p.recent.length ? <PassportGameList entries={[...p.recent].reverse()}/> : <p className="passport-recent-empty">No finished games yet.</p>}
        {p.played>0 && <Link className="passport-see-history" to={'/players/' + encodeURIComponent(p.key) + '/games'}>See all games <ArrowUpRight size={14} aria-hidden="true"/></Link>}
      </>}
    </div>
  </article>;
}

export function Players() {
  const schedules = useSinglesSchedule();
  const {games,rivalries,players,training} = useStore();
  const today=useAvailabilityDate();
  const profile=useProfile();
  const qualified=useMemo(()=>divisionQualifiers(games,rivalries),[games,rivalries]);
  const people = useMemo(()=>playerPassports(games,rivalries,players).map(p=>({...p,playingMs:p.playingMs+trainingTime(training,p.key)})),[games,rivalries,players,training]);
  // Keep expired shared picks from reappearing after later game edits.
  useScoutingManager();
  const chemistry=useMemo(()=>playerChemistry(games,rivalries),[games,rivalries]);
  const [recordsOpen,setRecordsOpen]=usePageState('passport-bests',false);
  const [creating,setCreating] = useState(false);
  const [tab,setTab] = usePageState<PassportTab>('passport-tab','overview');
  const pageRef=useRef<HTMLElement>(null);
  useEffect(()=>{
    // Release spare space as the visitor scrolls upward. Never shrink past the
    // current viewport, which would cause another browser scroll clamp.
    const releaseSpace=()=>{
      const page=pageRef.current;if(!page?.style.minHeight)return;
      const floor=parseFloat(page.style.minHeight),top=page.getBoundingClientRect().top+window.scrollY;
      const needed=Math.max(0,window.scrollY+window.innerHeight-top);
      if(needed<floor)page.style.minHeight=`${needed}px`;
    };
    window.addEventListener('scroll',releaseSpace,{passive:true});
    window.addEventListener('resize',releaseSpace);
    return ()=>{window.removeEventListener('scroll',releaseSpace);window.removeEventListener('resize',releaseSpace);};
  },[]);
  const lastPlayed = (player: PlayerPassport) => Date.parse(player.recent.at(-1)?.game.started_at ?? '') || 0;
  const ranked = [...people].sort((a, b) =>
    b.wins - a.wins || lastPlayed(b) - lastPlayed(a) || a.name.localeCompare(b.name)
  );
  const visible = profileFirst(ranked, p => p.key === profile || p.name.trim().toLowerCase() === profile);
  const availabilityFor = (p:PlayerPassport) => activeAvailability(players?.find(player=>player.id===p.key)?.availability,today);
  const passport = (p:PlayerPassport) => <PlayerPassportCard qualified={qualified.has(p.key)} profilePath={'/players/' + encodeURIComponent(p.key)} schedule={schedules.get(p.key)} player={p} players={people}
    tab={tab} setTab={setTab} recordsOpen={recordsOpen} setRecordsOpen={setRecordsOpen} chemistry={chemistry[p.key]} availability={availabilityFor(p)}/>;
  return <section ref={pageRef} className="players-page">
    <header className="players-heading"><div><h1>Players</h1></div><button className="button primary" onClick={()=>setCreating(true)}><Plus size={18}/>New player</button></header>
    {visible.length ? (
      <PlayerCarousel entries={visible.map(p=>({id:p.key,name:p.name,out:availabilityFor(p)?.status==="out",content:passport(p)}))}/>
    ) : <div className="empty-state"><Users size={30}/><h2>No players yet</h2><p>Add a player to get started.</p></div>}
    {creating && <NewPlayer onClose={()=>setCreating(false)}/>}
  </section>;
}
