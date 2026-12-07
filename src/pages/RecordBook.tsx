import {useEffect,useMemo,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowLeft,ArrowRight,ArrowUpRight,BookOpen} from 'lucide-react';
import {useStore} from '../lib/store';
import {useAvailabilityDate} from '../lib/playerAvailability';
import {buildRecordBook,bookValue} from '../lib/recordBook';
import type {BookCandidate,BookFormat,BookRecord} from '../lib/recordBook';
import type {RecordChoice} from '../lib/scorigamiDiscoveries';
const NO_CHOICES:RecordChoice[]=[];
import {gameDate} from '../lib/time';
import {score} from '../lib/stats';
import {Dialog} from '../components/Dialog';
import {PlayerJersey} from '../components/PlayerJersey';
import {GoalBall} from '../components/GoalBall';
import './record-book.css';

const chapters=[
  {id:'matches',title:'Match records',name:'Games for the ages',aside:'Under pressure',ids:['quickest','longest','highest','comeback','matchPoints','leadChanges']},
  {id:'scoring',title:'Scoring',name:'A touch of magic',aside:'Every way to score',ids:['run','triple','rung','dunks','banks','ownGoals','specials']},
  {id:'players',title:'Player weeks',name:'A week to remember',aside:'Putting in the hours',ids:['playerWins','playerGoals','opponents','playerTime','playerGames','streak']},
  {id:'league',title:'League records',name:'The table never rests',aside:'Days that made history',ids:['weekGames','weekGoals','weekTime','dayGames','dayGoals','dayTime','rivalry']},
];
function Holders({entry,large=false}:{entry:BookCandidate;large?:boolean}){
 return <span className={`book-holder${large?' book-holder-large':''}`}><span className="book-jerseys" aria-hidden="true">{entry.players.map(p=><PlayerJersey key={p.id} name={p.name} decorative/>)}</span><span><b>{entry.label}</b>{entry.context&&<small>{entry.context}</small>}</span></span>;
}
function Illustration({id,value}:{id:string;value:number}){
 if(id==='quickest')return <svg viewBox="0 0 180 180" className="book-stopwatch" aria-hidden="true"><circle cx="90" cy="100" r="62"/><circle cx="90" cy="100" r="52" strokeDasharray="1 12.6"/><path d="M90 38V22M78 22h24M138 45l10-10"/><path className="book-watch-hand" d="M90 100L120 64M90 100l-15 18"/><circle cx="90" cy="100" r="4"/><text x="90" y="137" textAnchor="middle">TABLETALK</text></svg>;
 if(id==='run')return <span className="book-ball-trail" aria-hidden="true">{Array.from({length:Math.min(value,12)},(_,i)=><span key={i} style={{transform:`rotate(${i%2?14:-10}deg)`}}><GoalBall flags={[]} size={28}/></span>)}{value>12&&<small>+{value-12}</small>}</span>;
 return <span className="book-tally" aria-hidden="true">{Array.from({length:Math.ceil(Math.min(value,25)/5)},(_,i)=>{const n=Math.min(5,value-i*5);return <svg key={i} viewBox="0 0 72 66">{Array.from({length:Math.min(4,n)},(_,j)=><path key={j} d={`M${12+j*13} 10v45`}/>)}{n===5&&<path d="M3 48L61 16"/>}</svg>;})}{value>25&&<small>+{value-25}</small>}</span>;
}
function RecordEntry({record,hero=false,onOpen}:{record:BookRecord;hero?:boolean;onOpen:(id:string)=>void}){
 const entry=record.featured;
 return <button type="button" className={`book-record${hero?' book-record-hero':''}`} onClick={()=>onOpen(record.id)} disabled={!entry} aria-haspopup="dialog" aria-label={`${record.title}: ${entry?bookValue(record,entry.value):'no record yet'}`}>
   <span className="book-record-label">{record.title}<ArrowUpRight size={16} aria-hidden="true"/></span>
   <span className="book-record-main"><strong className="book-record-value">{entry?bookValue(record,entry.value):'—'}</strong>{hero&&<Illustration id={record.id} value={entry?.value??0}/>}</span>
   {entry?<><Holders entry={entry} large={hero}/><span className="book-record-date">{gameDate(entry.at)}{record.holders.length>1&&` · ${record.holders.length} tied entries`}</span></>:<span className="book-record-date">Waiting for its first chapter</span>}
   {hero&&entry&&<span className="book-record-seal"><span>RECORD HOLDER</span><i/>{record.previous!==undefined?<span>Previous best <b>{bookValue(record,record.previous)}</b></span>:<span>First recorded best</span>}</span>}
 </button>;
}

