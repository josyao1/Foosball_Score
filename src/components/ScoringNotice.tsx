import {Link} from 'react-router-dom';
import {useState} from 'react';
import type {Game, Rivalry} from '../lib/types';
import {playerName} from '../lib/types';
import {clock, creditedSide} from '../lib/stats';
import type {useGoalRecovery} from '../lib/useGoalRecovery';
import './scoring-notice.css';

type Props = {game:Game; rivalry:Rivalry; recovery:ReturnType<typeof useGoalRecovery>; otherScorer:boolean; busy:boolean};
export function ScoringNotice({game,rivalry,recovery,otherScorer,busy}:Props) {
  const {pending,conflict,failed,volatile,offline,resolve,retry}=recovery;
  const [review,setReview]=useState(false);
  const [dropping,setDropping]=useState<string|null>(null);
  const count=pending.length;
  if (!count && !offline && !otherScorer) return null;
  if(count && busy && !offline && !conflict && !otherScorer && !volatile) return null;
  const canMerge=!game.ended_at && !game.paused_at && !game.deleted_at && !offline;
  return <aside className="scoring-notice" aria-label="Scoring status">
    {otherScorer && <div>Another scoring screen is open. <Link to={'/game/'+game.id+'/watch'}>Watch instead</Link></div>}
    {count>0 ? <>
      <div role="status">
        <strong>{conflict ? 'Score changed elsewhere' : offline ? 'Offline' : failed ? 'Check your score' : 'Waiting to sync'}</strong>
        {' · '}{count} unsynced {count===1?'goal':'goals'}
        {!conflict && !offline && <button disabled={busy} onClick={retry}>Retry</button>}
        {!conflict && <button onClick={()=>setReview(!review)}>{review?'Close':'Review'}</button>}
      </div>
      {volatile && <p role="alert">Browser storage unavailable. Keep this tab open until goals sync.</p>}
      {(review || conflict) && <div className="scoring-review">
        <p>{conflict ? 'The scoreboard shows the shared score. Check for duplicates before adding these goals.' : 'These goals are included on this screen only.'}</p>
        <ol>{pending.map(g=><li key={g.id}>
          {clock(g.elapsed_ms)} · {playerName(rivalry,creditedSide(g))} · {g.rung} {g.flags.join(' ')}
          {dropping===g.id ? <>
            <button disabled={busy} onClick={()=>{setDropping(null);resolve({dropId:g.id});}}>Confirm drop</button>
            <button onClick={()=>setDropping(null)}>Cancel</button>
          </> : <button disabled={busy} onClick={()=>setDropping(g.id)}>Drop local copy</button>}
        </li>)}</ol>
        {conflict && canMerge && <button disabled={busy || pending.some(g=>g.id===dropping)} onClick={()=>resolve("merge")}>Add {count===1?'missing goal':'all '+count+' goals'}</button>}
      </div>}
    </> : offline && <div role="status">Offline · Goals will sync when you reconnect.</div>}
  </aside>;
}
