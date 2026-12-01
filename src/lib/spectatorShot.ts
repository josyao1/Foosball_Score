import { creditedSide } from './stats';
import type { Goal, Rung, Side } from './types';
import { goalKind, GOAL_LABELS } from '../components/GoalBall';

export const TABLE_RODS:ReadonlyArray<{side:Side;rung:Rung;count:number;x:number}> = [
  {side:'a',rung:'goalie',count:3,x:14},
  {side:'b',rung:'attacker',count:3,x:24},
  {side:'a',rung:'defender',count:2,x:35},
  {side:'b',rung:'middle',count:5,x:45},
  {side:'a',rung:'middle',count:5,x:55},
  {side:'b',rung:'defender',count:2,x:65},
  {side:'a',rung:'attacker',count:3,x:76},
  {side:'b',rung:'goalie',count:3,x:86},
];

/** Decorative, not a replay of the actual ball trajectory. */
export function spectatorShot(goal:Goal) {
  const kind=goalKind(goal.flags) as keyof typeof GOAL_LABELS,credited=creditedSide(goal);
  const rod=TABLE_RODS.find(rod=>rod.side===goal.actor_side && rod.rung===goal.rung)!;
  const from=rod.x*10,to=credited==='a'?995:5,mid=Math.round((from+to)/2);
  const bankX=Math.round(from+(to-from)*.58);
  const path=kind==='bank'
    ? `M ${from} 80 Q ${bankX} -38 ${bankX} 7 Q ${to} 20 ${to} 80`
    :kind==='dunk'
    ? `M ${from} 80 Q ${mid} -65 ${to} 80`
    :kind==='combo'
    ? `M ${from} 80 Q ${mid} -65 ${bankX} 7 Q ${to} 10 ${to} 80`
    :kind==='own'
    ? `M ${from} 80 Q ${mid} 150 ${to} 80`
    :`M ${from} 80 Q ${mid} 80 ${to} 80`;
  return {kind,credited,rod,path,bankX};
}
