import { useRivalrySeason } from '../SeasonSwitch';
import { seasonRivalries } from '../../lib/seasons';
import { matchupSearch } from '../../lib/matchupSearch';
import { SearchField } from '../SearchField';
import { BackLink, usePageState } from '../PageHistory';
import { RivalryTicket } from '../views/RivalryViews';
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useStore } from '../../lib/store';
import { useProfile } from '../../lib/profile';
import { matchesProfile } from '../../lib/participants';
import { playerAppearance } from '../../lib/playerAppearance';
import { otherSide, type Player } from '../../lib/types';
import { PlayerJersey } from '../PlayerJersey';
import { buildEntries, rivalryPeople, sortEntries, type Entry } from './model';
import './rivalry-preview.css';

const views = [['matchups', 'Matchups'], ['grid', 'H2H grid']] as const;
function Kits({ people }: { people: Player[] }) {
  return <span className="rp-kits">{people.map(p => <PlayerJersey key={p.id} name={p.name} appearance={playerAppearance(p)} decorative />)}</span>;
}
function Matrix({ entries, people, profile, seasonQuery }: { seasonQuery: string; entries: Entry[]; people: Player[]; profile: string | null }) {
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
      return <td key={q.id}><Link data-tone={a > b ? 'ahead' : a < b ? 'behind' : 'even'} to={`/rivalry/${e.rivalry.id}${seasonQuery}`} aria-label={`${p.name} vs ${q.name}: ${a} wins, ${b} losses${e.stats.draws ? `, ${e.stats.draws} draws` : ''}`}><strong>{a}–{b}</strong>{e.stats.draws > 0 && <small>{e.stats.draws} drawn</small>}</Link></td>;
    })}</tr>)}</tbody></table></div>{!roster.length && <p className="rp-empty">No 1v1 rivalries yet.</p>}</section>;
}
export default function RivalryPreviews() {
  const { rivalries, games } = useStore(), profile = useProfile();
  const { season, seasonMenu, seasonQuery } = useRivalrySeason();
  const [params, setParams] = useSearchParams();
  const view = (params.get('view') ?? params.get('preview')) === 'grid' ? 'grid' : 'matchups';
  const [query, setQuery] = usePageState('query',''), [scope, setScope] = usePageState('scope','all'), [sort, setSort] = usePageState('sort','played');
  const entries = useMemo(() => {
    const scoped = seasonRivalries(rivalries, games, season);
    return buildEntries(scoped.rivalries, scoped.games, profile);
  }, [rivalries, games, profile, season]);
  const people = useMemo(() => rivalryPeople(entries), [entries]);
  const matches = matchupSearch(query);
  const filtered = entries.filter(e => {
    const members = [...e.members.a, ...e.members.b];
    return matches(e.rivalry) && (scope !== 'mine' || members.some(p => matchesProfile(p, profile))) && (scope !== 'solo' || e.solo) && (scope !== 'team' || !e.solo);
  });
  const ordered = sortEntries(filtered, sort, profile);
  function chooseView(id: string) { const next = new URLSearchParams(params); next.delete('preview'); next.set('view', id); setParams(next, { replace: true }); }
  return <div className="rp-preview">
    <div className="rivalry-return"><BackLink className="rp-back" to={'/rivalries' + seasonQuery}>Featured rivalries</BackLink>{seasonMenu}</div>
    <header className="rp-page-heading"><h1>All rivalries<span>{entries.length}</span></h1></header>
    <nav className="rp-views" aria-label="Rivalry views">{views.map(([id, label]) => <button key={id} aria-pressed={view === id} onClick={() => chooseView(id)}>{label}</button>)}</nav>
    {!entries.length && season !== 'all' ? <p className="rp-empty" role="status">No completed matchups in Season {season} yet.</p>
      : view === 'grid' ? <Matrix seasonQuery={seasonQuery} key={profile} entries={entries} people={people} profile={profile} /> : <>
      <div className="rp-tools"><nav aria-label="Filter matchups">{[['all', 'All'], ...(profile ? [['mine', 'Mine']] : []), ['solo', '1v1'], ['team', 'Teams']].map(([id, label]) => <button key={id} aria-pressed={scope === id} onClick={() => setScope(id)}>{label}</button>)}</nav>
        <SearchField className="rp-search" label="Search matchups" placeholder="A vs B or A & B" value={query} onChange={setQuery}/>
        <select aria-label="Sort rivalries" value={sort} onChange={e => setSort(e.target.value)}><option value="played">Most played</option><option value="closest">Closest · 5+ games</option><option value="recent">Recently played</option></select>
      </div>
      {ordered.length>0 && <section className="rv-views" aria-label="Rivalry matchups">
        <h2 className="rp-series-label">Series wins</h2>
        <div className="rv-highlights">{ordered.map(e => <RivalryTicket seasonQuery={seasonQuery} key={e.rivalry.id} entry={e} />)}</div>
      </section>}
      {!ordered.length && <div className="rp-empty" role="status"><p>No rivalries match these filters.</p>
        <button type="button" className="text-button" onClick={()=>{setQuery('');setScope('all');setSort('played');}}>Reset filters</button></div>}
    </>}
  </div>;
}
