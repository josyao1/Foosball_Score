import { useEffect, useState } from 'react';
import { ArrowUpRight, SkipForward } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../lib/store';
import { useAvailabilityDate } from '../lib/playerAvailability';
import { daily } from '../lib/dailyShotTables';
import { loadDailyShotBoard, skipDailyShot, type DailyShotBoard } from '../lib/dailyShotResults';
import { ConfirmDialog } from './Dialog';

export function DailyShotSettings() {
  const day = useAvailabilityDate();
  return <TableSettings key={day} day={day} />;
}

function TableSettings({ day }: { day: string }) {
  const { cloud } = useStore();
  const [board, setBoard] = useState<DailyShotBoard>();
  const [confirm, setConfirm] = useState(false);
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setFailed(false);
    loadDailyShotBoard(day, cloud).then(
      data => { if (active) setBoard(data); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [day, cloud, retry]);

  if (failed) return <p role="alert">Couldn’t load Daily Shot. <button className="text-button" onClick={() => setRetry(n => n + 1)}>Retry</button></p>;
  if (!board) return <p role="status">Loading Daily Shot…</p>;
  const next = daily(day, board.skips + 1).formation;
  const count = board.rows.length;
  return <section aria-label="Daily Shot management">
    <div className="backlog-list">
      <div className="backlog-entry backlog-entry-head backlog-shot">
        <div>
          <h3><Link to="/daily-shot">Daily Shot <ArrowUpRight size={15} aria-hidden="true" /></Link></h3>
          <p>{daily(day, board.skips).formation} · {count} {count === 1 ? 'finish' : 'finishes'}</p>
          {board.local && <small className="muted">Local preview</small>}
        </div>
        <div className="backlog-actions">
          <button className="button secondary" onClick={() => setConfirm(true)}>
            <SkipForward size={16} aria-hidden="true" /> Skip table
          </button>
        </div>
      </div>
    </div>
    {notice && <p className="backlog-notice" role="status">{notice}</p>}
    {confirm && <ConfirmDialog
      title={'Skip to ' + next + '?'}
      description={'Move the rotation forward one day ' + (board.local ? 'on this device' : 'for everyone') + '. Everyone gets five fresh possessions. Previous finishes stay saved separately.'}
      confirm="Skip table"
      onClose={() => setConfirm(false)}
      onConfirm={async () => {
        const updated = await skipDailyShot(day, cloud, board.skips);
        setBoard(updated);
        setNotice(daily(day, updated.skips).formation + ' is now in play.');
      }}
    />}
  </section>;
}
