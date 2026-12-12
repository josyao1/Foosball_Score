import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Flag, ScrollText, ArrowLeftRight, House, UserRound, TrendingUp, ChartPie, Layers, Swords, History, ChartNoAxesColumnIncreasing, Users, Trophy, BookOpen, Menu, PanelLeftClose, PanelLeftOpen, type LucideIcon } from 'lucide-react';
import { useStore } from '../lib/store';
import { ProfilePicker } from './ProfilePicker';
import { HeaderLiveGame } from './HeaderLiveGame';
import { MovingNav } from './MovingNav';
import { Dialog } from './Dialog';
import { NewGameDialog } from './NewGameDialog';
import './app-navigation.css';

type Destination = { label: string; path: string; icon: LucideIcon; short?: string };
const home: Destination = { label: 'Home', path: '/', icon: House };
const myProfile: Destination = { label: 'My profile', path: '/profile', icon: UserRound };
const groups: { label: string; items: Destination[] }[] = [
  { label: 'Matchups', items: [
    { label: 'Rivalries', path: '/rivalries', icon: Swords },
    { label: 'Compare', path: '/compare', icon: ArrowLeftRight },
    { label: 'Tournaments', path: '/tournaments', icon: Trophy },
    { label: 'Game history', path: '/games', icon: History },
  ] },
  { label: 'Standings', items: [
    { label: 'Elo', path: '/elo', icon: TrendingUp },
    { label: 'Leaderboard', short: 'Leaders', path: '/leaderboard', icon: ChartNoAxesColumnIncreasing },
    { label: 'Divisions', path: '/divisions', icon: Layers },
    { label: 'Players', path: '/players', icon: Users },
  ] },
  { label: 'Archive', items: [
    { label: 'League stats', path: '/league-stats', icon: ChartPie },
    { label: 'Record book', path: '/record-book', icon: BookOpen },
    { label: 'Hall of Fame', path: '/hall-of-fame', icon: Trophy },
    { label: 'League history', path: '/league-history', icon: Flag },
    { label: 'Changelog', path: '/changelog', icon: ScrollText },
  ] },
];
const primary = [home, groups[0].items[0], groups[1].items[1], groups[1].items[3]];
function isCurrent(path: string, pathname: string) {
  pathname = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (path === '/') return pathname === '/';
  if (path === '/rivalries') return pathname.startsWith('/rivalr');
  if (path === '/games') return pathname === '/games' || pathname.startsWith('/game/');
  return pathname === path || pathname.startsWith(`${path}/`);
}
function Brand() {
  return <Link to="/" className="brand shell-brand" aria-label="tabletalk home"><img src="/ixl-league.svg" width="32" height="32" alt=""/><span>table<span className="brand-light">talk</span><span className="brand-period">.</span></span></Link>;
}
export function AppNavigation({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  const { rivalries, players } = useStore();
  const [compact, setCompact] = useState(false);
  const [menu, setMenu] = useState(false);
  const [creating, setCreating] = useState(false);
  useEffect(() => { setMenu(false); }, [pathname, search]);
  useEffect(() => {
    if (!menu) return;
    const query = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => { if (query.matches) setMenu(false); };
    query.addEventListener('change', closeOnDesktop);
    return () => query.removeEventListener('change', closeOnDesktop);
  }, [menu]);
  const destination = (item: Destination, short = false) => <Link key={item.path} to={item.path} title={item.label} aria-label={item.label} aria-current={isCurrent(item.path, pathname) ? 'page' : undefined} onClick={() => setMenu(false)}><item.icon size={19} strokeWidth={1.7} aria-hidden="true"/><span>{short ? item.short ?? item.label : item.label}</span></Link>;
  const fullMenu = <>{destination(home)}{destination(myProfile)}{groups.map(group => <div className="shell-nav-group" key={group.label}><span className="shell-group-label">{group.label}</span>{group.items.map(item => destination(item))}</div>)}</>;
  const secondaryActive = !primary.some(item => isCurrent(item.path, pathname));
  return <div className={`navigation-shell${compact ? ' shell-compact' : ''}`}>
    <aside className="shell-sidebar" aria-label="Sidebar">
      <div className="shell-sidebar-brand"><Brand/></div>
      <MovingNav className="shell-nav" label="Main navigation" activeKey={`${pathname}:${compact}`}>{fullMenu}</MovingNav>
      <div className="shell-sidebar-bottom">
        <button className="shell-start" onClick={() => setCreating(true)} title="New game" aria-label="New game"><Swords size={18} aria-hidden="true"/><span>New game</span></button>
        <button className="shell-collapse" onClick={() => setCompact(value => !value)} aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'} title={compact ? 'Expand sidebar' : 'Collapse sidebar'}>{compact ? <PanelLeftOpen size={18}/> : <PanelLeftClose size={18}/>}<span>Collapse</span></button>
      </div>
    </aside>
    <div className="shell-content">
      <header className="shell-topbar">
        <div className="shell-phone-brand"><Brand/></div>
        <a className="shell-league-mark" href="https://www.ixl.com/" aria-label="IXL League"><svg viewBox="0 0 116 38" aria-hidden="true"><path d="M1 1h15v36H1zM22 1h16l10 11L58 1h16L56 19l18 18H58L48 26 38 37H22l18-18zM79 1h15v25h18v11H79z" fill="currentColor"/></svg><span>League</span></a>
        <HeaderLiveGame/>
        <ProfilePicker rivalries={rivalries} players={players} showPrompt={pathname !== '/' && !pathname.startsWith('/tournaments') && import.meta.env.VITE_TOURNAMENT_SANDBOX!=='yes'}/>
      </header>
      {children}
    </div>
    <MovingNav className="shell-bottom-nav" label="Mobile navigation" activeKey={`${pathname}:${menu}`}>{primary.map(item => destination(item, true))}<button onClick={() => setMenu(true)} aria-label="Open navigation menu" aria-haspopup="dialog" aria-expanded={menu} className={secondaryActive || menu ? 'is-active' : undefined}><Menu size={20} aria-hidden="true"/><span>Menu</span></button></MovingNav>
    {menu && <Dialog title="Navigation" className="shell-menu-sheet" onClose={() => setMenu(false)} closeOnBackdrop><nav className="shell-nav" aria-label="All pages">{fullMenu}</nav></Dialog>}
    {creating && <NewGameDialog onClose={() => setCreating(false)}/>}
  </div>;
}
