import { ChevronDown, Pencil, Trash2 } from 'lucide-react';
import { GoalBall, GOAL_LABELS, goalKind } from './GoalBall';
import { goalPlayer, sidePlayers } from '../lib/participants';
import { clock, creditedSide, orderedGoals } from '../lib/stats';
import { playerName, type Game, type Goal, type Rivalry } from '../lib/types';
import './manage-goals.css';

export function ManageGoals({game,rivalry,disabled,onEdit,onRemove}:{game:Game;rivalry:Rivalry;disabled:boolean;onEdit:(goal:Goal)=>void;onRemove:(goal:Goal)=>void}){
 const tally={...(game.tournament?.start??{a:0,b:0})};
 const rows=orderedGoals(game.goals).map((goal,index)=>{
  tally[creditedSide(goal)]++;
  const actor=sidePlayers(rivalry,goal.actor_side).find(p=>p.id===goalPlayer(goal,rivalry));
  return {goal,number:index+1,actor:actor?.name??playerName(rivalry,goal.actor_side),score:`${tally.a}–${tally.b}`};
 }).reverse();
 return <details className="manage-goals">
  <summary><ChevronDown size={16} aria-hidden="true"/><span>Manage goals</span><small>{rows.length}</small></summary>
  {rows.length?<ol className="manage-goal-list" aria-label="Manage goal history">{rows.map(({goal,number,actor,score})=><li key={goal.id}>
   <GoalBall flags={goal.flags} size={24}/>
   <div className="manage-goal-description"><strong>{actor}</strong><span>{GOAL_LABELS[goalKind(goal.flags)]} · {goal.rung} · {clock(goal.elapsed_ms)}</span>{goal.flags.includes('own_goal')&&<small>Point to {playerName(rivalry,creditedSide(goal))}</small>}</div>
   <strong className="manage-goal-score" aria-label={`Score after goal ${number}: ${score}`}>{score}</strong>
   <div className="manage-goal-actions">
    <button type="button" disabled={disabled} onClick={()=>onEdit(goal)} aria-label={`Edit goal ${number} by ${actor}`}><Pencil size={15} aria-hidden="true"/><span>Edit</span></button>
    <button type="button" disabled={disabled} onClick={()=>onRemove(goal)} aria-label={`Delete goal ${number} by ${actor}`}><Trash2 size={15} aria-hidden="true"/></button>
   </div>
  </li>)}</ol>:<p>No goals recorded yet.</p>}
 </details>;
}