export function RecordBook(){
 const {games,rivalries,record_choices=NO_CHOICES}=useStore(),today=useAvailabilityDate();
 const [format,setFormat]=useState<BookFormat>('all'),[selected,setSelected]=useState<string|null>(null);
 const [page,setPage]=useState(0),[spread,setSpread]=useState(()=>typeof window!=='undefined'&&(window.matchMedia?.('(min-width: 900px)').matches??false));
 const [turn,setTurn]=useState<{from:number;to:number;direction:'forward'|'backward'}|null>(null);
 const track=useRef<HTMLDivElement>(null),pageRef=useRef(0),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const records=useMemo(()=>buildRecordBook(games,rivalries,record_choices,format,Date.now()),[games,rivalries,record_choices,format,today]);
 const byId=new Map(records.map(r=>[r.id,r])),detail=byId.get(selected??'');
 const chapter=Math.floor(page/2),last=spread?6:7;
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
     setSpread(query.matches);
     setTurn(null);
     const index=query.matches?Math.floor(pageRef.current/2)*2:pageRef.current;
     requestAnimationFrame(()=>{
       const el=track.current,leaf=el?.children[index] as HTMLElement|undefined;
       if(el&&leaf)el.scrollTo({left:leaf.offsetLeft-el.offsetLeft,behavior:'instant'});
     });
   };
   query.addEventListener('change',resize);return()=>query.removeEventListener('change',resize);
 },[]);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 const settled=()=>{
   const el=track.current;if(!el)return;
   const nodes=Array.from(el.children) as HTMLElement[];
   let nearest=0,distance=Infinity;
   nodes.forEach((node,i)=>{if(spread&&i%2)return;const delta=Math.abs(node.offsetLeft-el.offsetLeft-el.scrollLeft);if(delta<distance){distance=delta;nearest=i;}});
   pageRef.current=nearest;setPage(nearest);
 };
 const newest=records.filter(r=>r.featured&&r.previous!==undefined).sort((a,b)=>Date.parse(b.setAt!)-Date.parse(a.setAt!))[0];
 const leaf=(number:number)=>{
   const i=Math.floor(number/2),half=number%2,c=chapters[i],ids=half?c.ids.slice(3):c.ids.slice(0,3);
   return <article className={`book-leaf book-leaf-${half===0?'left':'right'}${number===page||spread&&number===page+1?' book-leaf-current':''}`} key={number} role="group" aria-roledescription="slide" aria-label={`Page ${number+1} of 8: ${c.title}`}>
    <header className="book-leaf-head"><span>CHAPTER 0{i+1}</span><span>{half?'THE LEDGER':'THE HEADLINE'}</span></header>
    <h2>{half?c.aside:c.name}</h2>
    <div className={`book-entries${half?' book-ledger':''}`}>{ids.map((id,j)=><RecordEntry key={id} record={byId.get(id)!} hero={!half&&j===0} onOpen={setSelected}/>)}</div>
    <footer className="book-folio"><span>tabletalk. / {c.title}</span><b>{String(number+1).padStart(2,'0')}</b></footer>
   </article>;
 };
 return <section className="record-book-page">
   <header className="book-heading"><div><span className="book-eyebrow">The tabletalk archives</span><h1>Record book<span>.</span></h1></div><label className="book-format"><span>All-time records</span><select aria-label="Record book match format" value={format} onChange={e=>setFormat(e.target.value as BookFormat)}><option value="all">All formats</option><option value="singles">1v1</option><option value="teams">Team games</option></select></label></header>
   <nav className="book-chapters" aria-label="Record book chapters">{chapters.map((c,i)=><button key={c.id} onClick={()=>go(i*2)} aria-current={chapter===i?'page':undefined}><span>0{i+1}</span>{c.title}</button>)}</nav>
   <div className="book-toolbar"><span><BookOpen size={16} aria-hidden="true"/> {chapters[chapter].title}</span><div><button className="icon-button" aria-label="Previous book page" aria-disabled={page===0} onClick={()=>{if(page>0)go(page-(spread?2:1));}}><ArrowLeft size={18}/></button><span aria-live="polite" aria-atomic="true">{spread?`${page+1}–${page+2}`:page+1} / 8</span><button className="icon-button" aria-label="Next book page" aria-disabled={page>=last} onClick={()=>{if(page<last)go(page+(spread?2:1));}}><ArrowRight size={18}/></button></div></div>
   <div className="book-binding" role="region" aria-roledescription="carousel" aria-label="League record book">
    <div className="book-track" ref={track} onScroll={()=>{if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(settled,100);}}>
     {Array.from({length:8},(_,i)=>leaf(i))}
    </div>
    {turn&&spread&&<div className={`book-turn-layer book-turn-${turn.direction}`} aria-hidden="true" inert>
      <div className="book-turn-stationary">{leaf(turn.direction==='forward'?turn.from:turn.from+1)}</div>
      <div className="book-turn-sheet" onAnimationEnd={e=>{if(e.target===e.currentTarget)setTurn(null);}}>
        <div className="book-turn-face book-turn-front">{leaf(turn.direction==='forward'?turn.from+1:turn.from)}</div>
        <div className="book-turn-face book-turn-back">{leaf(turn.direction==='forward'?turn.to:turn.to+1)}</div>
      </div>
    </div>}
   </div>
   {newest&&<button className="book-latest" onClick={()=>setSelected(newest.id)} aria-haspopup="dialog"><span className="book-eyebrow">Latest record set</span><span><b>{newest.title}</b> · {bookValue(newest,newest.featured!.value)} · {newest.featured!.label}</span><span>{gameDate(newest.setAt!)} <ArrowUpRight size={16}/></span></button>}
   <div className="book-bottom"><Link to="/league-stats#scorelines">Explore Scorigami in League stats <ArrowUpRight size={15}/></Link><span>Weekly records · Monday–Sunday, Pacific</span></div>
   {detail&&<Dialog title={detail.title} onClose={()=>setSelected(null)} closeOnBackdrop className="book-detail">
     <p className="book-detail-rule">{detail.explanation}</p>
     <div className="book-detail-summary"><strong>{detail.featured?bookValue(detail,detail.featured.value):'—'}</strong><span>{detail.holders.length===1?'One record holder':`${detail.holders.length} tied entries`}{detail.setAt&&<small>Standing since {gameDate(detail.setAt)}</small>}</span></div>
     {detail.previous!==undefined&&<p className="book-detail-prior">Previous best <b>{bookValue(detail,detail.previous)}</b></p>}
     <RecordEvidence key={detail.id+format} record={detail} games={games} rivalries={rivalries}/>
   </Dialog>}
 </section>;
}

