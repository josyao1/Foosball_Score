import {usePageState} from '../components/PageHistory';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {ArrowLeft,ArrowRight,ArrowUpRight,BookOpen} from 'lucide-react';
import {useStore} from '../lib/store';
import {useAvailabilityDate} from '../lib/playerAvailability';
import {buildRecordBook,bookValue} from '../lib/recordBook';
import type {BookCandidate,BookFormat,BookRecord} from '../lib/recordBook';
import type {RecordChoice} from '../lib/scorigamiDiscoveries';
import type {Tournament} from '../lib/tournaments';
const NO_TOURNAMENTS:Tournament[]=[];
const NO_CHOICES:RecordChoice[]=[];
import {gameDate} from '../lib/time';
import {gameScore} from '../lib/stats';
import {Dialog} from '../components/Dialog';
import {PlayerJersey} from '../components/PlayerJersey';
import {TableSketch} from '../components/LeagueRecordArt';
import {RecordBookIllustration} from '../components/RecordBookIllustration';
import {recordHolderGroups,recordTieSummary,recordUnits} from '../lib/recordBookPresentation';
import type {Game,Rivalry} from '../lib/types';
import './record-book.css';

const chapters=[
  {id:'matches',title:'Match records',name:'Games for the ages',aside:'Under pressure',ids:['quickest','longest','highest','comeback','matchPoints','leadChanges']},
  {id:'scoring',title:'Scoring',name:'A touch of magic',aside:'Every way to score',ids:['run','triple','rung','dunks','banks','ownGoals','specials']},
  {id:'players',title:'Player weeks',name:'A week to remember',aside:'Putting in the hours',ids:['playerWins','playerGoals','opponents','playerTime','playerGames','streak']},
  {id:'league',title:'League records',name:'The table never rests',aside:'Days that made history',ids:['weekGames','weekGoals','weekTime','dayGames','dayGoals','dayTime','rivalry']},
  {id:'careers',title:'Careers',name:'Career records',aside:'Recently broken',ids:['winRate','pairStreak','partners','upsetStreak']},
];
const pageCount=chapters.length*2;
function Holders({entry,large=false}:{entry:BookCandidate;large?:boolean}){
 return <span className={`book-holder${large?' book-holder-large':''}`}><span className="book-jerseys" aria-hidden="true">{entry.players.map(p=><PlayerJersey key={p.id} name={p.name} decorative/>)}</span><span><b>{entry.label}</b>{entry.context&&<small>{entry.context}</small>}</span></span>;
}
function RecordEntry({record,hero=false,onOpen,games,rivalries,related}:{record:BookRecord;hero?:boolean;onOpen:(id:string)=>void;games:Map<string,Game>;rivalries:Map<string,Rivalry>;related?:BookRecord}){
 const entry=record.featured,groups=recordHolderGroups(record),repeated=record.holders.length>1;
 const people=[...new Map(record.holders.flatMap(e=>e.players).map(p=>[p.id,p])).values()];
 const label=groups.length>1?'Shared record':repeated?'Record matched':'Record holder';
 const period=record.chapter==='league'&&record.id!=='rivalry';
 const date=entry&&!period?gameDate(entry.at):'';
 const caption=record.unit==='rate'?'Minimum 10 decided games'
   :repeated&&entry?`Shown: ${[entry.label,date].filter(Boolean).join(' · ')}`:date;
 return <button type="button" className={`book-record${hero?' book-record-hero':''}`} onClick={()=>onOpen(record.id)} disabled={!entry} aria-haspopup="dialog" aria-label={`${record.title}: ${entry?bookValue(record,entry.value):'no record yet'}`}>
   <span className="book-record-label">{record.title}<ArrowUpRight size={16} aria-hidden="true"/></span>
   <span className="book-record-main"><span><strong className="book-record-value">{entry?bookValue(record,entry.value):'—'}</strong>{entry&&recordUnits[record.id]&&<small className="book-value-unit">{recordUnits[record.id]}</small>}</span>{entry&&record.id==='weekGames'&&<TableSketch/>}{entry&&(record.id==='quickest'||record.id==='longest')&&<RecordBookIllustration record={record} games={games} rivalries={rivalries}/>}</span>
   {entry&&record.id!=='quickest'&&record.id!=='longest'&&<span className="book-record-art"><RecordBookIllustration record={record} games={games} rivalries={rivalries}/></span>}
   {entry?<>
     {repeated?<span className="book-shared"><span className="book-shared-label">{label}</span><span className="book-shared-people"><span className="book-jerseys" aria-hidden="true">{people.slice(0,5).map(p=><PlayerJersey key={p.id} name={p.name} decorative/>)}</span><b>{people.length?`${people.slice(0,3).map(p=>p.name).join(', ')}${people.length>3?` +${people.length-3}`:''}`:'League record'}</b></span><small>{recordTieSummary(record)} <ArrowUpRight size={12}/></small></span>:<Holders entry={entry} large={hero}/>}
     {caption&&<span className="book-record-date">{caption}</span>}
     {related&&<span className="book-related">Also holds: {related.title.toLowerCase()} · {bookValue(related,related.featured!.value)}</span>}
   </>:<span className="book-record-date">{record.id==='winRate'?'Minimum 10 decided games':'Waiting for its first chapter'}</span>}
   {hero&&entry&&record.unit!=='rate'&&<span className="book-record-seal"><span>{label.toUpperCase()}</span><i/>{record.previous!==undefined?<span>Previous best <b>{bookValue(record,record.previous)}</b></span>:<span>First recorded best</span>}</span>}
 </button>;
}

