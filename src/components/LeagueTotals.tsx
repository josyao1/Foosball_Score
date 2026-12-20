import { trainingTime, type TrainingSession } from '../lib/training';
import { Activity, Swords, Target, Timer } from 'lucide-react';
import { playingTime, playingTimeLabel } from '../lib/stats';
import type { Game, Rivalry } from '../lib/types';
import './league-totals.css';

/** Shared by Home and Rivalries so both use the same all-time scope. */
export function LeagueTotals({ games, rivalries, training, home = false }: { games: Game[]; rivalries: Rivalry[]; training?:TrainingSession[]; home?: boolean }) {
  const active = rivalries.filter(r => !r.deleted_at);
  const parents = new Set(active.map(r => r.id));
  const completed = games.filter(g => g.ended_at && !g.deleted_at && parents.has(g.rivalry_id));
  const total = playingTimeLabel(playingTime(completed)+trainingTime(training));
  return <section className={home ? 'league-totals' : undefined} aria-label="All-time league totals">
    {home && <h2>All-time totals</h2>}
    <div className={home ? 'league-totals-grid' : 'overview-strip'}>
      <div><Swords size={19} aria-hidden="true"/><strong>{active.length.toLocaleString('en-US')}</strong><span>{active.length === 1 ? 'rivalry' : 'rivalries'}</span></div>
      <div><Activity size={19} aria-hidden="true"/><strong>{completed.length.toLocaleString('en-US')}</strong><span>{completed.length === 1 ? 'game' : 'games'}<span className="overview-detail"> played</span></span></div>
      <div><Target size={19} aria-hidden="true"/><strong>{completed.reduce((n, g) => n + g.goals.length, 0).toLocaleString('en-US')}</strong><span>goals<span className="overview-detail"> scored</span></span></div>
      <div aria-label={`${total} spent playing`} title="Completed games and training sessions, rounded to the nearest minute"><Timer size={19} aria-hidden="true"/><strong>{total}</strong><span className="overview-detail">spent playing</span></div>
    </div>
  </section>;
}