function RecordEvidence({record,games,rivalries}:{record:BookRecord;games:ReturnType<typeof useStore>['games'];rivalries:ReturnType<typeof useStore>['rivalries']}){
 const [limit,setLimit]=useState(6),byGame=new Map(games.map(g=>[g.id,g])),byRivalry=new Map(rivalries.map(r=>[r.id,r]));
 return <div className="book-evidence"><h3>Holders & contenders</h3>{record.candidates.slice(0,limit).map((entry,i)=><details key={entry.key}>
  <summary><span className="book-place">{entry.value===record.featured?.value?'01':String(record.candidates.findIndex(c=>c.value===entry.value)+1).padStart(2,'0')}</span><Holders entry={entry}/><strong>{bookValue(record,entry.value)}</strong></summary>
  <div className="book-source-games"><small>{gameDate(entry.at)} · {entry.gameIds.length} supporting {entry.gameIds.length===1?'game':'games'}{i===0&&record.holders.length>1?' · tied record':''}</small>{entry.gameIds.map(id=>{
   const g=byGame.get(id);if(!g)return null;const r=byRivalry.get(g.rivalry_id),s=score(g.goals);
   return <Link key={id} to={`/game/${id}`}><span>{r?.player_a} vs {r?.player_b}<small>{gameDate(g.ended_at!)}</small></span><b>{s.a}–{s.b}</b><ArrowUpRight size={14}/></Link>;
  })}</div>
 </details>)}{record.candidates.length>limit&&<button className="text-button" onClick={()=>setLimit(n=>n+10)}>Show more contenders <ArrowRight size={14}/></button>}</div>;
}
