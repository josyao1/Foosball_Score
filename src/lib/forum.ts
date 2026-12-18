import { forumKey } from './forumUnread';
import { COMMENT_EMOJIS } from './commentEmojis';
import { commentToken, validateCommentBody } from './gameComments';
import { canSelectProfile } from './profile';
import { leagueClient } from './supabase';
import type { Game, Player, Rivalry } from './types';

export type Post = { id:string; authorId:string; body:string; createdAt:string; revision?:number; editedAt?:string; owned?:boolean };
export const topics = ['Discussion','Film study','Strategy','Highlights'] as const;
export type Topic = typeof topics[number];
export type Match = {game:Game; rivalry:Rivalry};
export type Details = {topic?:Topic; title?:string; gameId?:string; goalId?:string; clip?:string};
export const postLimit = 5000;
export function clipUrl(input:string) {
  try {
    const url = new URL(input);
    if (url.protocol==='https:' && !url.username && !url.password && url.href.length<=2048) return url;
  } catch { /* An incomplete URL isn't a link. */ }
}
export type Thread = Post & Details & { replies:Post[]; moderatorId?:string|null };
export type Draft = Details & Pick<Post,'id'|'authorId'|'body'> & { threadId:string|null; revision?:number };
export { forumKey };

// Match roster names literally, including spaces and punctuation, longest first.
export function forumParts(body:string, players:Player[]) {
  const parts:(string | {player:Player} | {emote:string})[] = [];
  const roster = players.filter(canSelectProfile).sort((a,b)=>b.name.length-a.name.length);
  const tokens = /:([\w-]+):|@/g;
  let start = 0;
  for (const match of body.matchAll(tokens)) {
    const i = match.index!;
    if (i < start) continue;
    if (match[1]) {
      const emoji = COMMENT_EMOJIS.find(e=>e.shortcode===match[1]);
      if (!emoji) continue;
      parts.push(body.slice(start,i),{emote:emoji.id});
      start = i + match[0].length;
    } else {
      if (/[\p{L}\p{N}_.@]/u.test(body[i-1] ?? '')) continue;
      const rest = body.slice(i+1).toLowerCase();
      const player = roster.find(p=>rest.startsWith(p.name.toLowerCase()) &&
        !/[\p{L}\p{N}_-]/u.test(rest[p.name.length] ?? ''));
      if (!player) continue;
      parts.push(body.slice(start,i),{player});
      start = i + 1 + player.name.length;
    }
  }
  parts.push(body.slice(start));
  return parts;
}

export function forumRepository(cloud:boolean, localModeratorId?:string) {
  const key = forumKey;
  const local = !cloud;
  const read = ():Thread[] => JSON.parse(localStorage.getItem(key) ?? '[]');
  return {
    key, local,
    async load(limit:number,topic?:Topic,postId?:string):Promise<Thread[]> {
      if (local) {
        return read().filter(t=>postId!==undefined ? t.id===postId : !topic || (t.topic??'Discussion')===topic)
          .slice(0,limit).map(t=>({...t,moderatorId:localModeratorId}));
      }
      if (postId!==undefined && !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(postId)) return [];
      let token:string|null = null;
      try { token = commentToken(); } catch { /* Reading is still available with storage disabled. */ }
      const {data,error} = postId===undefined
        ? await leagueClient().rpc('foos_forum_feed',{p_limit:limit,p_topic:topic??null,p_token:token})
        : await leagueClient().rpc('foos_forum_thread',{p_id:postId,p_token:token});
      if (error) throw error;
      return data;
    },
    async post(input:Draft) {
      const {id,threadId,authorId} = input;
      const body = threadId ? validateCommentBody(input.body) : input.body.trim();
      const title = input.title?.trim();
      const clip = input.clip && clipUrl(input.clip)?.href;
      if (!body && !title) throw new Error('Add a title or some text.');
      if ([...body].length>postLimit || (title && [...title].length>140)) throw new Error('Shorten your post.');
      if (input.clip && !clip) throw new Error('Use a valid HTTPS video link.');
      if (input.goalId && !input.gameId) throw new Error('Choose a game first.');
      const details:Details = threadId ? {} : {topic:input.topic??'Discussion',title:title||undefined,
        gameId:input.gameId,goalId:input.goalId,clip:clip||undefined};
      if (!local) {
        const {error} = await leagueClient().rpc('foos_post_forum',{
          p_token:commentToken(), p_id:id, p_thread:threadId, p_author:authorId, p_body:body, p_details:details, p_revision:input.revision??null
        });
        if (error) throw new Error(error.code==='P0001' ? error.message : 'Couldn’t post. Try again.');
        return;
      }
      const threads = read();
      if (input.revision!==undefined) {
        const parent = threads.find(t=>t.id===(threadId??id));
        const post = threadId ? parent?.replies.find(r=>r.id===id) : parent;
        if (!post || (post.authorId!==authorId && (threadId!==null || localModeratorId!==authorId)))
          throw new Error('Only the author can edit this message.');
        if ((post.revision??1)!==input.revision) throw new Error('This message changed. Reopen the editor to see the latest version.');
        const edited = {...post,...details,body,editedAt:new Date().toISOString(),revision:input.revision+1};
        localStorage.setItem(key,JSON.stringify(threads.map(t=>t!==parent ? t : threadId
          ? {...t,replies:t.replies.map(r=>r.id===id ? edited : r)}
          : edited)));
        return;
      }
      if (threads.some(t=>t.id===id || t.replies.some(r=>r.id===id))) return;
      const post = {id,authorId,body,createdAt:new Date().toISOString()};
      const parent = threads.find(t=>t.id===threadId);
      if (threadId && !parent) throw new Error('This discussion is unavailable.');
      const updated = parent ? {...parent,replies:[...parent.replies,post]} : {...post,...details,replies:[]};
      localStorage.setItem(key,JSON.stringify([updated,...threads.filter(t=>t.id!==threadId)]));
    }
  };
}
