import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {readBatch, saveSession, scoringKey, type GoalBatch} from './scoringSession';
import type {Game, Goal} from './types';
import {useStore} from './store';

function connectivityError(error:unknown) {
  return /fetch|network|offline|timeout|timed out|connection|load failed|abort|gateway|temporarily unavailable/i.test(String(error));
}

export function useGoalRecovery(game:Game|undefined, draftOpen:boolean) {
  const store=useStore();
  const key=game ? scoringKey(game) : '';
  const [disconnected,setOffline]=useState(()=>navigator.onLine===false);
  const offline=disconnected || (store.cloud && !store.hasLoaded);
  const [state,setState]=useState(()=>load(key));
  if (state.key!==key) setState(load(key));
  const {batch,failed,volatile}=state;
  const saving=useRef(false);
  const mounted=useRef(false);
  useLayoutEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false;};
  },[]);
  const latest=useRef({game,store,state,draftOpen,offline});
  useLayoutEffect(()=>{ latest.current={game,store,state,draftOpen,offline}; });
  function load(key:string) {
    return {key,batch:key ? readBatch(key) : null, failed:false,volatile:false,attempt:0};
  }
  const update=useCallback((batch:GoalBatch|null,failed=false,attempt=0)=>{
    const durable=saveSession(key,batch);
    setState({key,batch,failed,attempt,volatile:!durable});
  },[key]);

  // A lost response does not mean a lost goal. Resolve by immutable goal ID,
  // never by a similar score, rung or timestamp.
  const pending=useMemo(()=>batch?.goals.filter(g=>!game?.goals.some(s=>s.id===g.id)) ?? [],[game,batch]);
  const conflict=!!(batch && pending.length && game &&
    (game.revision!==batch.revision || game.ended_at || game.paused_at || game.deleted_at));
  const projected=useMemo(()=>game && pending.length && !conflict
    ? {...game,goals:[...game.goals,...pending]} : game,[game,pending,conflict]);
  useEffect(()=>{
    if(batch && game && !pending.length && !saving.current) {
      update(null);
      // Clear the save warning once the recovery read confirms every ID.
      if (store.error && store.errorKind==='save' && !offline) void store.refresh();
    }
  },[batch,game,pending,update,store.error,store.errorKind,store.refresh,offline]);

  const flush=useCallback(async (target:Game, next:GoalBatch,attempt:number)=>{
    if (saving.current || latest.current.store.busy || navigator.onLine===false) return;
    saving.current=true;
    try {
      const missing=next.goals.filter(g=>!target.goals.some(s=>s.id===g.id));
      if (missing.length) await latest.current.store.saveGame({...target,goals:[...target.goals,...missing]});
      if (mounted.current && latest.current.state.key===key) update(null);
    } catch (error) {
      if (mounted.current && latest.current.state.key===key) update(next,!connectivityError(error),attempt+1);
    } finally { saving.current=false; }
  },[key,update]);

  useEffect(()=>{
    const connection=()=>setOffline(navigator.onLine===false);
    window.addEventListener('online',connection);
    window.addEventListener('offline',connection);
    return ()=>{
      window.removeEventListener('online',connection);
      window.removeEventListener('offline',connection);
    };
  },[]);
  const retry=useCallback(()=>{
    const {game,store,state}=latest.current;
    if (!state.batch || !game || store.busy || game.ended_at || game.paused_at || game.deleted_at ||
        latest.current.draftOpen || latest.current.offline ||
        game.revision!==state.batch.revision || state.key!==key) return;
    void flush(game,state.batch,state.attempt);
  },[flush,key]);
  useEffect(()=>{
    if (draftOpen || !batch || !pending.length || store.busy || offline || conflict || failed) return;
    const delay=state.attempt ? Math.min(30000,2000*2**Math.min(state.attempt-1,4)) : 0;
    const timer=window.setTimeout(retry,delay);
    return ()=>window.clearTimeout(timer);
  },[draftOpen,batch,pending.length,store.busy,offline,conflict,failed,retry,state.attempt]);

  async function add(goal:Goal,revision:number) {
    if(!game || saving.current || store.busy) throw new Error('Another save is finishing. Try again in a moment.');
    if(game.goals.some(g=>g.id===goal.id) || pending.some(g=>g.id===goal.id)) return;
    // A goal tapped just before a remote change needs the same review as an offline goal.
    const next={revision:batch?.revision ?? revision,goals:[...pending,goal]};
    update(next);
    if(!offline && !conflict && !game.ended_at && !game.paused_at && !game.deleted_at && game.revision===next.revision) await flush(game,next,0);
  }

  function resolve(action:{dropId:string} | "merge") {
    if(!game || !pending.length || saving.current || store.busy) return;
    if(action==="merge") {
      if(game.ended_at || game.paused_at || game.deleted_at || offline) return;
      const next={revision:game.revision,goals:pending};
      update(next);
      void flush(game,next,0);
    } else {
      const remaining=pending.filter(g=>g.id!==action.dropId);
      update(remaining.length ? {revision:batch!.revision,goals:remaining} : null,failed,state.attempt);
    }
  }
  return {game:projected,offline,failed,volatile,conflict,pending,retry,add,resolve};
}
