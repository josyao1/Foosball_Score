import { useEffect, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BackLink, usePageState } from '../components/PageHistory';
import { GameHistoryList, GamePlayerSearch, filterGameHistory, gameHistory } from '../components/RecentGames';
import { useElo } from '../lib/useElo';
import { useStore } from '../lib/store';

const BATCH = 24;

export function GameHistory() {
  const { games, rivalries } = useStore();
  const { impacts } = useElo();
  const [params,setParams] = useSearchParams();
  const query = params.get('player') ?? '';
  const history = useMemo(() => gameHistory(games, rivalries), [games, rivalries]);
  const entries = useMemo(() => filterGameHistory(history,query), [history,query]);
  const [limit, setLimit] = usePageState('history-limit', BATCH);
  const visible = useMemo(() => entries.slice(0,limit), [entries,limit]);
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

  function search(value: string) {
    setLimit(BATCH);
    const next = new URLSearchParams(params);
    if(value) next.set('player',value); else next.delete('player');
    setParams(next,{replace:true});
  }

  return <>
    <BackLink className="rivalry-directory-back" to="/">Home</BackLink>
    <div className="rivalry-directory-heading game-history-heading"><h1>Game history</h1><span>{entries.length} {entries.length === 1 ? 'game' : 'games'}</span>
      {history.length > 0 && <GamePlayerSearch query={query} onChange={search}/>}
    </div>
    {history.length ? <section className="recent-results game-history" aria-label="All games">
      {entries.length ? <GameHistoryList entries={visible} impacts={impacts}/> : <div className="empty-state" role="status"><p>No games found for this player.</p>
        <button className="text-button" onClick={()=>search('')}>Show all games</button></div>}
      {limit < entries.length && <button ref={more} className="text-button history-more" onClick={() => setLimit(limit + BATCH)}>Show more games</button>}
    </section> : <div className="empty-state"><p>No finished games yet.</p><Link className="button secondary" to="/rivalries">Explore rivalries</Link></div>}
  </>;
}
