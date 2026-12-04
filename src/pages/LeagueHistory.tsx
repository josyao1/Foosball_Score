import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUpRight, Flag, Sparkles, Trophy } from 'lucide-react';
import { useStore } from '../lib/store';
import { leagueHistory, type HistoryCategory, type HistoryMoment, type LeagueHistoryEntry } from '../lib/leagueHistory';
import { sidePlayers } from '../lib/participants';
import { playerAppearance } from '../lib/playerAppearance';
import { PlayerJersey } from '../components/PlayerJersey';
import './league-history.css';

const categories: {id:'all'|HistoryCategory;label:string}[]=[{id:'all',label:'Everything'},{id:'milestones',label:'Milestones'},{id:'players',label:'Debuts'},{id:'firsts',label:'Firsts'},{id:'records',label:'Records'},{id:'rivalries',label:'Rivalries'}];
const date=(at:string,options:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',...options}).format(new Date(at));
const month=(at:string)=>date(at,{month:'long',year:'numeric'});
const priority=(m:HistoryMoment)=>m.kind==='upset'?0:m.category==='milestones'?1:m.category==='rivalries'?2:m.category==='records'?3:m.kind==='first-win'?4:m.kind==='scoreline'?5:6;
function Match({entry}:{entry:LeagueHistoryEntry}){
 return <div className="archive-match">{(['a','b'] as const).map((side,i)=><div className="archive-side" key={side}>
   <div className="archive-shirts">{sidePlayers(entry.rivalry,side).map(p=><PlayerJersey key={p.id} name={p.name} appearance={playerAppearance(p)} decorative/>)}</div>
   <span>{sidePlayers(entry.rivalry,side).map(p=>p.name).join(' & ')}</span><b>{entry.score[side]}</b>{i===0&&<span className="archive-score-dash" aria-hidden="true">—</span>}
 </div>)}</div>;
}
function Moment({moment,primary=false}:{moment:HistoryMoment;primary?:boolean}){
 const numeral=primary&&moment.value!==undefined;
 const numeralLabel=({games:'Games played',goals:'League goals',hours:'Hours at the table',rivalry:'Meetings in one rivalry'} as Partial<Record<HistoryMoment['kind'],string>>)[moment.kind]??moment.title;
 return <div className={`archive-moment${numeral?' archive-numeral':''}`}>
  {numeral?<><span className="archive-big-number" aria-hidden="true">{moment.value!.toLocaleString()}</span><div><h3 aria-label={moment.title}>{numeralLabel}</h3>{moment.detail&&<p>{moment.detail}</p>}</div></>:<><h3>{moment.title}</h3>{moment.detail&&<p>{moment.detail}</p>}</>}
 </div>;
}
export function LeagueHistory(){
 const {games,rivalries}=useStore();
 const [category,setCategory]=useState<'all'|HistoryCategory>('all'),[person,setPerson]=useState('all'),[limit,setLimit]=useState(24);
 const entries=useMemo(()=>leagueHistory(games,rivalries),[games,rivalries]);
 const people=useMemo(()=>[...new Map(entries.flatMap(e=>e.players).map(p=>[p.id,p])).values()].sort((a,b)=>a.name.localeCompare(b.name)),[entries]);
 const filtered=useMemo(()=>entries.map(e=>({...e,moments:e.moments.filter(m=>(category==='all'||category===m.category)&&(person==='all'||m.playerIds.includes(person))).sort((a,b)=>priority(a)-priority(b))})).filter(e=>e.moments.length),[entries,category,person]);
 const shown=filtered.slice(0,limit),moments=filtered.reduce((n,e)=>n+e.moments.length,0);
 const reset=()=>{setCategory('all');setPerson('all');setLimit(24);};
 return <section className="league-archive" aria-labelledby="archive-title">
  <header className="archive-heading"><div><span className="archive-eyebrow">THE LEAGUE ARCHIVE</span><h1 id="archive-title">League history</h1></div><div className="archive-heading-note"><Flag size={18}/><span>{entries.length?<>Since {date(entries.at(-1)!.at,{month:'short',day:'numeric',year:'numeric'})}</>:'The story starts at the table'}</span></div></header>
  <div className="archive-filters"><div className="archive-categories" role="group" aria-label="Moment category">{categories.map(c=><button key={c.id} aria-pressed={category===c.id} onClick={()=>{setCategory(c.id);setLimit(24);}}>{c.label}</button>)}</div><label className="archive-player-filter"><span>Player</span><select aria-label="History player" value={person} onChange={e=>{setPerson(e.target.value);setLimit(24);}}><option value="all">Everyone</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div>
  <div className="archive-index"><span aria-live="polite">{moments} moment{moments===1?'':'s'}</span><span>Newest first <ArrowDown size={12}/></span></div>
  {!shown.length?<div className="archive-empty"><Flag size={30}/><h2>{entries.length?'No moments match these filters':'The first chapter is still to come'}</h2>{entries.length?<button onClick={reset}>Show all history</button>:<Link to="/rivalries">Find a rivalry <ArrowUpRight size={15}/></Link>}</div>:<ol className="archive-timeline" role="list">{shown.map((entry,i)=>{
    const lead=entry.moments[0],major=priority(lead)<=3,newMonth=i===0||month(entry.at)!==month(shown[i-1].at);
    return <li key={entry.game.id} className={`archive-entry${major?' archive-featured':''}${lead.kind==='upset'?' archive-upset':''}`}>
      <div className="archive-date">{newMonth&&<h2>{month(entry.at)}</h2>}<time dateTime={entry.at}>{date(entry.at,{month:'short',day:'numeric'})}<span>{date(entry.at,{hour:'numeric',minute:'2-digit'})}</span></time></div>
      <article className="archive-story"><div className="archive-story-label">{major?<Trophy size={14}/>:<Sparkles size={14}/>}<span>{lead.kind==='upset'?'A league first':lead.category==='records'?'Record broken':categories.find(c=>c.id===lead.category)?.label}</span><Link to={`/game/${entry.game.id}`} aria-label={`Open game from ${date(entry.at,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})}`}><ArrowUpRight size={18}/></Link></div>
        <Moment moment={lead} primary/>
        <Match entry={entry}/>
        {entry.moments.length>1&&<ul className="archive-more-moments" role="list">{entry.moments.slice(1).map(m=><li key={`${m.kind}:${m.title}`}><Moment moment={m}/></li>)}</ul>}
      </article>
    </li>;
  })}</ol>}
  {filtered.length>limit&&<button className="archive-load-more" onClick={()=>setLimit(n=>n+24)}>Earlier moments <ArrowDown size={16}/></button>}
 </section>;
}
