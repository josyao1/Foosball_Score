import { defaultLineup, sidePlayers } from './participants';
import type { Goal, Rivalry, Side } from './types';

/** Correct this goal's historical attribution without changing the live lineup. */
export function assignGoalPlayer(goal:Goal,rivalry:Rivalry,side:Side,playerId:string|null):Goal {
 if(playerId===null)return {...goal,actor_side:side,lineup:null};
 const players=sidePlayers(rivalry,side);
 if(!players.some(player=>player.id===playerId))throw new Error('Choose a player from this team.');
 const slot=goal.rung==='goalie'||goal.rung==='defender'?'defense':'attack';
 const other=slot==='defense'?'attack':'defense';
 const lineup=goal.lineup??defaultLineup(rivalry);
 return {...goal,actor_side:side,lineup:{...lineup,[side]:{...lineup[side],[slot]:playerId,[other]:players.find(p=>p.id!==playerId)?.id??playerId}}};
}
