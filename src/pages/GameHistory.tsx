import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BackLink, usePageState } from '../components/PageHistory';
import { GameHistoryList, GamePlayerSearch, filterGameHistory, gameHistory } from '../components/RecentGames';
import { useElo } from '../lib/useElo';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { useStore } from '../lib/store';
import { matchesProfile, sidePlayers } from '../lib/participants';
import { useProfile } from '../lib/profile';
import { winner } from '../lib/stats';
import { dateFormatter } from '../lib/time';
import { mondayOf, pacificDay } from '../lib/weeklyFeature';
import './game-history.css';

const dateLabel = dateFormatter({ weekday:'short', month:'short', day:'numeric', year:'numeric' });
const weekLabel = dateFormatter({ month:'short', day:'numeric', year:'numeric' });
const scopes = [['','All'],['mine','Mine'],['solo','1v1'],['team','Teams'],['cup','Tournament']] as const;
const BATCH = 24;

export function GameHistory() {
  const { games, rivalries } = useStore();
  const { impacts } = useElo();
  const [params,setParams] = useSearchParams();
  // Keep typing synchronous even when the router is still applying a filter.
  const [query,setQuery] = useState(()=>params.get('player') ?? '');
  const profile = useProfile();
  const scope = scopes.find(([id])=>id===params.get('scope') && (id!=='mine'||profile))?.[0] ?? '';
  const week = params.get('week') ?? '';
  const history = useMemo(() => gameHistory(games, rivalries).map(entry=>{
    const day = pacificDay(Date.parse(entry.game.ended_at!));
    const sides = (['a','b'] as const).map(side=>sidePlayers(entry.rivalry,side));
    const mine = (['a','b'] as const).find((_,i)=>sides[i].some(p=>matchesProfile(p,profile)));
    return {...entry,day,week:mondayOf(day),mine,team:sides.some(players=>players.length>1)};
  }), [games,rivalries,profile]);
  const weeks = useMemo(()=>Array.from(new Set(history.map(e=>e.week))),[history]);
  const [limit,setLimit] = usePageState('history-limit',BATCH);
  const {entries,days} = useMemo(()=>{
    const filtered = history.filter(e=>(!week || e.week===week) &&
      (scope==='mine'?e.mine:scope==='solo'?!e.team:scope==='team'?e.team:scope==='cup'?e.game.tournament:true));
    const entries = filterGameHistory(filtered,query);
    const days = new Map<string,{rows:typeof entries; wins:number;losses:number;draws:number}>();
    for (const [i,entry] of entries.entries()) {
      const {day,mine} = entry;
      const group = days.get(day) ?? {rows:[],wins:0,losses:0,draws:0};
      if (i<limit) group.rows.push(entry);
      if (mine) {
        const won = winner(entry.game);
        group[!won?'draws':won===mine?'wins':'losses']++;
      }
      days.set(day,group);
    }
    return {entries,days};
  },[history,query,limit,week,scope]);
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
        <span>{entries.length} {entries.length === 1 ? 'game' : 'games'}</span>
        {history.length > 0 && <label className="history-week">
          <CalendarDays size={14} aria-hidden="true"/>
          <span aria-hidden="true">{week && weeks.includes(week) ? `Week of ${weekLabel(week+'T12:00:00Z')}` : 'All weeks'}</span>
          <ChevronDown size={14} aria-hidden="true"/>
          <select aria-label="Week of play" value={week} onChange={e=>change('week',e.target.value)}>
            <option value="">All weeks</option>
            {weeks.map(key=><option key={key} value={key}>Week of {weekLabel(key+'T12:00:00Z')}</option>)}
          </select>
        </label>}
      </div>
      {history.length > 0 && <GamePlayerSearch query={query} onChange={value=>change('player',value)}/>}
    </div>
    {history.length ? <section className="recent-results game-history" aria-label="All games">
      <div className="history-filters" role="group" aria-label="Game type">
        {scopes.map(([key,label])=>(key!=='mine'||profile)&&<button key={key} aria-pressed={scope===key} onClick={()=>change('scope',key)}>{label}</button>)}
      </div>
      {entries.length ? Array.from(days,([day,{rows,wins,losses,draws}])=>rows.length>0&&
        <section key={day} className="history-day">
          <header><h2>{dateLabel(day+'T12:00:00Z')}</h2>
            {wins+losses+draws>0&&<span>You <b>{wins}W–{losses}L{draws>0&&' · '+draws+'D'}</b></span>}
          </header>
          <GameHistoryList grouped entries={rows} impacts={impacts}/>
        </section>) : <div className="empty-state" role="status"><p>No games match these filters.</p>
        <button className="text-button" onClick={()=>{setLimit(BATCH);setQuery('');setParams({},{replace:true});}}>Show all games</button></div>}
      {limit < entries.length && <button ref={more} className="text-button history-more" onClick={() => setLimit(limit + BATCH)}>Show more games</button>}
    </section> : <div className="empty-state"><p>No finished games yet.</p><Link className="button secondary" to="/rivalries">Explore rivalries</Link></div>}
  </>;
}
