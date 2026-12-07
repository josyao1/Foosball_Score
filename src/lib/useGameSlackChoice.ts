import {useState} from 'react';
const key=(gameId:string)=>`tabletalk.notify-slack:${gameId}`;
function read(gameId:string){
 const sandbox=import.meta.env.VITE_TOURNAMENT_SANDBOX==='yes'
 let send=!sandbox;
 try{const value=sessionStorage.getItem(key(gameId));send=value===null?!sandbox:value==='on';}catch{/* Keep the normal default if storage is unavailable. */}
 return {gameId,send};
}
/** Live defaults on, sandbox defaults off. Reloads retain the per-game choice. */
export function useGameSlackChoice(gameId:string){
 const [choice,setChoice]=useState(()=>read(gameId));
 if(choice.gameId!==gameId)setChoice(read(gameId));
 const setSend=(send:boolean)=>{
  setChoice({gameId,send});
  try{sessionStorage.setItem(key(gameId),send?'on':'off');}catch{/* The current page still retains the choice. */}
 };
 return [choice.send,setSend] as const;
}
