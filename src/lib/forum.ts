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
export const postReactions=['👍','❤️','😂','🔥','😮','😢','⚽',...COMMENT_EMOJIS.filter(e=>e.enabled).map(e=>e.id)];
export type Reactions=Record<string,string[]>;
export type Thread = Post & Details & { reactions?:Reactions; replies:Post[]; replyCount?:number; hasClip?:boolean; moderatorId?:string|null; pinnedAt?:string|null; removed?:boolean };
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

export function withoutMessage(threads:Thread[],id:string) {
  return threads.map(t=>{
    if (t.id===id) return {id,authorId:'',createdAt:t.createdAt,topic:t.topic,body:'',removed:true,
      replies:t.replies,moderatorId:t.moderatorId};
    return {...t,replies:t.replies.filter(r=>r.id!==id)};
  }).filter(t=>!t.removed || t.replies.length>0);
}

// Old local saves and servers pending the topic migration still use this label.
function forumThreads(rows:(Omit<Thread,'topic'> & {topic?:Topic|'Divisions'})[]):Thread[] {
  return rows.map(t=>({...t,topic:t.topic==='Divisions' ? 'Discussion' : t.topic}));
}

export function forumRepository(cloud:boolean, localModeratorId?:string) {
  const key = forumKey;
  const local = !cloud;
  const read = ():Thread[] => forumThreads(JSON.parse(localStorage.getItem(key) ?? '[]'));
  const newestPin = (a:Thread,b:Thread)=>(b.pinnedAt??'').localeCompare(a.pinnedAt??'');
  // Before the shared migration, localhost can preview pins without changing anyone else's feed.
  const previewKey = key+'.preview-pins';
  const previewPins = ():Record<string,string> => JSON.parse(localStorage.getItem(previewKey)??'{}');
  let indexAvailable=true;
  let cached:{key:string;version:string;threads:Thread[]}|undefined;
  let previewModerator: string | undefined;
  let board:{search:boolean;version:string;threads:Thread[]}|undefined;
  return {
    key, local,
    async board(search:boolean):Promise<Thread[]> {
      if(local)return this.load(Number.MAX_SAFE_INTEGER);
      let token:string|null=null;
      try {token=commentToken();} catch { /* Storage is optional for readers. */ }
      const prior=board?.search===search?board:undefined;
      const {data,error}=await leagueClient().rpc('foos_forum_board',{
        p_token:token,p_search:search,p_version:prior?.version??null
      });
      if(error)throw error;
      if(prior && data?.unchanged && prior.version===data.version)return prior.threads;
      if(!data?.version||!Array.isArray(data.threads))throw Error('Incomplete discussion feed');
      board={search,version:data.version,threads:forumThreads(data.threads)};
      return board.threads;
    },
    async load(limit:number,topic?:Topic,postId?:string,expanded?:string[]):Promise<Thread[]> {
      if (local) {
        return read().filter(t=>postId!==undefined ? t.id===postId : !topic || (t.topic??'Discussion')===topic)
          // Sort a copy so unpinning restores the original activity order.
          .sort(newestPin)
          .slice(0,limit).map(t=>({...t,moderatorId:localModeratorId,pinnedAt:t.pinnedAt??null}));
      }
      if (postId!==undefined && !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(postId)) return [];
      let token:string|null = null;
      try { token = commentToken(); } catch { /* Reading is still available with storage disabled. */ }
      if(indexAvailable && expanded){
        const key=JSON.stringify([limit,topic,expanded,token,postId]);
        const prior=cached?.key===key ? cached : undefined;
        const {data,error}=await leagueClient().rpc('foos_forum_index',{
          p_limit:limit,p_topic:postId?null:topic??null,p_post:postId??null,p_token:token,p_open:expanded,p_version:prior?.version??null
        });
        if(error?.code==='PGRST202') indexAvailable=false;
        else {
          if(error) throw error;
          if(prior && data?.unchanged && prior.version===data.version) return prior.threads;
          if(!data?.version || !Array.isArray(data.threads)) throw Error('Incomplete discussion feed');
          cached={key,version:data.version,threads:forumThreads(data.threads)};
          return cached.threads;
        }
      }
      const {data,error} = postId===undefined
        ? await leagueClient().rpc('foos_forum_feed',{p_limit:limit,p_topic:topic??null,p_token:token})
        : await leagueClient().rpc('foos_forum_thread',{p_id:postId,p_token:token});
      if (error) throw error;
      if (import.meta.env.DEV) {
        previewModerator = data[0]?.pinnedAt===undefined ? data[0]?.moderatorId : undefined;
        if (previewModerator) {
          const pins=previewPins();
          return forumThreads(data).map(t=>({...t,pinnedAt:pins[t.id]??null})).sort(newestPin);
        }
      }
      return forumThreads(data);
    },
    async react(id:string,actor:string,emoji:string,active:boolean) {
      if(!actor || !postReactions.includes(emoji)) throw Error('Choose a player and reaction.');
      if(!local) {
        const {error}=await leagueClient().rpc('foos_react_to_post',{
          p_token:commentToken(),p_post:id,p_actor:actor,p_emoji:emoji,p_active:active
        });
        if(error) throw Error(error.code==='P0001'?error.message:'Couldn’t save reaction. Try again.');
        return;
      }
      const threads=read();
      const thread=threads.find(t=>t.id===id && !t.removed);
      if(!thread) throw Error('This post is unavailable.');
      const reactions=thread.reactions??={};
      const ids=new Set(reactions[emoji]);
      if(active) ids.add(actor); else ids.delete(actor);
      if(ids.size) reactions[emoji]=[...ids]; else delete reactions[emoji];
      localStorage.setItem(key,JSON.stringify(threads));
    },
    async reorderPins(actor:string,before:string[],after:string[]) {
      if(!local){
        const {error}=await leagueClient().rpc('foos_reorder_forum_pins',{
          p_token:commentToken(),p_actor:actor,p_before:before,p_after:after
        });
        if(error)throw Error(error.code==='P0001'?error.message:'Couldn’t save the pin order. Try again.');
        return;
      }
      if(!actor || actor!==localModeratorId)throw Error('Only the forum moderator can reorder pins.');
      const threads=read();
      const pins=threads.filter(t=>t.pinnedAt&&!t.removed).sort(newestPin);
      const positions=new Map(after.map((id,i)=>[id,i]));
      if(after.length!==pins.length || pins.some(t=>!positions.has(t.id)) ||
        (pins.some((t,i)=>after[i]!==t.id) && (before.length!==pins.length || pins.some((t,i)=>before[i]!==t.id))))
        throw Error('Pins changed. Close and reopen to try again.');
      const slots=pins.map(t=>t.pinnedAt!);
      for(const t of pins)t.pinnedAt=slots[positions.get(t.id)!];
      localStorage.setItem(key,JSON.stringify(threads));
    },
    async setPinned(id:string,actor:string,pinned:boolean) {
      if (import.meta.env.DEV && previewModerator) {
        if(actor!==previewModerator) throw new Error('Only the forum moderator can pin a post.');
        const pins=previewPins();
        if(pinned) pins[id]??=new Date().toISOString();
        else delete pins[id];
        localStorage.setItem(previewKey,JSON.stringify(pins));
        return;
      }
      if (!local) {
        const {error} = await leagueClient().rpc('foos_set_forum_pin',{
          p_token:commentToken(), p_id:id, p_actor:actor, p_pinned:pinned
        });
        if (error) throw new Error(error.code==='P0001' ? error.message : 'Couldn’t update the pin. Try again.');
        return;
      }
      if (!actor || actor!==localModeratorId) throw new Error('Only the forum moderator can pin a post.');
      const threads=read();
      const thread=threads.find(t=>t.id===id);
      if (!thread || thread.removed) throw new Error('This discussion is unavailable.');
      if (!!thread.pinnedAt===pinned) return;
      const now=threads.reduce((time,t)=>t.pinnedAt ? Math.max(time,Date.parse(t.pinnedAt)+1) : time,Date.now());
      thread.pinnedAt=pinned ? new Date(now).toISOString() : null;
      localStorage.setItem(key,JSON.stringify(threads));
    },
    async remove(id:string,actor:string,revision:number) {
      if (!local) {
        const {error}=await leagueClient().rpc('foos_delete_forum',{
          p_token:commentToken(),p_id:id,p_actor:actor,p_revision:revision
        });
        if (error) throw new Error(error.code==='P0001'?error.message:'Couldn’t delete this message. Try again.');
        return;
      }
      const threads=read();
      const post=threads.flatMap(t=>[t,...t.replies]).find(p=>p.id===id);
      if (!post || ('removed' in post && post.removed)) return;
      if (!actor || (actor!==post.authorId && actor!==localModeratorId))
        throw new Error('Only the author or the forum moderator can delete this message.');
      if ((post.revision??1)!==revision) throw new Error('This message changed. Refresh before deleting it.');
      localStorage.setItem(key,JSON.stringify(withoutMessage(threads,id)));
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
        if (!post || (!threadId && parent?.removed) || (post.authorId!==authorId && (threadId!==null || localModeratorId!==authorId)))
          throw new Error('Only the author can edit this message.');
        if ((post.revision??1)!==input.revision) throw new Error('This message changed. Reopen the editor to see the latest version.');
        const edited = {...post,...details,body,editedAt:new Date().toISOString(),revision:input.revision+1};
        localStorage.setItem(key,JSON.stringify(threads.map(t=>t!==parent ? t : threadId
          ? {...t,replies:t.replies.map(r=>r.id===id ? edited : r)}
          : edited)));
        return;
      }
      if (threads.some(t=>t.id===id || t.replies.some(r=>r.id===id))) return;
      const parent = threads.find(t=>t.id===threadId);
      // Local clocks have millisecond precision. Keep a reply strictly after its parent.
      const last = parent?.replies.at(-1)??parent;
      const now = last ? Math.max(Date.now(), Date.parse(last.createdAt)+1) : Date.now();
      const post = {id,authorId,body,createdAt:new Date(now).toISOString()};
      if (threadId && (!parent || parent.removed)) throw new Error('This discussion is unavailable.');
      const updated = parent ? {...parent,replies:[...parent.replies,post]} : {...post,...details,replies:[]};
      localStorage.setItem(key,JSON.stringify([updated,...threads.filter(t=>t.id!==threadId)]));
    }
  };
}
