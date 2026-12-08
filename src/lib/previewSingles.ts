import data from './previewSingles.json';
import {ELO_CALIBRATION} from './eloCalibration';
import type {Data,Goal,Player,Rivalry,Side} from './types';

export function previewSingles():Data {
 const players=new Map<string,Player>(),rivalries=new Map<string,Rivalry>();
 const games=data.map(([id,started_at,ended_at,a,b,events])=>{
   for(const key of [a,b])players.set(key,{id:key,name:ELO_CALIBRATION.playerNames[key],created_at:started_at});
   const rivalry_id=a+'-'+b,pa=players.get(a)!,pb=players.get(b)!;
   rivalries.set(rivalry_id,{id:rivalry_id,created_at:started_at,player_a:pa.name,player_b:pb.name,members:{a:[pa],b:[pb]}});
   const goals:Goal[]=events.split(',').map((s,i)=>{
     const flags=s.slice(2).replace(/\d/g,''),elapsed_ms=Number(s.slice(2+flags.length));
     return {id:id+'-'+i,actor_side:s[0] as Side,rung:({g:'goalie',d:'defender',m:'middle',a:'attacker'} as const)[s[1] as 'g'|'d'|'m'|'a'],
       flags:[...(flags.includes('o')?['own_goal' as const]:[]),...(flags.includes('b')?['bank' as const]:[]),...(flags.includes('d')?['dunk' as const]:[])],
       elapsed_ms,occurred_at:new Date(Date.parse(started_at)+elapsed_ms).toISOString()};
   });
   return {id,rivalry_id,started_at,ended_at,revision:1,goals};
 });
 return {players:[...players.values()],rivalries:[...rivalries.values()],games};
}
