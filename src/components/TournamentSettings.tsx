import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import { useStore } from '../lib/store';
import { bracket, type Tournament } from '../lib/tournaments';
import { ConfirmDialog } from './Dialog';

type Correction = { updated: Tournament; matchup: string; round: string };

export function TournamentSettings() {
  const { tournaments = [], allGames, saveTournament, busy } = useStore();
  const [pending, setPending] = useState<Correction | null>(null);
  const [notice, setNotice] = useState('');
  const cups = tournaments.filter(t => !t.deleted_at && !t.cancelled && Object.keys(t.forfeits).length)
    .sort((a,b) => b.created.localeCompare(a.created));

  return <section aria-label="Tournament management">
    <h2>Tournament management</h2>
    {notice && <p role="status" className="backlog-notice">{notice}</p>}
    {!cups.length && <p className="muted">No forfeited series.</p>}
    {cups.map(t => {
      const games = allGames.filter(g => g.tournament?.id === t.id);
      const { matches } = bracket(t, games);
      const name = (id: string) => t.entries.find(e => e.id === id)!.name;
      return <section key={t.id} className="backlog-forfeits">
        <h3><Link to={'/tournaments/' + t.id}>{t.name} ↗</Link></h3>
        <div className="backlog-list">
          {matches.filter(m => m.forfeit).reverse().map(m => {
            const matchup = name(m.a!) + ' vs ' + name(m.b!);
            const updated = { ...t, forfeits: { ...t.forfeits } };
            delete updated.forfeits[m.id];
            // Rebuild both brackets, including byes and any grand-final reset.
            let locked = false;
            try { bracket(updated, games); } catch { locked = true; }
            return <article className="backlog-entry backlog-entry-head" key={m.id}>
              <div>
                <small className="muted">{m.round}{m.games.length > 0 && ' · Series ' + m.wins.join('–')}</small>
                <p><strong>{matchup}</strong></p>
                <small>{name(m.forfeit!)} forfeited</small>
                {locked && <p className="muted">A later game or forfeit depends on this result.</p>}
              </div>
              <div className="backlog-actions">
                <button className="button secondary" disabled={locked || busy}
                  onClick={() => setPending({ updated, matchup, round: m.round })}>
                  <RotateCcw size={15} aria-hidden="true"/> Unforfeit
                </button>
              </div>
            </article>;
          })}
        </div>
      </section>;
    })}
    {pending && <ConfirmDialog title="Reopen this series?"
      description={pending.updated.name + ' · ' + pending.round + ' · ' + pending.matchup + '. This removes the forfeit and updates the bracket. Played games and Elo stay unchanged.'}
      confirm="Unforfeit" onClose={() => setPending(null)}
      onConfirm={async () => {
        await saveTournament(pending.updated);
        setNotice(pending.matchup + ' reopened in ' + pending.updated.name + '.');
      }}/>}
  </section>;
}
