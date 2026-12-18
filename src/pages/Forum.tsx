import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, Reply, Plus, Pencil } from 'lucide-react';
import { usePageState } from '../components/PageHistory';
import { gameHistory } from '../components/RecentGames';
import { ForumFilm } from '../components/ForumFilm';
import { CommentEmoji } from '../components/CommentEmoji';
import { ForumComposer } from '../components/ForumComposer';
import { PlayerJersey } from '../components/PlayerJersey';
import { topics, type Details, type Topic, type Match, forumParts, forumRepository, type Draft, type Post, type Thread } from '../lib/forum';
import { playerAppearance } from '../lib/playerAppearance';
import { canSelectProfile, selectedPlayer, useProfile } from '../lib/profile';
import { useForumVisit } from '../lib/forumUnread';
import { useStore } from '../lib/store';
import { dateFormatter, gameDate, shortTime } from '../lib/time';
import type { Player } from '../lib/types';
import './forum.css';

const pageSize = 15;
const shortDate = dateFormatter({month:'short',day:'numeric'});
const profilePath = (p:Player)=>'/players/'+encodeURIComponent(p.id);
const tint = (p:Player)=>({'--kit':playerAppearance(p).color} as CSSProperties);

function Byline({post,players}:{post:Post;players:Player[]}) {
  const player = players.find(p=>p.id===post.authorId);
  const today = gameDate(post.createdAt)===gameDate(Date.now());
  return <>
    {player && <Link className="forum-by" to={profilePath(player)}>
      <PlayerJersey name={player.name} decorative/>{player.name}
    </Link>}
    <time dateTime={post.createdAt} title={gameDate(post.createdAt)}>
      {!today && shortDate(post.createdAt)+' · '}{shortTime(post.createdAt)}
      {post.editedAt && <span title={gameDate(post.editedAt)+' · '+shortTime(post.editedAt)}> · edited</span>}
    </time>
  </>;
}

function Text({body,players}:{body:string;players:Player[]}) {
  return <>{forumParts(body,players).map((part,i)=>typeof part==='string' ? part :
    'player' in part ? <Link key={i} className="forum-tag" style={tint(part.player)}
      to={profilePath(part.player)}>@{part.player.name}</Link> :
      <CommentEmoji key={i} id={part.emote} size={32}/>
  )}</>;
}

function Discussion({thread,isNew,players,author,send,matches,local}:{
  thread:Thread;isNew:boolean;players:Player[];author?:Player;send:(draft:Draft)=>Promise<void>;matches:Match[];local:boolean;
}) {
  const [editing,setEditing] = useState<(Post & Details)|null>(null);
  const canEdit = (post:Post)=>author?.id===post.authorId && (local || post.owned);
  useEffect(()=>{setEditing(current=>current?.authorId===author?.id ? current : null);},[author?.id]);
  const match = thread.gameId ? matches.find(m=>m.game.id===thread.gameId) : undefined;
  const editingRoot = editing?.id===thread.id;
  const [target,setTarget] = useState<Post|null>(null);
  const [expanded,setExpanded] = usePageState('replies-'+thread.id,false);
  const [reading,setReading] = usePageState('read-'+thread.id,false);
  const count = thread.replies.length;
  const mention = target && target.id!==thread.id ? players.find(p=>p.id===target.authorId)?.name : undefined;
  const owner = players.find(p=>p.id===thread.authorId);
  const long = thread.body.length>350 || thread.body.split('\n').length>6;
  const excerpt = [...thread.body].slice(0,300).join('').split('\n').slice(0,5).join('\n').trimEnd();
  return <article className="forum-thread" style={owner && tint(owner)}>
    <div className="forum-entry forum-author">
      <Byline post={thread} players={players}/>
      {isNew && <span className="forum-new">New</span>}
      <span className="forum-flair" data-topic={thread.topic}>{thread.topic??'Discussion'}</span>
    </div>
    {editingRoot ? <ForumComposer author={author} players={players} editing={editing} matches={matches}
      close={()=>setEditing(null)} send={send}/> : <>
    {thread.title && <h2><Text body={thread.title} players={players}/></h2>}
    {thread.body && <p className="forum-copy">
      <Text body={long&&!reading ? excerpt+'…' : thread.body} players={players}/>
      {long && <button className="forum-read" aria-expanded={reading}
        onClick={()=>setReading(!reading)}>{reading?'Show less':'Read more'}</button>}
    </p>}
    <ForumFilm details={thread} match={match}/>
    <div className="forum-actions">
      {count>1 && <button disabled={!!editing} onClick={()=>setExpanded(!expanded)} aria-expanded={expanded}>
        <MessageCircle size={16}/>{count} {count===1?'comment':'comments'}
      </button>}
      <button type="button" onClick={()=>setTarget(thread)} aria-label={'Reply to '+(owner?.name??'post')}>
        <Reply size={16}/> Reply
      </button>
      {canEdit(thread) && <button type="button" disabled={!!editing} aria-label="Edit post" onClick={()=>setEditing(thread)}>
        <Pencil size={14}/> Edit
      </button>}
    </div>
    </>}
    {(count>0 || target) && <div className="forum-chain">
      {(expanded ? thread.replies : thread.replies.slice(-1)).map(post=><div key={post.id} className="forum-entry">
        <Byline post={post} players={players}/>
        {editing?.id===post.id ?
          <ForumComposer author={author} players={players} editing={editing} threadId={thread.id}
            close={()=>setEditing(null)} send={send}/> : <>
        {canEdit(post) && <button type="button" className="forum-edit-reply" aria-label="Edit reply"
          title="Edit reply" disabled={!!editing} onClick={()=>{setExpanded(true);setEditing(post);}}>
          <Pencil size={14}/>
        </button>}
        <button type="button" className="forum-reply" onClick={()=>setTarget(post)}
          aria-label={'Reply to '+(players.find(p=>p.id===post.authorId)?.name??'comment')}>
          <Reply size={15}/> Reply
        </button>
        <p><Text body={post.body} players={players}/></p>
        </>}
      </div>)}
      {target && <ForumComposer key={target.id} threadId={thread.id} author={author} players={players} mention={mention}
        send={async draft=>{await send(draft);setExpanded(true);}} close={()=>setTarget(null)}/>}
    </div>}
  </article>;
}

