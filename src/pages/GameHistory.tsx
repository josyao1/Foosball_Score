import { trainingHistory } from '../lib/training';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BackLink, usePageState } from '../components/PageHistory';
import { TrainingDialog, TrainingRow } from '../components/Training';
import { HistoryRow, filterGameHistory, gameHistory } from '../components/RecentGames';
import { SearchField } from '../components/SearchField';
import { useElo } from '../lib/useElo';
import { historyDate } from '../lib/time';
import { useStore } from '../lib/store';
import { allPlayers, matchesProfile, sidePlayers } from '../lib/participants';
import { useProfile } from '../lib/profile';
import { winner } from '../lib/stats';
import { pacificDay } from '../lib/weeklyFeature';
import './game-history.css';

const scopes = [['','All'],['solo','1v1'],['team','Teams'],['cup','Tournament'],['training','Training']] as const;
const BATCH = 24;

export function GameHistory() {
  const { games, rivalries, players, training } = useStore();
  const registry = useMemo(()=>allPlayers(rivalries,players),[rivalries,players]);
  const { impacts } = useElo();
  const [params,setParams] = useSearchParams();
  // Keep typing synchronous even when the router is still applying a filter.
  const [query,setQuery] = useState(()=>params.get('player') ?? '');
  const profile = useProfile();
  const scope = scopes.find(([id])=>id===params.get('scope'))?.[0] ?? '';
  const onlyMine = !!profile && (params.get('scope')==='mine'||params.get('mine')==='1');
  const history = useMemo(() => gameHistory(games, rivalries).map(entry=>{
    const day = pacificDay(Date.parse(entry.game.ended_at!));
    const sides = (['a','b'] as const).map(side=>sidePlayers(entry.rivalry,side));
    const mine = (['a','b'] as const).find((_,i)=>sides[i].some(p=>matchesProfile(p,profile)));
    return {...entry,at:Date.parse(entry.game.ended_at!),day,mine,team:sides.some(players=>players.length>1)};
  }), [games,rivalries,profile]);
  const hasHistory = history.length>0 || !!training?.length;
  const openSession=params.get('training');
  function showTraining(id?:string) {
    const next=new URLSearchParams(params);
    if(id) next.set('training',id); else next.delete('training');
    setParams(next,{replace:true,preventScrollReset:true});
  }
  const [limit,setLimit] = usePageState('history-limit',BATCH);
  const {entries,days,gameCount,sessionCount} = useMemo(()=>{
    const filtered = scope==='training'?[]:history.filter(e=>
      (!onlyMine||e.mine)&&(scope==='solo'?!e.team:scope==='team'?e.team:scope==='cup'?e.game.tournament:true));
    const matches = filterGameHistory(filtered,query);
    const words=query.trim().toLowerCase().split(/[\s&,]+/).filter(w=>w && w!=='and');
    const sessions = scope && scope!=='training' ? [] : trainingHistory(training,registry).filter(({members})=>
      (!onlyMine || members.some(p=>matchesProfile(p,profile))) &&
      words.every(w=>members.some(p=>p.name.toLowerCase().includes(w))));
    const entries = [...matches,...sessions].sort((a,b)=>b.at-a.at);
    const days = new Map<string,{rows:typeof entries; wins:number;losses:number;draws:number}>();
    for (const [i,entry] of entries.entries()) {
      const {day} = entry;
      const group = days.get(day) ?? {rows:[],wins:0,losses:0,draws:0};
      if (i<limit) group.rows.push(entry);
      if ('game' in entry && entry.mine) {
        const won = winner(entry.game);
        group[!won?'draws':won===entry.mine?'wins':'losses']++;
      }
      days.set(day,group);
    }
    return {entries,days,gameCount:matches.length,sessionCount:sessions.length};
  },[history,query,limit,scope,onlyMine,training,registry,profile]);
  const more = useRef<HTMLButtonElement>(null);

  // Keep a real button for keyboard users and browsers without IntersectionObserver.
  // Restore the loaded count before PageHistory restores the scroll position.
  useEffect(() => {
    const button = more.current;
    if (!button || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || button === document.activeElement) return;
      setLimit(limit + BATCH);
      observer.disconnect();
    }, {rootMargin:'600px 0px'});
    observer.observe(button);
    return () => observer.disconnect();
  }, [limit, entries.length, setLimit]);

  function change(key:string,value:string) {
    setLimit(BATCH);
    const next = new URLSearchParams(params);
    next.delete('week');
    if(next.get('scope')==='mine'){
      next.delete('scope');
      if(onlyMine)next.set('mine','1');
    }
    if(key==='player') setQuery(value);
    else if(query) next.set('player',query);
    else next.delete('player');
    if(value) next.set(key,value); else next.delete(key);
    setParams(next,{replace:true});
  }

  return <>
    <BackLink className="rivalry-directory-back" to="/">Home</BackLink>
    <div className="rivalry-directory-heading game-history-heading">
      <h1>Game history</h1>
      <div className="history-summary">
        <span>{scope!=='training' && <>{gameCount} {gameCount === 1 ? 'game' : 'games'}</>}{(sessionCount>0||scope==='training') && (scope==='training'?'':' · ')+sessionCount+' training '+(sessionCount===1?'session':'sessions')}</span>
      </div>
    </div>
    {hasHistory ? <section className="recent-results game-history" aria-label="All games">
      <div className="archive-controls">
        <div className="archive-search">
          <SearchField className="archive-query" label="Search games by player name" placeholder="Player or A vs B…" clearLabel="Clear player search" value={query} onChange={value=>change('player',value)}/>
          {profile&&<button className="archive-mine" aria-label="Mine" aria-pressed={onlyMine} onClick={()=>change('mine',onlyMine?'':'1')}>{onlyMine?'✓ ':''}Mine</button>}
        </div>
        <div className="history-filters" role="group" aria-label="Game type">
          {scopes.map(([key,label])=><button key={key} aria-pressed={scope===key} onClick={()=>change('scope',key)}>{label}</button>)}
        </div>
      </div>
      {entries.length ? Array.from(days,([day,{rows,wins,losses,draws}])=>rows.length>0&&
        <section key={day} className="history-day">
          <header><h2>{historyDate(day)}</h2>
            {wins+losses+draws>0&&<span>You <b>{wins}W–{losses}L{draws>0&&' · '+draws+'D'}</b></span>}
          </header>
          <ol>{rows.map(entry=>'session' in entry
            ? <li key={entry.session.id}><TrainingRow session={entry.session} players={entry.members} open={()=>showTraining(entry.session.id)}/></li>
            : <HistoryRow key={entry.game.id} grouped entry={entry} changes={impacts?.get(entry.game.id)?.changes}/>)}</ol>
        </section>) : <div className="empty-state" role="status"><p>{scope==='training'?'No training sessions match these filters.':'No games match these filters.'}</p>
        <button className="text-button" onClick={()=>{setLimit(BATCH);setQuery('');setParams({},{replace:true});}}>Show all games</button></div>}
      {limit < entries.length && <button ref={more} className="text-button history-more" onClick={() => setLimit(limit + BATCH)}>Show more games</button>}
    </section> : <div className="empty-state"><p>No finished games yet.</p><Link className="button secondary" to="/rivalries">Explore rivalries</Link></div>}
    {openSession && <TrainingDialog key={openSession} id={openSession} players={registry} onClose={()=>showTraining()}/>}
  </>;
}
