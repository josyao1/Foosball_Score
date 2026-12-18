import { pageSurface } from './ArchiveHeading';
import { createContext, useContext, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useLocation, useNavigate, useNavigationType, type Location, type NavigationType } from 'react-router-dom';

type Visit = {
  key: string;
  url: string;
  page: string;
  scrollY: number;
  state: Map<string, unknown>;
};
type Trail = { visits: Visit[]; index: number };
const HistoryContext = createContext<Trail | null>(null);

function visit({key, pathname, search, hash}: Location): Visit {
  // Leaderboard details share a pathname with their index. Filters are not pages.
  const metric = pathname === '/leaderboard' && new URLSearchParams(search).get('metric');
  return {key, url: pathname + search + hash, page: metric ? pathname + '/' + metric : pathname,
    scrollY: 0, state: new Map()};
}

function transition({visits,index}: Trail, next: Visit, action: NavigationType): Trail {
  if (action === 'POP') {
    const found = visits.findIndex(item => item.key === next.key);
    return found < 0 ? {visits:[next], index:0} : {visits, index:found};
  }
  if (action === 'REPLACE') {
    const updated = visits.slice();
    updated[index] = next;
    return {visits:updated, index};
  }
  const updated = [...visits.slice(0, index + 1), next].slice(-100);
  return {visits:updated, index:updated.length - 1};
}

/** Only go back through entries observed by this app in this tab. */
export function PageHistory({children}: {children: ReactNode}) {
  const location = useLocation(), action = useNavigationType();
  const [trail, setTrail] = useState<Trail>(() => ({visits:[visit(location)], index:0}));
  const lastPage = useRef<string | null>(null);
  const current = trail.visits[trail.index];
  if (current.key !== location.key) setTrail(transition(trail, visit(location), action));

  useLayoutEffect(() => {
    const original = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => { window.history.scrollRestoration = original; };
  }, []);
  useLayoutEffect(() => {
    const surface = pageSurface(current.page);
    const save = () => { current.scrollY = window.scrollY; };
    if (action === 'POP') window.scrollTo(0, current.scrollY);
    else if (lastPage.current !== surface) window.scrollTo(0, 0);
    lastPage.current = surface;
    save();
    window.addEventListener('scroll', save, {passive:true});
    return () => window.removeEventListener('scroll', save);
  }, [current, action]);

  return <HistoryContext.Provider value={trail}>{children}</HistoryContext.Provider>;
}

/** Remember lightweight list controls when their page unmounts. */
export function usePageState<T>(name: string, initial: T) {
  const trail = useContext(HistoryContext);
  const state = trail?.visits[trail.index].state;
  const [value, setValue] = useState<T>(() => state?.has(name) ? state.get(name) as T : initial);
  useLayoutEffect(() => { state?.set(name, value); }, [state, name, value]);
  return [value, setValue] as const;
}

const labels: Record<string, string> = {
  '/':'Home', '/games':'Game history', '/rivalries':'Rivalries', '/rivalries/all':'All rivalries',
  '/tournaments':'Tournaments', '/profile':'My profile', '/profile/manage':'Manage profile', '/players':'Players', '/elo':'Elo',
  '/the-crown':'The Crown', '/compare':'Compare', '/leaderboard':'Leaderboard', '/divisions':'Divisions', '/forum':'Forum', '/league-stats':'League stats',
  '/league-history':'League history', '/record-book':'Record book', '/hall-of-fame':'Hall of Fame',
  '/changelog':'Changelog', '/backlog':'Backlog',
};
function pageName(page: string) {
  if (page.startsWith('/players/')) return page.endsWith('/games') ? 'Player game history' : 'Player profile';
  if (page.startsWith('/tournaments/')) return 'Tournament bracket';
  if (page.startsWith('/rivalry/')) return 'Rivalry';
  if (page.startsWith('/game/')) return page.endsWith('/watch') ? 'Scoreboard' : 'Game';
  if (page.startsWith('/leaderboard/')) return 'Leaderboard';
  return labels[page] ?? 'Back';
}

function modifiedClick(event: MouseEvent) {
  return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

export function BackLink({to, children, className='back-link'}: {to:string; children:string; className?:string}) {
  const trail = useContext(HistoryContext), navigate = useNavigate();
  let index = (trail?.index ?? 0) - 1;
  while (trail && index >= 0 && trail.visits[index].page === trail.visits[trail.index].page) index--;
  const previous = trail?.visits[index];
  const label = previous && previous.page !== to.split('?')[0] ? pageName(previous.page) : children;
  return <Link className={className} to={previous?.url ?? to} replace onClick={event => {
    if (!previous || !trail || modifiedClick(event)) return;
    event.preventDefault();
    navigate(index - trail.index);
  }}><ArrowLeft size={16} aria-hidden="true"/>{label}</Link>;
}

/** In-page shortcuts should not insert an untracked browser history entry. */
export function JumpLink({id, className, children}: {id:string; className:string; children:ReactNode}) {
  return <a className={className} href={`#${id}`} onClick={event => {
    if (modifiedClick(event)) return;
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    target.tabIndex = -1;
    target.focus({preventScroll:true});
    target.scrollIntoView?.();
  }}>{children}</a>;
}