export function RecordBook(){
 const {games,rivalries,record_choices=NO_CHOICES,tournaments=NO_TOURNAMENTS}=useStore(),today=useAvailabilityDate();
 const [format,setFormat]=usePageState<BookFormat>('book-format','all'),[selected,setSelected]=useState<string|null>(null);
 const [params]=useSearchParams();
 const initialChapter=chapters.findIndex(c=>c.id===params.get('chapter'));
 const [page,setPage]=usePageState('book-page',Math.max(0,initialChapter)*2),[spread,setSpread]=useState(()=>typeof window!=='undefined'&&(window.matchMedia?.('(min-width: 900px)').matches??false));
 const [turn,setTurn]=useState<{from:number;to:number;direction:'forward'|'backward'}|null>(null);
 const track=useRef<HTMLDivElement>(null),pageRef=useRef(page),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const records=useMemo(()=>buildRecordBook(games,rivalries,record_choices,format,Date.now(),tournaments),[games,rivalries,record_choices,format,today,tournaments]);
 const byId=new Map(records.map(r=>[r.id,r])),detail=byId.get(selected??'');
 const byGame=useMemo(()=>new Map(games.map(g=>[g.id,g])),[games]),byRivalry=useMemo(()=>new Map(rivalries.map(r=>[r.id,r])),[rivalries]);
 const chapter=Math.floor(page/2),last=pageCount-(spread?2:1);
 const go=(index:number)=>{
   const el=track.current;if(!el||turn)return;
   const target=Math.max(0,Math.min(last,spread?Math.floor(index/2)*2:index));
   if(target===page)return;
   const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
   if(spread&&!reduced)setTurn({from:page,to:target,direction:target>page?'forward':'backward'});
   const leaf=el.children[target] as HTMLElement;
   el.scrollTo({left:leaf.offsetLeft-el.offsetLeft,behavior:spread||reduced?'instant':'smooth'});
   if(spread){pageRef.current=target;setPage(target);}
 };
 useEffect(()=>{
   if(!turn)return;
   // Also finish when the tab is backgrounded and animationend is suppressed.
   const timeout=setTimeout(()=>setTurn(null),750);
   return()=>clearTimeout(timeout);
 },[turn]);
 useEffect(()=>{
   const query=window.matchMedia?.('(min-width: 900px)');if(!query)return;
   const resize=()=>{
     const el=track.current;
     if(!el) return;
     if(timer.current)clearTimeout(timer.current);
     const index=query.matches?Math.floor(pageRef.current/2)*2:pageRef.current;
     pageRef.current=index;
     setPage(index);
     setSpread(query.matches);
     setTurn(null);
     const leaf=el.children[index] as HTMLElement;
     el.scrollTo?.({left:leaf.offsetLeft-el.offsetLeft,behavior:'instant'});
   };
   if(pageRef.current)resize();
   let width=track.current?.clientWidth;
   const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(()=>{
     if(track.current?.clientWidth===width)return;
     width=track.current?.clientWidth;
     resize();
   });
   if(track.current)observer?.observe(track.current);
   query.addEventListener('change',resize);
   return()=>{query.removeEventListener('change',resize);observer?.disconnect();};
 },[]);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 const settled=()=>{
   const el=track.current;if(!el)return;
   const nodes=Array.from(el.children) as HTMLElement[];
   let nearest=0,distance=Infinity;
   nodes.forEach((node,i)=>{if(spread&&i%2)return;const delta=Math.abs(node.offsetLeft-el.offsetLeft-el.scrollLeft);if(delta<distance){distance=delta;nearest=i;}});
   pageRef.current=nearest;setPage(nearest);
 };
 const latest=records.filter(r=>r.featured&&r.previous!==undefined).sort((a,b)=>Date.parse(b.setAt!)-Date.parse(a.setAt!)).slice(0,5);
 const newest=latest[0];
 const leaf=(number:number)=>{
   const i=Math.floor(number/2),half=number%2,c=chapters[i];
   const career=c.id==='careers';
   const ids=career?c.ids.filter(id=>id==='winRate'||(id==='upsetStreak'?format!=='teams':format!=='singles')):half?c.ids.slice(3):c.ids.slice(0,3);
   return <article className={`book-leaf book-leaf-${half===0?'left':'right'}${number===page||spread&&number===page+1?' book-leaf-current':''}`} key={number} role="group" aria-roledescription="slide" aria-label={`Page ${number+1} of ${pageCount}: ${c.title}`}>
    <header className="book-leaf-head"><span>CHAPTER 0{i+1}</span><span>{half?'THE LEDGER':'THE HEADLINE'}</span></header>
    <h2>{half?c.aside:c.name}</h2>
    <div className={`book-entries${half?' book-ledger':''}`}>{career&&half?
     <div className="book-changes">
       {latest.length===0&&<p>New records will appear here once a previous best is beaten.</p>}
       {latest.map(r=>{
         const first=r.holders[0];
         return <button key={r.id} onClick={()=>setSelected(r.id)} aria-haspopup="dialog">
           <span>{r.title} <ArrowUpRight size={14}/></span>
           <Holders entry={{...first,context:gameDate(first.at)}}/>
           <strong>{bookValue(r,first.value)} <small>Previous best <span>{bookValue(r,r.previous!)}</span></small></strong>
         </button>;
       })}
     </div>:ids.map((id,j)=><RecordEntry key={id} record={byId.get(id)!} hero={!half&&j===0} onOpen={setSelected} games={byGame} rivalries={byRivalry} related={id==='longest'&&byId.get('highest')?.featured?.key===byId.get(id)?.featured?.key?byId.get('highest'):undefined}/>)}</div>
    <footer className="book-folio"><span>tabletalk. / {c.title}</span><b>{String(number+1).padStart(2,'0')}</b></footer>
   </article>;
 };
 return <section className="record-book-page">
   <header className="book-heading"><div><h1>Record book<span>.</span></h1></div><label className="book-format"><span>All-time records</span><select aria-label="Record book match format" value={format} onChange={e=>setFormat(e.target.value as BookFormat)}><option value="all">All formats</option><option value="singles">1v1</option><option value="teams">Team games</option></select></label></header>
   <nav className="book-chapters" aria-label="Record book chapters">{chapters.map((c,i)=><button key={c.id} onClick={()=>go(i*2)} aria-current={chapter===i?'page':undefined}><span>0{i+1}</span>{c.title}</button>)}</nav>
   <div className="book-toolbar"><span><BookOpen size={16} aria-hidden="true"/> {chapters[chapter].title}</span><div><button className="icon-button" aria-label="Previous book page" aria-disabled={page===0} onClick={()=>{if(page>0)go(page-(spread?2:1));}}><ArrowLeft size={18}/></button><span aria-live="polite" aria-atomic="true">{spread?`${page+1}–${page+2}`:page+1} / {pageCount}</span><button className="icon-button" aria-label="Next book page" aria-disabled={page>=last} onClick={()=>{if(page<last)go(page+(spread?2:1));}}><ArrowRight size={18}/></button></div></div>
   <div className="book-binding" role="region" aria-roledescription="carousel" aria-label="League record book">
    <div className="book-track" ref={track} onScroll={()=>{if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(settled,100);}}>
     {Array.from({length:pageCount},(_,i)=>leaf(i))}
    </div>
    {turn&&spread&&<div className={`book-turn-layer book-turn-${turn.direction}`} aria-hidden="true" inert>
      <div className="book-turn-stationary">{leaf(turn.direction==='forward'?turn.from:turn.from+1)}</div>
      <div className="book-turn-sheet" onAnimationEnd={e=>{if(e.target===e.currentTarget)setTurn(null);}}>
        <div className="book-turn-face book-turn-front">{leaf(turn.direction==='forward'?turn.from+1:turn.from)}</div>
        <div className="book-turn-face book-turn-back">{leaf(turn.direction==='forward'?turn.to:turn.to+1)}</div>
      </div>
    </div>}
   </div>
   {newest&&<button className="book-latest" onClick={()=>setSelected(newest.id)} aria-haspopup="dialog"><span className="book-eyebrow">Latest record set</span><span><b>{newest.title}</b> · {bookValue(newest,newest.featured!.value)} · {newest.holders[0].label}</span><span>{gameDate(newest.setAt!)} <ArrowUpRight size={16}/></span></button>}
   <div className="book-bottom"><Link to="/league-stats#scorelines">Explore Scorigami in League stats <ArrowUpRight size={15}/></Link><span>Weekly records · Monday–Sunday, Pacific</span></div>
   {detail&&<Dialog title={detail.title} onClose={()=>setSelected(null)} closeOnBackdrop className="book-detail">
     <p className="book-detail-rule">{detail.explanation}</p>
     <div className="book-detail-summary"><strong>{detail.featured?bookValue(detail,detail.featured.value):'—'}</strong><span>{recordTieSummary(detail)}{detail.unit!=='rate'&&detail.setAt&&<small>First set {gameDate(detail.setAt)}</small>}{detail.unit!=='rate'&&detail.holders.length>1&&<small>Last matched {gameDate(detail.holders.at(-1)!.at)}</small>}</span></div>
     {detail.previous!==undefined&&<p className="book-detail-prior">Previous best <b>{bookValue(detail,detail.previous)}</b></p>}
     <RecordEvidence key={detail.id+format} record={detail} games={games} rivalries={rivalries}/>
   </Dialog>}
 </section>;
}

