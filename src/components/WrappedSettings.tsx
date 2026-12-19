import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ArrowUpRight, BookOpen } from 'lucide-react';
import { divisionQualifiers, MIN_DIVISION_SOLOS } from '../lib/divisionRecords';
import { allPlayers } from '../lib/participants';
import { playerAppearance } from '../lib/playerAppearance';
import { SEASON_ONE_START } from '../lib/seasons';
import { useStore } from '../lib/store';
import { gameDate } from '../lib/time';
import type { Player } from '../lib/types';
import type { League } from '../wrapped/league';
import { beginReview } from '../wrapped/backlogPreview';
import { PlayerJersey } from './PlayerJersey';

export function WrappedSettings(){
  const {games,rivalries,players,cloud}=useStore();
  // The local Wrapped server has its own read-only league, separate from the demo store.
  const local=import.meta.env.DEV&&!cloud;
  const [snapshot,setSnapshot]=useState<Player[]|null|undefined>(local?undefined:null);
  useEffect(()=>{
    if(!local)return;
    const controller=new AbortController();
    fetch('/league-data.json?roster',{signal:controller.signal}).then(async response=>{
      if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))return null;
      const data:League=await response.json();
      return data.players.filter(p=>data.lineup.includes(p.name)).sort((a,b)=>a.name.localeCompare(b.name));
    }).catch(()=>null).then(players=>{
      if(!controller.signal.aborted)setSnapshot(players);
    });
    return ()=>controller.abort();
  },[local]);
  const roster=useMemo(()=>{
    if(snapshot!==null)return snapshot;
    const qualified=divisionQualifiers(games,rivalries,Math.min(Date.now(),SEASON_ONE_START-1));
    return allPlayers(rivalries,players).filter(p=>qualified.has(p.id)).sort((a,b)=>a.name.localeCompare(b.name));
  },[games,rivalries,players,snapshot]);
  if(!roster)return <p role="status">Loading Wrapped previews…</p>;
  const base='/wrapped.html?from=backlog'+(snapshot?'&snapshot':'');
  return <section className="backlog-wrapped">
    <h2>Season 0 Wrapped</h2>
    <p>{snapshot?'Local season snapshot. ':'Previews update as games finish. '}Opens {gameDate(SEASON_ONE_START)} at midnight Pacific.</p>
    <a className="backlog-league-book" href={base+'&league'} onClick={beginReview}>
      <BookOpen size={23}/> League Wrapped <ArrowUpRight size={18}/>
    </a>
    <h3>Player previews <small>{roster.length}</small></h3>
    <div className="backlog-books">
      {roster.map(p=><a key={p.id} style={{'--kit':playerAppearance(p).color} as CSSProperties}
        href={base+'&id='+encodeURIComponent(p.id)} onClick={beginReview}>
        <PlayerJersey name={p.name} appearance={p.appearance??undefined} decorative/>{p.name}<ArrowUpRight size={16}/>
      </a>)}
    </div>
    {!roster.length&&<p>Player previews appear after {MIN_DIVISION_SOLOS} eligible singles games.</p>}
  </section>;
}
