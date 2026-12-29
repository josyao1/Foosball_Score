import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ListOrdered, RotateCcw } from 'lucide-react';
import { useStore } from '../lib/store';
import { bracket, type Tournament } from '../lib/tournaments';
import { alignSoloSeeds } from '../lib/tournamentSeeding';
import { isTournamentScheduled, tournamentStartLabel } from '../lib/tournamentSchedule';
import { ConfirmDialog, Dialog } from './Dialog';
import { TournamentSeedList } from './TournamentSeedList';
import '../pages/tournaments.css';

type Correction = { updated: Tournament; matchup: string; round: string };

function BracketOrder({initial, locked, close, saved}:{
  initial:Tournament; locked:boolean; close:()=>void; saved:()=>void;
}) {
  const {saveTournament,busy,players}=useStore();
  const [entries,setEntries]=useState(initial.entries);
  const [error,fail]=useState('');
  const at=Date.parse(initial.starts_at ?? initial.created);
  const aligned=initial.seeding==='Elo' && !initial.doubles ? alignSoloSeeds(initial.entries,at,players?.find(p=>p.seasonOnePromoted)?.id) : null;
  const changed=entries.some((e,i)=>e.id!==initial.entries[i].id);
  const alignedOrder=aligned?.every((e,i)=>e.id===entries[i].id);
  const canAlign=aligned && aligned.some((e,i)=>e.id!==initial.entries[i].id);
  const names=new Map(entries.map(e=>[e.id,e.name]));
  const openers=new Map<string,string>();
  for(const m of bracket({...initial,entries},[]).matches) {
    if(m.group!=='Winners' || m.column!==1)continue;
    if(m.a)openers.set(m.a,m.b?'vs '+names.get(m.b):'First-round bye');
    if(m.b)openers.set(m.b,m.a?'vs '+names.get(m.a):'First-round bye');
  }
  function move(from:number,to:number) {
    if(from===to || busy || locked)return;
    const list=[...entries];
    list.splice(to,0,...list.splice(from,1));
    setEntries(list);
  }
  async function save() {
    if(!changed || locked || busy)return;
    try {
      await saveTournament({...initial,entries,seeding:alignedOrder?'Elo':'Manual'});
      saved();
    } catch(e) { fail(e instanceof Error ? e.message : 'Could not save bracket order.'); }
  }
  return <Dialog title="Edit bracket order" className="cup-editor" onClose={close} dismissible={!busy}>
    <div className="cup backlog-order">
      <h3>{initial.name}</h3>
      {locked ? <p role="alert">This bracket has changed or play has started. Close and reopen to check the draw.</p> : <>
        <div className="cup-editor-tools">
          <small>Seed · First round</small>
          {canAlign && <button className="text-button" disabled={busy || alignedOrder} onClick={()=>setEntries(aligned)}>Apply Elo groups</button>}
        </div>
        <TournamentSeedList entries={entries} move={move} openers={openers}/>
      </>}
      <footer className="cup-footer">
        {error && <p role="alert">{error}</p>}
        <button className="text-button" disabled={busy} onClick={close}>{locked?'Close':'Cancel'}</button>
        {!locked && <button className="button primary" disabled={!changed || busy} onClick={save}>Save order</button>}
      </footer>
    </div>
  </Dialog>;
}

export function TournamentSettings() {
  const { tournaments = [], allGames, saveTournament, busy } = useStore();
  const [pending, setPending] = useState<Correction | null>(null);
  const [editing, edit] = useState<Tournament | null>(null);
  const [notice, setNotice] = useState('');
  const started = new Set(allGames.map(g=>g.tournament?.id));
  const available = tournaments.filter(t => !t.deleted_at && !t.cancelled)
    .sort((a,b) => b.created.localeCompare(a.created));
  const editable = available.filter(t => !started.has(t.id) && !Object.keys(t.forfeits).length);
  const cups = available.filter(t => Object.keys(t.forfeits).length);

  return <section aria-label="Tournament management">
    <h2>Tournament management</h2>
    {notice && <p role="status" className="backlog-notice">{notice}</p>}
    <section aria-label="Bracket order">
      <h3>Bracket order</h3>
      {editable.length ? <div className="backlog-list">{editable.map(t=>
        <article className="backlog-entry backlog-entry-head backlog-draw" key={t.id}>
          <div>
            <h3><Link to={'/tournaments/'+t.id}>{t.name} ↗</Link></h3>
            <small className="muted">{t.entries.length} {t.doubles?'teams':'players'} · {isTournamentScheduled(t)?tournamentStartLabel(t.starts_at!):'Ready to play'}</small>
          </div>
          <div className="backlog-actions">
            <button className="button secondary" disabled={busy} onClick={()=>{setNotice('');edit(t);}}>
              <ListOrdered size={16} aria-hidden="true"/> Edit order
            </button>
          </div>
        </article>
      )}</div> : <p className="muted">No unplayed brackets. The order locks after the first game or forfeit.</p>}
    </section>
    {editing && <BracketOrder initial={editing} locked={!editable.some(t=>t.id===editing.id && t.revision===editing.revision)}
      close={()=>edit(null)} saved={()=>{setNotice('Bracket order saved for '+editing.name+'.');edit(null);}}/>}
    <h3>Forfeits</h3>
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