function RecordEvidence({record,games,rivalries}:{record:BookRecord;games:ReturnType<typeof useStore>['games'];rivalries:ReturnType<typeof useStore>['rivalries']}){
 const [limit,setLimit]=useState(5),[holderLimit,setHolderLimit]=useState(5);
 const byGame=new Map(games.map(g=>[g.id,g])),byRivalry=new Map(rivalries.map(r=>[r.id,r]));
 const groups=recordHolderGroups(record),challengers=record.candidates.filter(c=>c.value!==record.featured?.value);
 const evidence=(entry:BookCandidate)=><div className="book-source-games" key={entry.key}><small>{entry.context&&`${entry.context} · `}{gameDate(entry.at)} · {entry.gameIds.length} supporting {entry.gameIds.length===1?'game':'games'}</small>{entry.gameIds.map(id=>{
   const g=byGame.get(id);if(!g)return null;const r=byRivalry.get(g.rivalry_id),s=gameScore(g);
   return <Link key={id} to={`/game/${id}`}><span>{r?.player_a} vs {r?.player_b}<small>{gameDate(g.ended_at!)}</small></span><b>{s.a}–{s.b}</b><ArrowUpRight size={14}/></Link>;
 })}</div>;
 return <div className="book-evidence"><h3>{groups.length>1?'Joint record holders':'Record holder'}</h3>{groups.slice(0,holderLimit).map(group=><details key={group.key} className="book-holder-group">
  <summary><Holders entry={{...group.entry,context:undefined}}/><span className="book-performance-count">{group.performances.length} {group.performances.length===1?'performance':'performances'}</span></summary>
  {group.performances.map(evidence)}
 </details>)}{groups.length>holderLimit&&<button className="text-button" onClick={()=>setHolderLimit(n=>n+10)}>View all record holders ({groups.length}) <ArrowRight size={14}/></button>}
 {challengers.length>0&&<><h3>Closest challengers</h3>{challengers.slice(0,limit).map(entry=><details key={entry.key}>
  <summary><Holders entry={entry}/><strong>{bookValue(record,entry.value)}</strong></summary>{evidence(entry)}
 </details>)}{challengers.length>limit&&<button className="text-button" onClick={()=>setLimit(n=>n+10)}>Show more challengers <ArrowRight size={14}/></button>}</>}
 </div>;
}
