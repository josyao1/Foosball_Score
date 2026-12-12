import type {Game, Goal, Side, Rivalry} from './types';
import {RUNGS} from './types';

// Keep each scoring tab independent, even when two tabs open the same match.
export function sessionValue<T>(key:string):T|null {
  try { return JSON.parse(sessionStorage.getItem(key) ?? 'null'); }
  catch { return null; }
}
export function saveSession(key:string,value:unknown) {
  try {
    if (value == null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

export type GoalBatch = {revision:number; goals:Goal[]};
export type ScoringAction =
  | {kind:'goal'; goal:Goal; editing:boolean; table:boolean; revision:number}
  | {kind:'finish'|'undo'|'discard'|'remove'; revision:number; goalId?:string};

export function scoringKey(game:Game) {
  return 'tabletalk.scoring.v1:'+game.id+':'+Date.parse(game.started_at);
}

function validGoal(g:Goal) {
  return !!g && typeof g.id==='string' && RUNGS.includes(g.rung) && ['a','b'].includes(g.actor_side)
    && Array.isArray(g.flags) && g.flags.every(flag=>['dunk','bank','own_goal'].includes(flag))
    && Number.isFinite(g.elapsed_ms) && g.elapsed_ms>=0 && Number.isFinite(Date.parse(g.occurred_at));
}
export function readBatch(key:string) {
  const batch=sessionValue<GoalBatch>(key);
  return batch && Number.isInteger(batch.revision) && Array.isArray(batch.goals) && batch.goals.length &&
    batch.goals.every(validGoal) && new Set(batch.goals.map(g=>g.id)).size===batch.goals.length ? batch : null;
}
export function readAction(game:Game) {
  const action=sessionValue<ScoringAction>(scoringKey(game)+':action');
  if (!action || !Number.isInteger(action.revision) || game.ended_at || game.deleted_at) return null;
  if (action.kind==='goal' && validGoal(action.goal)) {
    const saved=game.goals.find(g=>g.id===action.goal.id);
    if (action.editing ? !saved || action.revision!==game.revision : saved) return null;
    if (readBatch(scoringKey(game))?.goals.some(g=>g.id===action.goal.id)) return null;
    return action;
  }
  return action.revision===game.revision && ['finish','undo','discard','remove'].includes(action.kind) ? action : null;
}

export function savedNear(context:string, fallback:Side) {
  const saved=sessionValue<Side>('tabletalk.near:'+context);
  return saved==='a' || saved==='b' ? saved : fallback;
}

// Only score events can be observed reliably on older games. This is a hint,
// never permission to end, delete, or otherwise change a game.
export function idleMinutes(game:Game, now:number) {
  const last=Math.max(Date.parse(game.started_at)+(game.paused_ms??0),game.paused_at ? Date.parse(game.paused_at) : 0,
    ...game.goals.map(g=>Date.parse(g.occurred_at)));
  return Math.floor((now-last)/60000);
}

// Only the last live scorer route needs a fallback if the initial shared read fails.
export function lastScoringScreen(id?:string) {
  if (!id) return null;
  const saved=sessionValue<{game:Game;rivalry:Rivalry}>('tabletalk.last-scorer');
  return saved?.game?.id===id && !saved.game.ended_at && !saved.game.deleted_at &&
    saved.rivalry?.id===saved.game.rivalry_id && Array.isArray(saved.game.goals) ? saved : null;
}
