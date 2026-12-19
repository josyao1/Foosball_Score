import { useEffect, useState } from 'react';
import { leagueClient } from './supabase';
import type { Post, Thread } from './forum';

export const forumKey='tabletalk.forum.v1';
const readEvent='tabletalk-forum-read';
const syncProfiles=!import.meta.env.DEV || import.meta.env.MODE==='test';

function cursor(post:Post) {
  const time=post.createdAt.replace(/(?:\.(\d+))?(?:Z|\+00:00)$/,(_,digits='')=>'.'+digits.padEnd(6,'0'));
  return time+'|'+post.id;
}
const readKey=(cloud:boolean,viewer?:string)=>forumKey+'.seen.'+(cloud?'league.':'local.')+(viewer??'guest');

function localUnread(key:string,viewer:string|undefined,threads:Thread[],mark:Thread[]=[]){
  const prior=localStorage.getItem(key)??'';
  const reads:Record<string,string>=JSON.parse(localStorage.getItem(key+'.threads')||'{}');
  for(const thread of mark){
    const last=cursor(thread.replies.at(-1)??thread);
    if(!reads[thread.id]||last>reads[thread.id])reads[thread.id]=last;
  }
  if(mark.length)localStorage.setItem(key+'.threads',JSON.stringify(reads));
  const ids=new Set<string>();
  for(const t of threads){
    const boundary=reads[t.id]>prior?reads[t.id]:prior;
    for(const post of [t,...t.replies]){
      if(post.id && (!viewer || post.authorId!==viewer) && !(post===t&&t.removed) && cursor(post)>boundary) ids.add(post.id);
    }
  }
  return ids;
}

async function catchup(viewer:string,seen:string[],details:boolean){
  const {data,error}=await leagueClient().rpc('foos_forum_catchup',{p_viewer:viewer,p_seen:seen,p_details:details});
  if(error)throw error;
  return data;
}

// Only acknowledge the last message that was actually delivered for each thread.
export async function unreadIds(cloud:boolean,viewer:string|undefined,threads:Thread[],mark:Thread[]=[]){
  const ids=cloud&&viewer&&syncProfiles
    ? new Set<string>(await catchup(viewer,mark.map(t=>t.replies.at(-1)?.id??t.id),true))
    : localUnread(readKey(cloud,viewer),viewer,threads,mark);
  if(mark.length)window.dispatchEvent(new Event(readEvent));
  return ids;
}

export function useForumUnread(cloud:boolean,viewer:string|undefined,inForum:boolean){
  const key=readKey(cloud,viewer);
  const [badge,setBadge]=useState('');
  useEffect(()=>{
    if(inForum)return;
    let active=true, pending=false;
    const refresh=async()=>{
      if(pending||document.hidden||(cloud&&!navigator.onLine))return;
      pending=true;
      try {
        let unread:boolean;
        if(cloud&&viewer&&syncProfiles)unread=await catchup(viewer,[],false);
        else if(cloud){
          const {data,error}=await leagueClient().rpc('foos_forum_latest',{p_exclude:viewer??null});
          if(error)throw error;
          unread=!!data && localUnread(key,viewer,[{...data,replies:[]}]).size>0;
        }else unread=localUnread(key,viewer,JSON.parse(localStorage.getItem(forumKey)??'[]')).size>0;
        if(active)setBadge(unread?key:'');
      }catch{ /* A badge failure should not interrupt live scoring. */ }
      finally{pending=false;}
    };
    const storage=(e:StorageEvent)=>{if(e.key===key||e.key===key+'.threads'||e.key===forumKey)void refresh()};
    void refresh();
    const timer=cloud?window.setInterval(refresh,60000):undefined;
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('online',refresh);
    window.addEventListener('focus',refresh);
    window.addEventListener('storage',storage);
    window.addEventListener(readEvent,refresh);
    return ()=>{
      active=false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange',refresh);
      window.removeEventListener('online',refresh);
      window.removeEventListener('focus',refresh);
      window.removeEventListener('storage',storage);
      window.removeEventListener(readEvent,refresh);
    };
  },[cloud,key,viewer,inForum]);
  return !inForum&&badge===key;
}
