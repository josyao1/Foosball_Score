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

// Freeze the previous visit's boundary so the tags stay in place while reading.
export function useForumVisit(cloud:boolean, viewer:string|undefined, roots:Root[]|undefined) {
  const key = readKey(cloud,viewer);
  const before = useMemo(()=>seen(key),[key]);
  useEffect(()=>{
    if (!roots || document.hidden) return;
    const newest = latest(roots,viewer);
    if (!newest || newest <= seen(key)) return;
    try { localStorage.setItem(key,newest); }
    catch { session.set(key,newest); }
    window.dispatchEvent(new Event(readEvent));
  },[key,roots,viewer]);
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
          const {data,error} = await leagueClient().rpc('foos_forum_latest',{p_exclude:viewer??null});
          if (error || !active) return;
          newest = data ? cursor(data) : '';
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
    window.addEventListener('storage',storage);
    window.addEventListener(readEvent,update);
    return ()=>{
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange',refresh);
      window.removeEventListener('online',refresh);
      window.removeEventListener('storage',storage);
      window.removeEventListener(readEvent,update);
    };
  },[cloud,key,viewer,inForum]);
  return badge===key;
}
