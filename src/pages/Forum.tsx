import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {ArrowLeft,ArrowUpRight,Check,ChevronDown,ChevronRight,CornerDownRight,Film,MessageCircle,MessagesSquare,Pin,Plus,Search,Smile,SmilePlus,X} from 'lucide-react';
import {Discussion,Text} from '../components/ForumDiscussion';
import {PinOrder} from '../components/PinOrder';
import {ForumComposer} from '../components/ForumComposer';
import {PostReactions} from '../components/PostReactions';
import {gameHistory} from '../components/RecentGames';
import {PlayerJersey} from '../components/PlayerJersey';
import {Dialog,ConfirmDialog} from '../components/Dialog';
import {usePageState} from '../components/PageHistory';
import {canSelectProfile,selectedPlayer,useProfile} from '../lib/profile';
import {useStore} from '../lib/store';
import {forumRepository,type Thread,type Draft,type Post} from '../lib/forum';
import {dateFormatter,shortTime,gameDate} from '../lib/time';
import {gameScore} from '../lib/stats';
import {activity,by,orders,type Item,type Order} from '../lib/forumActivity';
import {unreadIds} from '../lib/forumUnread';
import './forum-board.css';

const shortDate=dateFormatter({month:'short',day:'numeric'});
const stamp=(v:string)=>gameDate(v)===gameDate(Date.now())?shortTime(v):shortDate(v);
const title=(t:Thread)=>t.removed?'Post deleted':t.title||t.body.split('\n')[0]||'Untitled post';
const pageSize=15;

export function Forum(){
  const [params]=useSearchParams();
  const postId=params.get('post')??undefined;
  return <Feed key={postId??'feed'} postId={postId}/>;
}

export function DivisionBoard(){
  return <Feed divisions/>;
}

