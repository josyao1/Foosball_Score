import type { Player } from './types';
import { pacificDay } from './weeklyFeature';

export interface TrainingSession {
  id: string;
  players: string[];
  started_at: string;
  ended_at: string | null;
  paused_at: string | null;
  paused_ms: number;
  note_count: number;
  members_only?: boolean;
}
export interface TrainingNote { elapsed_ms: number; body: string }
export type TrainingAction = { playerId?: string } & (
  | { kind: 'start'; id: string; players: string[]; membersOnly?: boolean }
  | { kind: 'visibility'; id: string; membersOnly: boolean }
  | { kind: 'note'; id: string; body: string; noteId: string }
  | { kind: 'pause' | 'resume' | 'finish' | 'discard'; id: string });

export function elapsedTraining(s: TrainingSession, now = Date.now()) {
  const end = s.ended_at ?? s.paused_at;
  return Math.max(0, (end ? Date.parse(end) : now) - Date.parse(s.started_at) - s.paused_ms);
}

export function trainingHistory(sessions:TrainingSession[] = [], players:Player[]) {
  const roster=new Map(players.map(p=>[p.id,p]));
  return sessions.map(session=>{
    const members=session.players.map(id=>roster.get(id)).filter((p):p is Player=>!!p);
    const at=Date.parse(session.ended_at ?? session.started_at);
    return {session,members,at,day:pacificDay(at)};
  });
}

// The league gets one duration. Each participant gets the full duration.
// Like games, completed sessions belong to the period in which they finish.
export function trainingTime(sessions: TrainingSession[] = [], playerId?: string, since = -Infinity, now = Infinity) {
  let total = 0;
  for (const session of sessions) {
    if (!session.ended_at || (playerId && !session.players.includes(playerId))) continue;
    const end = Date.parse(session.ended_at);
    if (end >= since && end <= now) total += elapsedTraining(session);
  }
  return total;
}