export function Forum() {
  const {players,cloud,games,rivalries} = useStore();
  const [writing,setWriting] = useState(false);
  const [filter,setFilter] = usePageState<Topic|undefined>('topic',undefined);
  const matches = useMemo(()=>gameHistory(games??[],rivalries??[],new Map()),[games,rivalries]);
  const roster = useMemo(()=>(players??[]).filter(canSelectProfile).sort((a,b)=>a.name.localeCompare(b.name)),[players]);
  const author = selectedPlayer(roster,useProfile());
  const repository = useMemo(()=>forumRepository(cloud),[cloud]);
  const [threads,setThreads] = useState<Thread[]>();
  const [limit,setLimit] = usePageState('forumLimit',pageSize);
  const visible = useMemo(()=>threads?.slice(0,limit),[threads,limit]);
  const isNew = useForumVisit(cloud,author?.id,visible);
  const [failed,setFailed] = useState(false);
  const [loading,setLoading] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latest.current;
    setLoading(true);
    try {
      const result = await repository.load(limit+1,filter);
      if (request!==latest.current) return;
      setThreads(result);
      setFailed(false);
    } catch {
      if (request===latest.current) setFailed(true);
    } finally {
      if (request===latest.current) setLoading(false);
    }
  },[repository,limit,filter]);

  useEffect(()=>{
    void load();
    const refresh = ()=>{if (!document.hidden) void load();};
    const storage = (e:StorageEvent)=>{if(e.key===repository.key) refresh();};
    const timer = repository.local ? undefined : window.setInterval(refresh,30000);
    window.addEventListener('storage',storage);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{
      latest.current++;
      clearInterval(timer);
      window.removeEventListener('storage',storage);
      document.removeEventListener('visibilitychange',refresh);
    };
  },[load,repository]);

  async function send(draft:Draft) {
    await repository.post(draft);
    if (!draft.threadId && filter && draft.topic!==filter) {
      setFilter(undefined);
      setLimit(pageSize);
    } else await load();
  }

  return <div className="forum-page">
    <div className="forum-heading">
      <h1>Forum</h1>
      {repository.local && <small>Saved on this device</small>}
      <button className="button primary" aria-expanded={writing} onClick={()=>setWriting(true)} disabled={writing}>
        <Plus size={18}/> New post
      </button>
    </div>
    {writing && <ForumComposer players={roster} author={author} matches={matches} initialTopic={filter}
        send={send} close={()=>setWriting(false)}/>}
    {!writing && <div className="forum-filters" role="group" aria-label="Filter posts">
      {[undefined,...topics].map(topic=><button key={topic??'all'} aria-pressed={filter===topic}
        onClick={()=>{setFilter(topic);setLimit(pageSize);}}>{topic??'All'}</button>)}
    </div>}
    {failed && <p role="alert">Couldn’t refresh discussions. <button className="text-button" onClick={load}>Retry</button></p>}
    {!threads && !failed && <p role="status">Loading discussions…</p>}
    {!writing && threads?.length===0 && <div className="forum-empty"><MessageCircle/> {filter?'No posts here yet.':'Start the first discussion.'}</div>}
    <section className="forum-feed" aria-label="Discussions">
      {visible?.map(t=><Discussion key={t.id} isNew={isNew(t)} thread={t} matches={matches} local={repository.local} author={author} players={roster} send={send}/>)}
    </section>
    {threads && threads.length>limit && <button className="forum-more" disabled={loading}
      onClick={()=>setLimit(limit+pageSize)}>Older discussions</button>}
  </div>;
}