function Feed({postId,divisions=false}:{postId?:string;divisions?:boolean}){
  const {players,games,rivalries,cloud}=useStore();
  const roster=useMemo(()=>(players??[]).filter(canSelectProfile).sort((a,b)=>a.name.localeCompare(b.name)),[players]);
  const viewer=selectedPlayer(roster,useProfile());
  const actor=viewer?.id;
  const localModerator=cloud?undefined:(selectedPlayer(roster,'josh')??selectedPlayer(roster,'joshua'))?.id;
  const repo=useMemo(()=>forumRepository(cloud,localModerator),[cloud,localModerator]);
  const matches=useMemo(()=>gameHistory(games??[],rivalries??[],new Map()),[games,rivalries]);
  const direct=postId!==undefined;
  const [focus,setFocus]=useState(postId);
  const [threads,setThreads]=useState<Thread[]>();
  const [detail,setDetail]=useState<Thread>();
  const [newReplies,setNewReplies]=useState<string[]>([]);
  const firstNew=useRef<HTMLSpanElement>(null);
  const [search,setSearch]=usePageState('searchForum',false);
  const [query,setQuery]=usePageState('forumQuery','');
  const [limit,setLimit]=usePageState('forumLimit',pageSize);
  const [writing,setWriting]=useState(false),[showPins,setPins]=useState(false);
  const [order,sort]=usePageState<Order|undefined>('forumOrder',undefined);
  const [remove,askRemove]=useState<Post>();
  const [picker,setPicker]=useState('');
  const [unseen,setUnseen]=useState(new Set<string>());
  const [failed,setFailed]=useState(false);
  const [syncError,setSyncError]=useState(false);
  const request=useRef(0), readRequest=useRef(0);
  const q=query.toLowerCase().trim();
  const grouped=!order&&!q;
  const refreshReads=useCallback(async(rows:Thread[],mark:Thread[]=[])=>{
    const serial=++readRequest.current;
    try{
      const next=await unreadIds(cloud,actor,rows,mark);
      if(serial===readRequest.current){setUnseen(next);setSyncError(false);return true}
    }catch{if(serial===readRequest.current)setSyncError(true)}
  },[cloud,actor]);
  const lastOpened=useRef('');
  const load=useCallback(async()=>{
    const n=++request.current;
    try{
      const [board,full]=await Promise.all([
        direct?[]:repo.board(!divisions&&search),
        focus!==undefined?repo.load(1,undefined,focus,[focus]):[]
      ]);
      if(n!==request.current)return;
      const rows=divisions?board.filter(t=>t.topic==='Divisions'):board;
      const t=full[0];
      const boundary=t && actor+'|'+t.id+'|'+(t.replies.at(-1)?.id??t.id);
      const opening=t && !document.hidden && lastOpened.current!==boundary;
      if(focus!==undefined&&!t&&!direct)setFocus(undefined);
      setDetail(t);setFailed(false);
      const synced=await refreshReads(direct?full:rows,opening?[t]:[]);
      if(n!==request.current)return;
      if(opening&&synced&&boundary)lastOpened.current=boundary;
      setThreads(rows);
    }catch{if(n===request.current)setFailed(true)}
  },[repo,search,direct,focus,actor,refreshReads,divisions]);
  useEffect(()=>{
    void load();
    const refresh=()=>{if(!document.hidden)void load()};
    const storage=(e:StorageEvent)=>{if(e.key?.startsWith(repo.key))refresh()};
    const timer=cloud?window.setInterval(refresh,30000):undefined;
    window.addEventListener('storage',storage);
    window.addEventListener('online',refresh);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{
      request.current++;readRequest.current++;clearInterval(timer);
      window.removeEventListener('storage',storage);
      window.removeEventListener('online',refresh);
      document.removeEventListener('visibilitychange',refresh);
    };
  },[load,repo,cloud]);
  useEffect(()=>{askRemove(undefined);setPicker('');setNewReplies([]);setUnseen(new Set())},[actor]);

  const items=useMemo(()=>(threads??[]).map(t=>activity(t,actor,unseen)),[threads,actor,unseen]);
  const pins=items.filter(i=>i.t.pinnedAt&&!i.t.removed);
  const current=detail?.id===focus?detail:undefined;
  const name=(id:string)=>roster.find(p=>p.id===id)?.name??'Player';
  const sorted=items.filter(({t})=>!q||[t.topic,t.title,t.body,name(t.authorId),...t.replies.flatMap(p=>[p.body,name(p.authorId)])].join(' ').toLowerCase().includes(q)).sort(by(order??'Activity'));
  const unread=items.filter(i=>i.fresh||i.updates);
  const results=sorted.length+(sorted.length===1?' result':' results');
  async function send(d:Draft){
    await repo.post(d);
    if(!divisions&&!d.threadId&&!d.revision){sort('Newest');setQuery('');setSearch(false);setLimit(pageSize)}
    await load();
  }
  function open(i:Item){
    setNewReplies(i.newReplies);
    setFocus(i.t.id);
    if(!cloud)setDetail(i.t);
  }
  function close(){
    setFocus(undefined);setDetail(undefined);lastOpened.current='';
  }
  const marked=current?.replies.filter(r=>newReplies.includes(r.id))??[];
  const manage=viewer&&viewer.id===pins[0]?.t.moderatorId&&<PinOrder key={viewer.id} pins={pins.map(i=>i.t)}
    save={async(a,b)=>{try{await repo.reorderPins(viewer.id,a,b)}finally{await load()}}}/>;
  const kit=(id:string)=><PlayerJersey name={name(id)} decorative/>;
  const tag=(i:Item)=><span className="fr-topic" data-cat={i.t.topic}>{i.t.topic}</span>;
  const badge=(i:Item)=>i.fresh||i.updates?<span className="fr-new">{i.fresh?'New post':i.updates===1?'1 new reply':i.updates+' new replies'}</span>:null;
  const headline=(i:Item)=><span className="fr-title"><Text preview players={roster} body={title(i.t)} limit={300}/></span>;
  const copy=(s:string)=><Text preview players={roster} body={s.replace(/\s+/g,' ').trim()} limit={180}/>;
  const meta=(i:Item)=><span className="fr-meta">{kit(i.t.authorId)}<b>{name(i.t.authorId)}</b>
    <time title={new Date(i.t.createdAt).toLocaleString()}>{stamp(i.t.createdAt)}</time>
    {tag(i)}{i.t.pinnedAt&&<Pin aria-label="Pinned" size={13} fill="currentColor"/>}
    {grouped&&i.fresh?null:badge(i)}
  </span>;
  function game(i:Item){
    const match=matches.find(m=>m.game.id===i.t.gameId);
    if(!match)return i.t.clip||i.t.hasClip?<span className="fr-game"><Film size={14}/>Video clip</span>:null;
    const {a,b}=gameScore(match.game);
    return <span className="fr-game"><Film size={14}/>{match.rivalry.player_a} <b>{a}–{b}</b> {match.rivalry.player_b}<ArrowUpRight size={13}/></span>;
  }
  function reply(i:Item){
    const preview=i.last;
    return !!i.Replies&&<span className="fr-reply">{<CornerDownRight size={14}/>}<b>{name(preview.authorId)}</b>
      <span>{copy(preview.body)}</span><time>{stamp(preview.createdAt)}</time></span>;
  }
  function compact(i:Item,rank?:number,metric?:'Replies'|'Reactions'){
    return <button className="fr-short" key={i.t.id} onClick={()=>open(i)}>
      {rank?<strong>{rank}</strong>:kit(i.t.authorId)}<span>{headline(i)}{!rank&&badge(i)}</span>
      {metric?<span className="fr-count">{metric==='Replies'?<MessageCircle size={15}/>:<Smile size={15}/>}{i[metric]}</span>:<ChevronRight size={14}/>}</button>;
  }
  const pinList=!!pins.length&&<section className="fr-pins">
    <div className="fr-sub"><button onClick={()=>setPins(!showPins)} aria-expanded={showPins}><Pin size={16} fill="currentColor"/>Pinned <small>{pins.length}</small><ChevronDown size={15}/></button>{showPins&&manage}</div>
    {showPins&&pins.map(i=>compact(i))}
  </section>;
  const info=!!pins.length&&<section className="fr-pins fr-board">
    <div className="fr-sub"><h3><Pin size={15} fill="currentColor"/>Pinned</h3>{manage}</div>
    {pins.map(i=>compact(i))}
  </section>;
  const picks=(type:'Reactions'|'Replies')=>items.filter(i=>i[type]>0).sort(by(type)).slice(0,3);
  const leaders=(type:'Reactions'|'Replies')=><section className="fr-leaders">
    <h3>{type==='Reactions'?<Smile size={18}/>:<MessagesSquare size={18}/>}Most {type.toLowerCase()}</h3>
    {picks(type).map((i,n)=>compact(i,n+1,type))}</section>;
  const orderMenu=<select value={grouped?'unread':order??'Activity'} aria-label="Order posts" onChange={e=>{setLimit(pageSize);sort(e.target.value==='unread'?undefined:e.target.value as Order)}}>
      {!q&&<option value="unread">Unread first</option>}
      {orders.map(o=><option key={o} value={o}>{o==='Activity'?'Last activity':o==='Newest'?'Newest posts':'Most '+o.toLowerCase()}</option>)}
    </select>;
  function card(i:Item){
    const {t}=i;
    return <article key={t.id} className={'fr-card'+(i.fresh||i.updates?' fr-fresh':'')}>
      <button className="fr-open" onClick={()=>open(i)} aria-label={'Open discussion · '+title(t).slice(0,140)+' · '+i.Replies+(i.Replies===1?' reply':' replies')}>
        {meta(i)}{headline(i)}
        {t.title&&t.body&&!(grouped&&!i.fresh&&i.updates)&&<span className="fr-copy">{copy(t.body)}</span>}
      </button>
      <div className="fr-bottom">
        {game(i)}{reply(i)}
        <span className="fr-count">
          {!t.removed&&<button className="fr-react" aria-label="React to post" onClick={()=>setPicker(t.id)}><SmilePlus size={16}/></button>}
          <span><MessageCircle size={15}/>{i.Replies}</span>
        </span>
        {!t.removed&&<PostReactions thread={t} author={viewer} players={roster} open={picker===t.id} close={()=>setPicker('')}
          react={async(a,e,on)=>{await repo.react(t.id,a,e,on);await load()}}/>}
      </div>
    </article>;
  }
  const markAll=!!unread.length&&<button onClick={()=>void refreshReads(threads??[],unread.map(i=>i.t))}><Check size={16}/>Mark all read</button>;
  function stack(label:string,list:Item[],first=false){
    if(!list.length)return null;
    return <section className="fr-stack">
      <div className="fr-read">
        <h2>{label} <small>{list.length}</small></h2>
        {first&&markAll}
      </div>
      <div className="fr-feed">{(list===old?list.slice(0,limit):list).map(card)}</div>
    </section>;
  }
  const fresh=sorted.filter(i=>i.fresh),updated=sorted.filter(i=>!i.fresh&&i.updates),old=sorted.filter(i=>!i.fresh&&!i.updates);
  const discussion=current&&<Discussion key={current.id} thread={current} local={!cloud} author={viewer} players={roster} matches={matches} send={send}
    replyMarker={p=>newReplies.includes(p.id)&&<span className="fr-new" tabIndex={-1} ref={p.id===marked[0]?.id?firstNew:null}>New</span>}
    remove={p=>askRemove(p)} changePin={viewer&&current.moderatorId===viewer.id?async()=>{await repo.setPinned(current.id,viewer.id,!current.pinnedAt);await load()}:undefined}
    react={async(a,e,on)=>{await repo.react(current.id,a,e,on);await load()}}/>;
  const retry=<p role="alert">Couldn’t refresh discussions. <button className="text-button" onClick={load}>Retry</button></p>;
  return <div className="forum-board">
    <div className="fr">
      {divisions?<header className="fr-top division-board-title">
        <h2>Promotion &amp; relegation</h2>
        <button type="button" className="button primary" onClick={()=>setWriting(true)}><Plus size={16}/>New post</button>
      </header>:<header className="fr-top"><h1>Forum</h1>
        {direct?<Link className="forum-back" to="/forum"><ArrowLeft size={16}/> All posts</Link>:<>
          <button className="fr-search" aria-label="Search forum" aria-expanded={search} onClick={()=>{setSearch(!search);setQuery('')}}><Search size={20}/></button>
          <button className="button primary" onClick={()=>setWriting(true)}><Plus size={18}/>New post</button>
        </>}
      </header>}
      {!divisions&&search&&!direct&&<div className="fr-find"><input type="search" placeholder="Find a post, reply, player or topic" aria-label="Search all threads" value={query} autoFocus onChange={e=>{setQuery(e.target.value);setLimit(pageSize)}}/><button aria-label="Close search" onClick={()=>{setSearch(false);setQuery('')}}><X size={17}/></button></div>}
      {failed&&retry}
      {syncError&&<p role="alert">Couldn’t sync read status. <button onClick={load}>Retry</button></p>}
      {!threads&&!failed&&<p role="status">Loading discussions…</p>}
      {divisions&&threads&&<section className="fr-feed" aria-label="Division discussions">
        {!items.length&&!writing&&<div className="division-prompt">
          <MessagesSquare size={26}/><h3>Who should move up or down?</h3>
          <p>Pitch a rule, a playoff format or a change to the divisions. This discussion stays open across seasons.</p>
        </div>}
        {[...items].sort(by('Activity')).map(i=>card(i))}
      </section>}
      {!divisions&&threads&&!threads.length&&!current&&!writing&&<div className="forum-empty"><MessageCircle/>{direct?'This post is unavailable.':'Start the first discussion.'}</div>}
      {!divisions&&!direct&&!!threads?.length&&<div className="fr-grid" aria-hidden={focus!==undefined||undefined}>
        <aside>{info}{leaders('Reactions')}{leaders('Replies')}</aside>
        <section className="fr-main" aria-label="Discussions">
          <div className="fr-toolbar">
            {!q&&<div className="fr-mobile">{pinList}</div>}
            <div className="fr-sort">
              <strong>{q?results:grouped?unread.length?unread.length+' updated '+(unread.length===1?'thread':'threads'):'All caught up':'All posts'}</strong>
              {orderMenu}
            </div>
          </div>
          {grouped?<div className="fr-stacks">
            {stack('New posts',fresh,true)}
            {stack('New replies',updated,!fresh.length)}
            {stack(unread.length?'Earlier':'All posts',old)}
          </div>:<div className="fr-feed">{sorted.slice(0,limit).map(card)}</div>}
          {!sorted.length&&<p className="fr-nothing">No matching threads.</p>}
          {(grouped?old:sorted).length>limit&&<button className="forum-more" onClick={()=>setLimit(limit+pageSize)}>Older discussions</button>}
        </section>
      </div>}
    </div>
    <div className="forum-page forum-compact">
      {writing&&<ForumComposer initialTopic={divisions?'Divisions':undefined} lockTopic={divisions} author={viewer} players={roster} matches={matches} close={()=>setWriting(false)} send={send}/>}
      {direct?discussion:focus!==undefined&&<Dialog title="Discussion" className="fr-modal" closeOnBackdrop onClose={close}>
        {failed&&retry}
        {!current&&!failed&&<p role="status">Loading discussion…</p>}
        {!!marked.length&&<button type="button" className="fr-jump" onClick={()=>{
          firstNew.current?.focus({preventScroll:true});
          firstNew.current?.scrollIntoView({block:'center'});
        }}>Jump to {marked.length===1?'new reply':marked.length+' new replies'} <ChevronDown size={16}/></button>}
        {discussion}
      </Dialog>}
      {remove&&viewer&&<ConfirmDialog title={remove.id===focus?'Delete post?':'Delete reply?'}
        description={remove.id===focus?'The post will be removed for everyone. Existing replies will stay visible.':'This reply will be removed for everyone.'}
        danger confirm="Delete" onClose={()=>askRemove(undefined)}
        onConfirm={async()=>{await repo.remove(remove.id,viewer.id,remove.revision??1);await load()}}/>}
    </div>
  </div>;
}
