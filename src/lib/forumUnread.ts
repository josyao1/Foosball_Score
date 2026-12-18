import { useEffect, useMemo, useState } from 'react';
import { leagueClient } from './supabase';
import type { Post } from './forum';

export const forumKey = 'tabletalk.forum.v1';
const readEvent = 'tabletalk-forum-read';
type Root = Pick<Post, 'id' | 'createdAt' | 'authorId'> & {removed?:boolean};

// Use the original post time, never last_activity (replies) or edited_at.
// Pad Postgres' variable fractional seconds before breaking ties by ID.
function cursor(post: Pick<Root,'createdAt'|'id'>) {
  const time = post.createdAt.replace(/(?:\.(\d+))?(?:Z|\+00:00)$/, (_,digits='')=>'.'+digits.padEnd(6,'0'));
  return time + '|' + post.id;
}

function latest(roots: Root[], viewer?: string) {
  return roots.reduce((last, root) => {
    if (root.removed || root.authorId === viewer) return last;
    const value = cursor(root);
    return value > last ? value : last;
  }, '');
}

function readKey(cloud:boolean, viewer?:string) {
  return forumKey + '.seen.' + (cloud ? 'league.' : 'local.') + (viewer ?? 'guest');
}

const session = new Map<string,string>();
function seen(key:string) {
  const fallback = session.get(key) ?? '';
  try {
    const saved = localStorage.getItem(key) ?? '';
    return saved > fallback ? saved : fallback;
  } catch { return fallback; }
}

function remember(key:string, value:string) {
  if (value <= seen(key)) return;
  try { localStorage.setItem(key,value); }
  catch { session.set(key,value); }
  window.dispatchEvent(new Event(readEvent));
}

// Local previews of the league never acknowledge real posts for a player.
const syncProfiles = !import.meta.env.DEV || import.meta.env.MODE === 'test';

async function status(key:string,viewer?:string) {
  if (!viewer || !syncProfiles) {
    const {data,error} = await leagueClient().rpc('foos_forum_latest',{p_exclude:viewer??null});
    if (error) throw error;
    return {latest:data, prior:''};
  }
  // A failed acknowledgement (or pre-upgrade visit) travels with the next poll.
  const local = seen(key);
  const ack = key+'.synced';
  const pending = local > seen(ack) ? local.split('|')[1] : null;
  const {data,error} = await leagueClient().rpc('foos_forum_status',{p_viewer:viewer,p_seen:pending});
  if (error) throw error;
  const prior = data.seen ? cursor(data.seen) : '';
  remember(ack,prior > local ? prior : local);
  remember(key,prior);
  return {latest:data.latest,prior};
}

// Freeze the previous visit's boundary so the tags stay in place while reading.
export function useForumVisit(cloud:boolean, viewer:string|undefined, roots:Root[]|undefined) {
  const key = readKey(cloud,viewer);
  const visit = useMemo(()=>({before:seen(key)}),[key]);
  const [boundary,setBoundary] = useState<{visit:typeof visit; prior:string}>();
  const shared = cloud && viewer && syncProfiles;
  const newest = roots && latest(roots,viewer);
  useEffect(()=>{
    if (!newest) return;
    let active = true;
    let pending = false;
    const mark = () => {
      if (document.hidden) return;
      remember(key,newest);
      if (!shared || pending || !navigator.onLine || seen(key)<=seen(key+'.synced')) return;
      pending = true;
      void status(key,viewer).then(({prior})=>{
        if (!active) return;
        setBoundary(current=>current?.visit===visit ? current : {visit,prior});
      }).catch(()=>{ /* Local read persists until a successful retry. */ })
        .finally(()=>{pending=false;});
    };
    mark();
    document.addEventListener('visibilitychange',mark);
    window.addEventListener('online',mark);
    window.addEventListener('focus',mark);
    return ()=>{
      active = false;
      window.removeEventListener('focus',mark);
      document.removeEventListener('visibilitychange',mark);
      window.removeEventListener('online',mark);
    };
  },[key,shared,newest,viewer,visit]);
  const prior = boundary?.visit===visit ? boundary.prior : '';
  const before = prior > visit.before ? prior : visit.before;
  return (post:Root)=>!post.removed && post.authorId!==viewer && cursor(post)>before;
}

export function useForumUnread(cloud:boolean, viewer:string|undefined, inForum:boolean) {
  const key = readKey(cloud,viewer);
  const [badge,setBadge] = useState('');
  useEffect(()=>{
    let active = true;
    let pending = false;
    let newest = '';
    const update = () => setBadge(newest > seen(key) ? key : '');
    const refresh = async () => {
      if (inForum || pending || document.hidden || (cloud && !navigator.onLine)) return;
      pending = true;
      try {
        if (cloud) {
          const result = await status(key,viewer);
          if (!active) return;
          newest = result.latest ? cursor(result.latest) : '';
        } else {
          newest = latest(JSON.parse(localStorage.getItem(forumKey) ?? '[]'),viewer);
        }
        update();
      } catch { /* An unavailable badge should never interrupt live scoring. */ }
      finally { pending = false; }
    };
    const storage = (e:StorageEvent) => {
      if (e.key===key) update();
      if (!cloud && e.key===forumKey) void refresh();
    };
    void refresh();
    const timer = cloud && !inForum ? window.setInterval(refresh,60000) : undefined;
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('online',refresh);
    window.addEventListener('focus',refresh);
    window.addEventListener('storage',storage);
    window.addEventListener(readEvent,update);
    return ()=>{
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange',refresh);
      window.removeEventListener('online',refresh);
      window.removeEventListener('focus',refresh);
      window.removeEventListener('storage',storage);
      window.removeEventListener(readEvent,update);
    };
  },[cloud,key,viewer,inForum]);
  return badge===key;
}
