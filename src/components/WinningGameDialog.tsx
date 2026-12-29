import { isPlayoff } from '../lib/promotion';
import { playoffState, startPlayoffGame } from '../lib/playoffSeries';
import { SEASON_ONE_START } from '../lib/seasonDates';
import { canScramble, freshGame, kitOrder, liveMatch, repeatSetup } from '../lib/gameStart';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Flag, Play, RotateCcw, Shuffle, Undo2 } from 'lucide-react';
import { SlackNotificationChoice } from './SlackNotificationChoice';
import { Dialog } from './Dialog';
import { useStore } from '../lib/store';
import { removeGoal } from '../lib/mutations';
import { orderedGoals, gameScore } from '../lib/stats';
import { sidePlayers } from '../lib/participants';
import { playerName } from '../lib/types';
import type { Game, Rivalry } from '../lib/types';
import './winning-game.css';

export function WinningGameDialog({snapshot,rivalry,onClose,onRematch,onScramble,notifySlack,onNotifySlackChange,autoFinishSeconds}: {
 onScramble:()=>void;
 autoFinishSeconds?:number|null;
 notifySlack:boolean; onNotifySlackChange:(checked:boolean)=>void;
 snapshot:Game; rivalry:Rivalry; onClose:(game:Game)=>void; onRematch:(game:Game, created:boolean)=>void;
}) {
 const store = useStore();
 const latestStore = useRef(store);
 useLayoutEffect(() => { latestStore.current = store; });
 const [pending,setPending] = useState<'undo'|'finish'|'rematch'|'scramble'|null>(null);
 const [error,setError] = useState('');
 const locked = useRef(false);
 const mounted = useRef(false);
 useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
 const nextGame = useRef<Game|null>(null);
 const current = (store.allGames??store.games).find(game => game.id === snapshot.id);
 const saved = !!current?.ended_at;
 const stale = !current || (!saved && current.revision !== snapshot.revision);
 const shown = saved ? current! : snapshot;
 const scores = gameScore(shown);
 const [black,white] = kitOrder(shown);
 const leader = scores.a > scores.b ? 'a' : 'b';
 const playoff = isPlayoff(shown) ? playoffState(store,{...shown,ended_at:shown.ended_at??new Date().toISOString()}) : undefined;
 const advance = playoff && !playoff.winner && Date.now()<SEASON_ONE_START;
 const busy = pending !== null || store.busy;

 async function act(action:'undo'|'finish'|'rematch'|'scramble') {
  if (locked.current || latestStore.current.busy) return;
  locked.current = true;
  setPending(action);
  setError('');
  try {
   let game = (latestStore.current.allGames??latestStore.current.games).find(g => g.id === snapshot.id);
   if (!game) throw new Error('This game was removed. Close this popup to refresh.');
   if (!game.ended_at && game.revision !== snapshot.revision)
    throw new Error('The score changed on another device. Review the latest score first.');
   if (action === 'undo') {
    if (game.ended_at) throw new Error('This game is already finished. Edit its goals on the result page.');
    const last = orderedGoals(snapshot.goals).at(-1)!;
    const updated = await latestStore.current.saveGame(removeGoal(game,snapshot.revision,last.id));
    if (mounted.current) onClose(updated);
    return;
   }
   if (!game.ended_at) {
    const end = Math.max(Date.now(), ...game.goals.map(goal => Date.parse(goal.occurred_at)));
    game = await latestStore.current.saveGame({...game,ended_at:new Date(end).toISOString()}, {notifySlack});
   }
   if (!mounted.current) return;
   if (action === 'scramble') { onScramble(); return; }
   if (action === 'finish') { onClose(game); return; }
   // Finishing and creating are separate guarded saves. If creation fails, the
   // result remains saved and this dialog offers a retry without finishing twice.
   if (isPlayoff(game)) {
    const next = await startPlayoffGame(latestStore.current,game.tournament!.number+1,game);
    if(mounted.current)onRematch(next.game,next.created);
    return;
   }
   const active = liveMatch(latestStore.current.allGames ?? latestStore.current.games, rivalry.id, snapshot.id);
   if (active) { onRematch(active,false); return; }
   nextGame.current ??= freshGame(rivalry, repeatSetup(rivalry,game).rosters);
   const created = await latestStore.current.saveGame(nextGame.current);
   if (mounted.current) onRematch(created,created.id === nextGame.current.id);
  } catch (e) {
   if (mounted.current) setError(e instanceof Error ? e.message : 'Could not save. Please try again.');
  } finally {
   locked.current = false;
   if (mounted.current) setPending(null);
  }
 }
 return <Dialog title={saved ? 'Game saved' : 'Winning score'} onClose={() => onClose(shown)} dismissible={!busy}>
  <div className="winning-game-score" aria-label={`${playerName(rivalry,black)} ${scores[black]}, ${playerName(rivalry,white)} ${scores[white]}`}>
   <div><span>{playerName(rivalry,black)}</span><strong>{scores[black]}</strong></div>
   <span aria-hidden="true">–</span>
   <div><span>{playerName(rivalry,white)}</span><strong>{scores[white]}</strong></div>
  </div>
  <p className="winning-game-copy">{playoff?.winner ? playoff.winner.name+(saved?' earns the D1 spot!':' wins the D1 spot with this result.') : saved ? 'Result saved. Ready for another?' : `${playerName(rivalry,leader)} ${sidePlayers(rivalry,leader).length > 1 ? 'have' : 'has'} the winning score.`}</p>
  {!saved && !stale && autoFinishSeconds != null && <p className="muted">{autoFinishSeconds > 0 ? `Auto-finishing in ${autoFinishSeconds}s if the score stays final.` : "Finishing when ready…"}</p>}
  {stale && <p className="form-error" role="status">This game changed. Close this popup to review the latest score.</p>}
  {error && <p className="form-error" role="alert">{error}</p>}
  {!saved && <SlackNotificationChoice checked={notifySlack} onChange={onNotifySlackChange} disabled={busy || stale}/>}
  <div className="winning-game-actions" aria-busy={busy}>
   {!saved && <>
    <button type="button" className="button secondary" disabled={busy || stale} onClick={() => void act('undo')}><Undo2 size={17} aria-hidden="true"/>{pending === 'undo' ? 'Undoing…' : 'Undo goal'}</button>
    <button type="button" autoFocus className="button secondary" disabled={busy} onClick={() => onClose(snapshot)}><Play size={17} aria-hidden="true"/>{stale ? 'Review score' : 'Keep playing'}</button>
   </>}
   <button type="button" className="button secondary" disabled={busy || stale} onClick={() => saved ? onClose(shown) : void act('finish')}><Flag size={17} aria-hidden="true"/>{pending === 'finish' ? 'Saving…' : saved ? 'View result' : 'Finish game'}</button>
   {advance&&<button type="button" className="button primary" disabled={busy||stale} onClick={()=>void act('rematch')}><Play size={17} aria-hidden="true"/>{pending==='rematch'?'Starting…':(saved?'Play game ':'Finish & play game ')+playoff.next}</button>}
   {!snapshot.tournament&&<button type="button" className="button primary" disabled={busy || stale} onClick={() => void act('rematch')}><RotateCcw size={17} aria-hidden="true"/>{pending === 'rematch' ? 'Starting…' : saved ? 'Start rematch' : 'Finish & rematch'}</button>}
   {!snapshot.tournament && canScramble(rivalry) && <button type="button" className="button secondary winning-scramble" disabled={busy || stale} onClick={() => void act('scramble')}>
    <Shuffle size={17} aria-hidden="true"/>{pending === 'scramble' ? 'Saving…' : saved ? 'Scramble teams' : 'Finish & scramble teams'}
   </button>}
  </div>
 </Dialog>;
}
