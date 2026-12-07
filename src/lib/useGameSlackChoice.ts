import {useState} from 'react';
const key=(gameId:string)=>`tabletalk.notify-slack:${gameId}`;
function read(gameId:string){
 let send=true;
 try{send=sessionStorage.getItem(key(gameId))!=='off';}catch{/* Keep the normal default if storage is unavailable. */}
 return {gameId,send};
}
/** Each game starts checked; a scorer reload retains an explicit opt-out. */
export function useGameSlackChoice(gameId:string){
 const [choice,setChoice]=useState(()=>read(gameId));
 if(choice.gameId!==gameId)setChoice(read(gameId));
 const setSend=(send:boolean)=>{
  setChoice({gameId,send});
  try{sessionStorage.setItem(key(gameId),send?'on':'off');}catch{/* The current page still retains the choice. */}
 };
 return [choice.send,setSend] as const;
}
