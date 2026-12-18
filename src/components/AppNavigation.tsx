import { archiveHome, pageSurface } from './ArchiveHeading';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Crown, Crosshair, MessagesSquare, Archive, ScrollText, ArrowLeftRight, House, UserRound, TrendingUp, ChartPie, Layers, Swords, History, ChartNoAxesColumnIncreasing, Users, Trophy, Menu, type LucideIcon } from 'lucide-react';
import { useStore } from '../lib/store';
import { useForumUnread } from '../lib/forumUnread';
import { selectedPlayer, useProfile } from '../lib/profile';
import { ProfilePicker } from './ProfilePicker';
import { HeaderLiveGame } from './HeaderLiveGame';
import { MovingNav } from './MovingNav';
import { Dialog } from './Dialog';
import { NewGameDialog } from './NewGameDialog';
import './app-navigation.css';

type Destination = { label: string; path: string; icon: LucideIcon; short?: string };
const home: Destination = { label: 'Home', path: '/', icon: House };
const myProfile: Destination = { label: 'My profile', path: '/profile', icon: UserRound };
const theCrown: Destination = { label: 'The Crown', path: '/the-crown', icon: Crown };
const dailyShot: Destination = { label: 'Daily Shot', path: '/daily-shot', icon: Crosshair };
// One shared 72-hour launch window, independent of first visit or later deployments.
const dailyShotNewUntil = Date.parse('2026-12-21T06:54:41.754Z');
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
  { label: 'League', items: [
    { label: 'Forum', path: '/forum', icon: MessagesSquare },
    { label: 'League stats', path: '/league-stats', icon: ChartPie },
    { label: 'Archive', path: archiveHome, icon: Archive },
    { label: 'Changelog', path: '/changelog', icon: ScrollText },
  ] },
];
const primary = [home, groups[0].items[0], groups[1].items[1], groups[1].items[3]];
function isCurrent(path: string, pathname: string) {
  pathname = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (path === archiveHome) return pageSurface(pathname) === archiveHome;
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
  const { rivalries, players, cloud } = useStore();
  const viewer = selectedPlayer(players ?? [], useProfile());
  const unread = useForumUnread(cloud,viewer?.id,isCurrent('/forum',pathname));
  const notice = unread ? 'New forum posts' : undefined;
  const [menu, setMenu] = useState(false);
  const [creating, setCreating] = useState(false);
  const [dailyShotNew, setDailyShotNew] = useState(() => Date.now() < dailyShotNewUntil);
  useEffect(() => {
    if (!dailyShotNew) return;
    let timer: number;
    const check = () => {
      const remaining = dailyShotNewUntil - Date.now();
      if (remaining <= 0) setDailyShotNew(false);
      else timer = window.setTimeout(check, Math.min(remaining, 2_147_483_647));
    };
    check();
    return () => window.clearTimeout(timer);
  }, [dailyShotNew]);
  useEffect(() => { setMenu(false); }, [pathname, search]);
  useEffect(() => {
    if (!menu) return;
    const query = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => { if (query.matches) setMenu(false); };
    query.addEventListener('change', closeOnDesktop);
    return () => query.removeEventListener('change', closeOnDesktop);
  }, [menu]);
  const destination = (item: Destination, short = false) => {
    const showDot = item.path === '/forum' && unread;
    const showNew = item === dailyShot && dailyShotNew;
    return <Link key={item.path} to={item.path} title={item.label} aria-label={item.label}
      aria-description={showDot ? notice : showNew ? 'New' : undefined}
      aria-current={isCurrent(item.path, pathname) ? 'page' : undefined} onClick={() => setMenu(false)}>
      <item.icon size={19} strokeWidth={1.7} aria-hidden="true"/>
      <span className={showDot ? 'forum-unread-label' : undefined}>
        {short ? item.short ?? item.label : item.label}
        {showDot && <i className="forum-dot" aria-hidden="true"/>}
      </span>
      {showNew && <span className="shell-new-tag" aria-hidden="true">New</span>}
    </Link>;
  };
  const fullMenu = <>{destination(home)}{destination(myProfile)}{destination(dailyShot)}{destination(theCrown)}{groups.map(group => <div className="shell-nav-group" key={group.label}><span className="shell-group-label">{group.label}</span>{group.items.map(item => destination(item))}</div>)}</>;
  const secondaryActive = !primary.some(item => isCurrent(item.path, pathname));
  return <div className="navigation-shell">
    <aside className="shell-sidebar" aria-label="Sidebar">
      <div className="shell-sidebar-brand"><Brand/></div>
      <MovingNav className="shell-nav" label="Main navigation" activeKey={pathname}>{fullMenu}</MovingNav>
      <div className="shell-sidebar-bottom">
        <button className="shell-start" onClick={() => setCreating(true)} title="New game" aria-label="New game"><Swords size={18} aria-hidden="true"/><span>New game</span></button>
      </div>
    </aside>
    <div className="shell-content">
      <header className="shell-topbar">
        <div className="shell-phone-brand"><Brand/></div>
        <a className="shell-league-mark" href="https://www.ixl.com/" aria-label="IXL League"><svg viewBox="0 0 116 38" aria-hidden="true"><path d="M1 1h15v36H1zM22 1h16l10 11L58 1h16L56 19l18 18H58L48 26 38 37H22l18-18zM79 1h15v25h18v11H79z" fill="currentColor"/></svg><span>League</span></a>
        <HeaderLiveGame/>
        <ProfilePicker rivalries={rivalries} players={players} showPrompt={!isCurrent(dailyShot.path,pathname) && pathname !== '/' && !pathname.startsWith('/tournaments') && import.meta.env.VITE_TOURNAMENT_SANDBOX!=='yes'}/>
      </header>
      {children}
    </div>
    <MovingNav className="shell-bottom-nav" label="Mobile navigation" activeKey={`${pathname}:${menu}`}>{primary.map(item => destination(item, true))}<button onClick={() => setMenu(true)} aria-label="Open navigation menu" aria-description={notice} aria-haspopup="dialog" aria-expanded={menu} className={secondaryActive || menu ? 'is-active' : undefined}><Menu size={20} aria-hidden="true"/>{unread && <i className="forum-dot" aria-hidden="true"/>}<span>Menu</span></button></MovingNav>
    {menu && <Dialog title="Navigation" className="shell-menu-sheet" onClose={() => setMenu(false)} closeOnBackdrop><nav className="shell-nav" aria-label="All pages">{fullMenu}</nav></Dialog>}
    {creating && <NewGameDialog onClose={() => setCreating(false)}/>}
  </div>;
}
