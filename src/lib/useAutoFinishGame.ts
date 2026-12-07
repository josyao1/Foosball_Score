import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {isWinningScore,gameScore} from './stats';
import type {Game} from './types';

type Finish = (game:Game,options:{notifySlack:boolean})=>Promise<unknown>;
const GRACE_MS=60000;
/** Scorer-only safeguard. Session storage retains the deadline across reloads. */
export function useAutoFinishGame(game:Game|undefined,blocked:boolean,notifySlack:boolean,finish:Finish){
 const latest=useRef({game,blocked,notifySlack,finish});
 useLayoutEffect(()=>{latest.current={game,blocked,notifySlack,finish};});
 const inFlight=useRef(false),completed=useRef(''),retryAt=useRef(0);
 const [seconds,setSeconds]=useState<number|null>(null);
 const scores=game?gameScore(game):{a:0,b:0};
 const eligible=!!game&&!game.ended_at&&!game.deleted_at&&!game.paused_at&&isWinningScore(scores);
 const signature=eligible?JSON.stringify([game!.id,game!.started_at,scores.a,scores.b]):'';
 useEffect(()=>{
  const id=game?.id;
  if(!id){setSeconds(null);return;}
  const key=`tabletalk.auto-finish:${id}`;
  if(!signature){
   try{sessionStorage.removeItem(key);}catch{/* Timer still works without storage. */}
   completed.current='';retryAt.current=0;setSeconds(null);return;
  }
  let deadline=Date.now()+GRACE_MS;
  try{
   const saved=JSON.parse(sessionStorage.getItem(key)??'null');
   if(saved?.signature===signature&&Number.isFinite(saved.deadline)&&saved.deadline<=deadline)deadline=saved.deadline;
   sessionStorage.setItem(key,JSON.stringify({signature,deadline}));
  }catch{/* Timer still works without storage. */}
  retryAt.current=0;
  function tick(){
   const now=Date.now(),current=latest.current;
   setSeconds(Math.max(0,Math.ceil((deadline-now)/1000)));
   if(now<deadline||now<retryAt.current||inFlight.current||completed.current===signature||current.blocked)return;
   const g=current.game;
   if(!g||g.id!==id||g.ended_at||g.deleted_at||g.paused_at)return;
   const s=gameScore(g);
   if(!isWinningScore(s)||JSON.stringify([g.id,g.started_at,s.a,s.b])!==signature)return;
   // Waiting for confirmation is not playing time. Never end before a recorded goal.
   const end=Math.max(Date.parse(g.started_at)+(g.paused_ms??0)+Math.max(0,...g.goals.map(goal=>goal.elapsed_ms)),...g.goals.map(goal=>Date.parse(goal.occurred_at)));
   if(!Number.isFinite(end))return;
   inFlight.current=true;
   void current.finish({...g,ended_at:new Date(end).toISOString()},{notifySlack:current.notifySlack})
    .then(()=>{completed.current=signature;})
    .catch(()=>{retryAt.current=Date.now()+10000;}) // The store displays save failures and refreshes stale data.
    .finally(()=>{inFlight.current=false;});
  }
  tick();const timer=window.setInterval(tick,1000);
  return ()=>clearInterval(timer);
 },[game?.id,signature]);
 return eligible?seconds:null;
}
