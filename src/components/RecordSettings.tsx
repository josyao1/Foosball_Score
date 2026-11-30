import { useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useStore } from '../lib/store';
import { scorigami } from '../lib/scorigami';
import { featuredRecordGames, manualRecordGame, scorigamiRecords } from '../lib/scorigamiDiscoveries';
import type { OddityRecord } from '../lib/scorigamiDiscoveries';
import { GamePreview, labels, RecordIcon, valueLabel } from './ScorigamiDiscoveries';
import '../scorigami.css';
import './record-settings.css';

export function RecordSettings() {
  const store = useStore();
  const records = useMemo(() => scorigamiRecords(scorigami(store.games).completed), [store.games]);
  const choices = store.record_choices ?? [];
  const featured = featuredRecordGames(records, choices);
  const rivals = new Map(store.rivalries.map(r => [r.id, r]));
  const [pending, setPending] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const locked = useRef(false);
  async function choose(record: OddityRecord, gameId: string | null) {
    if (locked.current) return;
    locked.current = true; setPending(true); setError(''); setNotice('');
    try {
      await store.updateRecordChoice({id:record.id, revision:choices.find(c=>c.id===record.id)?.revision??0,
        game_id:gameId, record_value:gameId ? record.value : null});
      setNotice(`${labels[record.id]}: ${gameId ? 'featured game updated for everyone.' : 'automatic selection restored.'}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save the record choice.'); }
    finally { locked.current = false; setPending(false); }
  }
  return <section className="record-settings" aria-label="Record settings">
    <p>Choose the tied game shown on each Oddities card, for everyone. Picks apply to all-time records; a broken record or an ineligible game returns to automatic.</p>
    {(error || store.error) && <p role="alert" className="form-error">{error || store.error} <button className="text-button" disabled={pending} onClick={()=>void store.refresh()}>Refresh</button></p>}
    {notice && <p role="status">{notice}</p>}
    {store.loading ? <p>Loading records…</p> : <div className="record-settings-list">{records.map(record => {
      const choice = choices.find(c => c.id === record.id);
      const manual = manualRecordGame(record, choice);
      const current = featured[record.id];
      return <details className="record-settings-item" key={record.id}>
        <summary><RecordIcon id={record.id}/><span><strong>{record.id==='specials'?'Most special goals':labels[record.id]}</strong>
          <small>{current ? `${valueLabel(record)} · ${record.matches.length} ${record.matches.length===1?'game':'games'} · ${manual?'Manual':'Automatic'}` : 'No record yet'}</small></span><ChevronDown size={18} aria-hidden="true"/></summary>
        <div className="record-settings-body">
          {choice?.game_id && !manual && <p className="muted">The saved pick no longer shares this record. Showing the automatic pick.</p>}
          <button type="button" className="button secondary" disabled={pending || store.busy || !choice?.game_id} onClick={()=>void choose(record,null)}>Use automatic selection</button>
          {!record.matches.length ? <p>No qualifying game yet.</p> : <ul>{record.matches.map(match=><li key={match.game.id}>
            <GamePreview match={match} rivalry={rivals.get(match.game.rivalry_id)}/>
            {record.id==='specials' && <small>{record.value} of {match.game.goals.length} goals</small>}
            <div className="record-settings-choice"><small>{current?.game.id===match.game.id ? 'Showing now' : ''}</small>
              <button type="button" className="button secondary" disabled={pending || store.busy || manual?.game.id===match.game.id}
                onClick={()=>void choose(record,match.game.id)}>{manual?.game.id===match.game.id?'Selected':'Show this game'}</button></div>
          </li>)}</ul>}
        </div>
      </details>;
    })}</div>}
  </section>;
}
