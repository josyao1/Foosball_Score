import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Crown, RotateCcw } from 'lucide-react';
import { PlayerAppearanceContext } from '../lib/PlayerAppearanceContext';
import { PlayerJersey } from '../components/PlayerJersey';
import { withLeagueAccess } from '../components/LeagueAccess';
import { playerAppearance } from '../lib/playerAppearance';
import { dateFormatter } from '../lib/time';
import { SEASON_ONE_START } from '../lib/seasons';
import { useTabPosition } from '../lib/useTabPosition';
import { CrownPage, labels } from './Crown';
import { Chapter } from './Chapters';
import { Curtains, Opening } from './Opening';
import { reviewingFromBacklog, wrappedBacklog } from './backlogPreview';
import type { Review, CrownId } from './season';
import './wrapped.css';

const stamp=dateFormatter({month:'short',day:'numeric',year:'numeric'});
function read(data:Review,preview:boolean){
  const length=data.stories[0].chapters.length;
  const params=new URLSearchParams(location.search);
  const choice=params.get('crown');
  const crown:CrownId=choice==='d1'||choice==='d2'?choice:'league';
  const player=preview&&!params.has('id') ? params.get('player')||'josh' : data.players.find(p=>p.id===params.get('id'))?.name??'';
  return {player,chapter:Math.min(length-1,Math.max(0,(Number(params.get('chapter'))|0)-1)),
    crown,page:preview && (location.pathname==='/the-crown.html'||choice)?'crown':'wrapped'};
}
function Book({data,preview,backlog}:{data:Review;preview:boolean;backlog:boolean}){
  const [route,setRoute]=useState(()=>read(data,preview));
  const {chapter,crown,page}=route, isCrown=preview && page==='crown';
  const stories=data.stories;
  const s=stories.find(x=>x.player===route.player)??stories[0];
  const chapters=s.chapters;
  const start=useRef<[number,number]|null>(null);
  const {page:pageRef,holdPosition}=useTabPosition();
  const accent=playerAppearance(data.players.find(p=>p.name===s.player)??{name:s.player}).color;
  function change(values:Partial<typeof route>,jump=false){
    if(!preview && values.page==='crown')return;
    const state={...route,...values};
    const url=new URL(preview && !backlog && state.page==='crown'?'/the-crown.html':'/wrapped.html',location.href);
    if(preview&&!backlog){
      url.searchParams.set('player',state.player);
      if(new URLSearchParams(location.search).has('yearbook'))url.searchParams.set('yearbook','');
    }
    else {
      const person=data.players.find(p=>p.name===state.player);
      if(!person)return;
      url.searchParams.set('id',person.id);
      if(backlog){
        url.searchParams.set('from','backlog');
        if(import.meta.env.DEV&&new URLSearchParams(location.search).has('snapshot'))url.searchParams.set('snapshot','');
      }
    }
    url.searchParams.set('chapter',String(state.chapter+1));
    if(state.page==='crown')url.searchParams.set('crown',state.crown);
    if(jump||state.page!==route.page)history.pushState(null,'',url);
    else history.replaceState(null,'',url);
    if(jump)window.scrollTo(0,0);
    else holdPosition();
    setRoute(state);
  }
  function step(diff:number){change({chapter:Math.max(0,Math.min(chapter+diff,chapters.length-1))});}
  function player(diff:number){change({player:stories[(stories.indexOf(s)+diff+stories.length)%stories.length].player});}
  useEffect(()=>{
    document.title=(isCrown?'The Crown':s.player+' · Season 0 Wrapped')+' · Table Talk';
    const pop=()=>setRoute(read(data,preview));
    const key=(e:KeyboardEvent)=>{
      if(isCrown||e.altKey||e.ctrlKey||e.metaKey||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return;
      if(e.key==='ArrowLeft'||e.key==='ArrowRight')step(e.key==='ArrowLeft'?-1:1);
    };
    window.addEventListener('popstate',pop);window.addEventListener('keydown',key);
    return ()=>{window.removeEventListener('popstate',pop);window.removeEventListener('keydown',key);};
  });
  return <main ref={pageRef} className="season" style={{'--accent':accent} as CSSProperties}>
    <header className="mast">
      {backlog?<a className="return-profile" href={wrappedBacklog}><ArrowLeft size={15}/> Backlog</a>:preview?<a className="return-profile" href="/?wrappedPreview=1&banner=selected"><ArrowLeft size={15}/> Home</a>:<a href="/" className="return-profile"><ArrowLeft size={15}/> Home</a>}
      {preview && <nav aria-label="Season 0"><button aria-current={!isCrown?'page':undefined} onClick={()=>change({page:'wrapped'})}>Wrapped</button>
        <button aria-current={isCrown?'page':undefined} onClick={()=>change({page:'crown'})}><Crown size={17}/> The Crown</button>
      </nav>}
    </header>
    {isCrown?<CrownPage data={data} crown={crown} change={c=>change({crown:c})}/>:<>
      <section className="headline">
        <h1>Season <span className="season-zero">0</span> Wrapped</h1>
        {preview && <div className="player">
          <button aria-label="Previous player" onClick={()=>player(-1)}><ChevronLeft/></button>
          <label><PlayerJersey name={s.player} decorative/>
            <select aria-label="Preview player" value={s.player} onChange={e=>change({player:e.currentTarget.value})}>
              {stories.map(x=><option key={x.player} value={x.player}>{x.player} · {labels[x.division]}</option>)}
            </select>
          </label>
          <button aria-label="Next player" onClick={()=>player(1)}><ChevronRight/></button>
        </div>}
      </section>
      <nav className="chapters" aria-label="Chapters">{chapters.map((title,i)=>
        <button key={i} aria-label={title} aria-current={i===chapter?'step':undefined} onClick={()=>change({chapter:i})}><span>{title}</span></button>)}</nav>
      <article className="ticket" onTouchStart={e=>{
        start.current=(e.target as Element).closest('button,a,input')||e.touches.length!==1?null:[e.touches[0].clientX,e.touches[0].clientY];
      }} onTouchEnd={e=>{
        if(!start.current)return;
        const dx=e.changedTouches[0].clientX-start.current[0],dy=e.changedTouches[0].clientY-start.current[1];
        if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*2)step(dx<0?1:-1);
        start.current=null;
      }}>
        <div className="byline"><span><PlayerJersey name={s.player} decorative/>{s.player} <i>·</i> {s.games} games</span>
          <span aria-live="polite">{chapters[chapter]} <i>·</i> {chapter+1} / {chapters.length}</span></div>
        <div key={s.player+chapter} className="appear">
          <Chapter s={s} data={data} chapter={chapter} openCrown={c=>change({page:'crown',crown:c},true)}/>
        </div>
      </article>
      <nav className="turn" aria-label="Turn page">
        {!chapter && !preview ? <a href="/" className="return-profile"><ArrowLeft size={17}/> Back to Home</a> :
          <button onClick={()=>step(-1)} disabled={!chapter}><ArrowLeft size={17}/> Back</button>}
        <button onClick={()=>change({chapter:(chapter+1)%chapters.length})}>{chapter===chapters.length-1?<><RotateCcw size={16}/> Start over</>:<>{chapters[chapter+1]}<ArrowRight size={17}/></>}</button>
      </nav>
    </>}
    <footer className="edition">Season 0{preview?' preview':''} · Through {stamp(data.asOf)} · {data.count} games</footer>
  </main>;
}
const root=createRoot(document.getElementById('root')!);
async function openBook(){
  const params=new URLSearchParams(location.search);
  const backlog=reviewingFromBacklog(params);
  const local=import.meta.env.DEV && (backlog?params.has('snapshot'):!params.has('id')&&params.get('from')!=='backlog');
  const preview=local||backlog;
  if(import.meta.env.DEV && preview && params.has('yearbook'))await import('./yearbook-preview.css');
  const league=params.has('league');
  if(!preview && Date.now()<SEASON_ONE_START){
    root.render(<p className="edition">{league?'League Wrapped':'Season 0 Wrapped'} opens {stamp(SEASON_ONE_START)}. {league?<a href="/league-stats">League stats</a>:<a href="/">Home</a>}</p>);
    return;
  }
  if(!league && !preview && params.has('crown')){
    params.delete('crown');
    history.replaceState(null,'','/wrapped.html?'+params);
  }
  const intro=league||!preview||(!params.has('crown')&&location.pathname!=='/the-crown.html');
  root.render(intro?<Curtains/>:<p className="edition">Opening the season book…</p>);
  if(league){
    const {LeagueBook}=await import('./LeagueBook');
    const data=local
      ? await fetch('/league-data.json').then(r=>r.json())
      : await (await import('./release')).releasedLeagueReview();
    document.title='League Wrapped · Season 0 · Table Talk';
    const book=<LeagueBook data={data} preview={preview} backlog={backlog} fromStats={params.get('from')==='stats'}/>;
    root.render(<PlayerAppearanceContext.Provider value={data.players}>
      {data.count?<Opening>{book}</Opening>:book}
    </PlayerAppearanceContext.Provider>);
    return;
  }
  const data:Review=local
    ? await fetch('/wrapped-data.json').then(r=>r.json())
    : await (await import('./release')).releasedReview();
  const selected=data.players?.find(p=>p.id===params.get('id'));
  if(!data.stories?.length || ((!local||backlog) && !data.stories.some(s=>s.player===selected?.name))){
    root.render(<p className="edition">No Season 0 recap for this player. {backlog?<a href={wrappedBacklog}>Backlog</a>:<a href="/">Home</a>}</p>);
    return;
  }
  const book=<Book data={data} preview={preview} backlog={backlog}/>;
  const route=read(data,preview);
  const story=data.stories.find(s=>s.player===route.player)??data.stories[0];
  document.title=story.player+' · Season 0 Wrapped · Table Talk';
  root.render(<PlayerAppearanceContext.Provider value={data.players}>
    {intro?<Opening player={story.player} home={!preview}>{book}</Opening>:book}
  </PlayerAppearanceContext.Provider>);
}
withLeagueAccess(root, () => openBook().catch(()=>{
  const params=new URLSearchParams(location.search);
  const backlog=reviewingFromBacklog(params);
  root.render(<p className="edition">Season data unavailable. <button onClick={()=>location.reload()}>Retry</button> {backlog?<a href={wrappedBacklog}>Backlog</a>:params.has('league')?<a href="/profile">My profile</a>:<a href="/">Home</a>}</p>);
}));
