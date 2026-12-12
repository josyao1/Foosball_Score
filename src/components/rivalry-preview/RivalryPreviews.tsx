import { SearchField } from '../SearchField';
import { BackLink, usePageState } from '../PageHistory';
import { RivalryTime } from '../RivalryTime';
import { useMemo, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { useStore } from '../../lib/store';
import { useProfile } from '../../lib/profile';
import { displayTeams, matchesProfile } from '../../lib/participants';
import { playerAppearance } from '../../lib/playerAppearance';
import { gameScore, winner } from '../../lib/stats';
import { otherSide, type Player, type Side } from '../../lib/types';
import { PlayerJersey } from '../PlayerJersey';
import { buildEntries, rivalryPeople, sortEntries, type Entry } from './model';
import './rivalry-preview.css';

const views = [['matchups', 'Matchups'], ['grid', 'H2H grid']] as const;
const names = (people: Player[]) => people.map(p => p.name).join(' & ');
const date = (value: string) => Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Los_Angeles' }) : 'No games yet';
function Kits({ people }: { people: Player[] }) {
  return <span className="rp-kits">{people.map(p => <PlayerJersey key={p.id} name={p.name} appearance={playerAppearance(p)} decorative />)}</span>;
}
function Recent({ entry, compact = false }: { entry: Entry; compact?: boolean }) {
  const recent = compact && !entry.solo ? entry.recent.slice(-3) : entry.recent;
  if (!recent.length) return null;
  return <span className="rp-recent"><small>Last {recent.length}</small><span>{recent.map(g => {
    const side = winner(g), s = gameScore(g);
    return <span key={g.id} role="img" aria-label={side ? `${names(entry.members[side])} won` : 'Draw'} title={`${date(g.ended_at!)} · ${side ? `${names(entry.members[side])} won` : 'Draw'} · ${s.a}–${s.b}`}>
      {side ? <Kits people={entry.members[side]} /> : <span>—</span>}
    </span>;
  })}</span></span>;
}
function Matchup({ entry, profile }: { entry: Entry; profile: string | null }) {
  const left: Side = displayTeams(entry.rivalry, profile)[0].side;
  const right = otherSide(left), a = entry.stats.wins[left], b = entry.stats.wins[right];
  const total = a + b;
  const colors = (side: Side) => entry.members[side].map(p => playerAppearance(p).color);
  const paint = (side: Side) => `linear-gradient(90deg, ${colors(side).join(', ')}, ${colors(side).at(-1)})`;
  return <Link className="rp-matchup" to={`/rivalry/${entry.rivalry.id}`}>
    <span className="rp-matchup-meta"><span>{entry.members[left].length}v{entry.members[right].length}</span><RivalryTime ms={entry.stats.playingMs}/><span>{entry.live ? <b className="rp-live">Live</b> : entry.stats.completed ? date(entry.last) : 'Not played'}</span></span>
    <span className="rp-matchup-duel">
      <span className="rp-team"><Kits people={entry.members[left]} /><b>{names(entry.members[left])}</b></span>
      <span className="rp-record" aria-label={`${a}–${b} series wins`}><strong>{a}<span>–</span>{b}</strong></span>
      <span className="rp-team"><Kits people={entry.members[right]} /><b>{names(entry.members[right])}</b></span>
    </span>
    <span className="rp-balance" aria-hidden="true" style={{ '--rp-left': paint(left), '--rp-right': paint(right) } as CSSProperties}><i style={{ flex: total ? a : 1 }} /><i style={{ flex: total ? b : 1 }} /></span>
    <span className="rp-matchup-footer"><small>{entry.stats.completed} {entry.stats.completed === 1 ? 'game' : 'games'}{entry.stats.draws ? ` · ${entry.stats.draws} drawn` : ''}</small><Recent entry={entry} compact /><ArrowUpRight size={14} aria-hidden="true" /></span>
  </Link>;
}
function Matrix({ entries, people, profile }: { entries: Entry[]; people: Player[]; profile: string | null }) {
  const solo = entries.filter(e => e.solo);
  const roster = people.filter(p => solo.some(e => [...e.members.a, ...e.members.b].some(m => m.id === p.id)));
  const selected = roster.findIndex(p => matchesProfile(p, profile));
  if (selected > 0) roster.unshift(...roster.splice(selected, 1));
  const lookup = new Map<string, Entry>();
  for (const e of sortEntries(solo, 'played')) {
    const key = [e.members.a[0].id, e.members.b[0].id].sort().join('|');
    if (!lookup.has(key)) lookup.set(key, e);
  }
  return <section className="rp-matrix-section"><div className="rp-key"><span data-tone="ahead">Ahead</span><span data-tone="even">Level</span><span data-tone="behind">Behind</span></div>
    <div className="rp-matrix-scroll" role="region" aria-label="Singles head-to-head records" tabIndex={0}><table className="rp-matrix" aria-label="1v1 records: row player’s wins and losses"><thead><tr><th scope="col">Player <span>vs →</span></th>{roster.map(p => <th scope="col" key={p.id}><Kits people={[p]} /><b>{p.name}</b></th>)}</tr></thead><tbody>{roster.map(p => <tr key={p.id}><th scope="row"><Kits people={[p]} /><b>{p.name}</b></th>{roster.map(q => {
      if (p.id === q.id) return <td className="rp-self" key={q.id}><span aria-label="Same player">·</span></td>;
      const e = lookup.get([p.id, q.id].sort().join('|'));
      if (!e || !e.stats.completed) return <td key={q.id}><span className="rp-unplayed" aria-label="Not played">—</span></td>;
      const side = e.members.a[0].id === p.id ? 'a' : 'b', a = e.stats.wins[side], b = e.stats.wins[otherSide(side)];
      return <td key={q.id}><Link data-tone={a > b ? 'ahead' : a < b ? 'behind' : 'even'} to={`/rivalry/${e.rivalry.id}`} aria-label={`${p.name} vs ${q.name}: ${a} wins, ${b} losses${e.stats.draws ? `, ${e.stats.draws} draws` : ''}`}><strong>{a}–{b}</strong>{e.stats.draws > 0 && <small>{e.stats.draws} drawn</small>}</Link></td>;
    })}</tr>)}</tbody></table></div>{!roster.length && <p className="rp-empty">No 1v1 rivalries yet.</p>}</section>;
}
export default function RivalryPreviews() {
  const { rivalries, games } = useStore(), profile = useProfile();
  const [params, setParams] = useSearchParams();
  const view = (params.get('view') ?? params.get('preview')) === 'grid' ? 'grid' : 'matchups';
  const [query, setQuery] = usePageState('query',''), [scope, setScope] = usePageState('scope','all'), [sort, setSort] = usePageState('sort','played');
  const entries = useMemo(() => buildEntries(rivalries, games), [rivalries, games]);
  const people = useMemo(() => rivalryPeople(entries), [entries]);
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const filtered = entries.filter(e => {
    const members = [...e.members.a, ...e.members.b];
    return terms.every(t => names(members).toLowerCase().includes(t)) && (scope !== 'mine' || members.some(p => matchesProfile(p, profile))) && (scope !== 'solo' || e.solo) && (scope !== 'team' || !e.solo);
  });
  const ordered = sortEntries(filtered, sort, profile);
  function chooseView(id: string) { const next = new URLSearchParams(params); next.delete('preview'); next.set('view', id); setParams(next, { replace: true }); }
  return <div className="rp-preview">
    <BackLink className="rp-back" to="/rivalries">Featured rivalries</BackLink>
    <header className="rp-page-heading"><h1>All rivalries<span>{entries.length}</span></h1></header>
    <nav className="rp-views" aria-label="Rivalry views">{views.map(([id, label]) => <button key={id} aria-pressed={view === id} onClick={() => chooseView(id)}>{label}</button>)}</nav>
    {view === 'grid' ? <Matrix key={profile} entries={entries} people={people} profile={profile} /> : <>
      <div className="rp-tools"><nav aria-label="Filter matchups">{[['all', 'All'], ...(profile ? [['mine', 'Mine']] : []), ['solo', '1v1'], ['team', 'Teams']].map(([id, label]) => <button key={id} aria-pressed={scope === id} onClick={() => setScope(id)}>{label}</button>)}</nav>
        <SearchField className="rp-search" label="Search matchups" placeholder="Find a matchup" value={query} onChange={setQuery}/>
        <select aria-label="Sort rivalries" value={sort} onChange={e => setSort(e.target.value)}><option value="played">Most played</option><option value="closest">Closest · 5+ games</option><option value="recent">Recently played</option></select>
      </div>
      {ordered.length>0 && <h2 className="rp-series-label">Series wins</h2>}
      <div className="rp-matchups">{ordered.map(e => <Matchup key={e.rivalry.id} entry={e} profile={profile} />)}</div>
      {!ordered.length && <div className="rp-empty" role="status"><p>No rivalries match these filters.</p>
        <button type="button" className="text-button" onClick={()=>{setQuery('');setScope('all');setSort('played');}}>Reset filters</button></div>}
    </>}
  </div>;
}
