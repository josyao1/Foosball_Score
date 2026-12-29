import { pageSurface } from './components/ArchiveHeading';
import {lastScoringScreen} from "./lib/scoringSession";
import { SyncNotice } from "./components/SyncNotice";
import { EntryMotion } from "./components/EntryMotion";
import { AppNavigation } from "./components/AppNavigation";
import { type ReactNode, lazy, Suspense, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ArrowUpRight, RefreshCw, Wifi } from "lucide-react";
import { useStore } from "./lib/store";
import { SiteDesign } from "./components/SiteDesign";
import { Home } from "./pages/Home";
import { Dashboard } from "./pages/Dashboard";
import { GameHistory } from "./pages/GameHistory";
import { ConfirmDialog } from "./components/Dialog";
import { GameAchievementProvider } from "./components/GameAchievements";
import { SeasonalDecorations } from "./components/SeasonalDecorations";
import { seasonalPreview } from "./lib/seasonalTheme";
import { JumpLink, PageHistory, BackLink } from "./components/PageHistory";

// An older tab can point to a page bundle that disappeared after a deploy.
// Keep navigation available and let the user choose when to reload.
function lazyPage(load: () => Promise<{default: () => ReactNode}>) {
  return lazy(async () => {
    try {
      return await load();
    } catch (error) {
      console.error("Page load failed", error);
      return {default: PageUnavailable};
    }
  });
}

function PageUnavailable() {
  return <div className="empty-state" role="alert">
    <p>We couldn’t load this page. Check your connection and refresh to try again.</p>
    <button className="button secondary" onClick={() => window.location.reload()}>Refresh page</button>
  </div>;
}

const Changelog = lazyPage(() => import('./pages/Changelog').then(m => ({default:m.Changelog})));
const LeagueHistory = lazyPage(() => import('./pages/LeagueHistory').then(m => ({default:m.LeagueHistory})));
const Compare = lazyPage(() => import('./pages/Compare').then(m => ({default:m.Compare})));
const Elo = lazyPage(() => import('./pages/Elo').then(m => ({default:m.Elo})));
const Promotion = lazyPage(() => import('./pages/Promotion'));
const TheCrown = lazyPage(() => import('./pages/TheCrown'));
const DailyShot = lazyPage(() => import('./pages/DailyShot'));
const Forum = lazyPage(() => import('./pages/Forum').then(m => ({default:m.Forum})));
const LeagueStats = lazyPage(() => import('./pages/LeagueStats').then(m => ({default:m.LeagueStats})));
const PlayerProfile = lazyPage(() => import('./pages/PlayerProfile').then(m => ({default:m.PlayerProfile})));
const Divisions = lazyPage(() => import('./pages/Divisions').then(m => ({default: () => <m.Divisions standalone />})));
const Rivalries = lazyPage(() => import('./pages/Rivalries').then(m => ({default:m.Rivalries})));
const RecordBook = lazyPage(() => import('./pages/RecordBook').then(m => ({default:m.RecordBook})));
const HallOfFame = lazyPage(() => import('./pages/HallOfFame').then(m => ({default:m.HallOfFame})));
const Backlog = lazyPage(() => import('./pages/Backlog').then(m => ({default:m.Backlog})));
const ManageProfile = lazyPage(() => import('./pages/ManageProfile').then(m => ({default:m.ManageProfile})));
const Players = lazyPage(() => import('./pages/Players').then(m => ({default:m.Players})));
const PlayerGameHistory = lazyPage(() => import('./pages/PlayerGameHistory').then(m => ({default:m.PlayerGameHistory})));
const Leaderboard = lazyPage(() => import('./pages/Leaderboard').then(m => ({default:m.Leaderboard})));
const RivalryPage = lazyPage(() => import('./pages/Rivalry').then(m => ({default:m.RivalryPage})));
const GamePage = lazyPage(() => import('./pages/Game').then(m => ({default:m.GamePage})));
const LiveWatch = lazyPage(() => import('./pages/LiveWatch').then(m => ({default:m.LiveWatch})));
const Tournaments = lazyPage(() => import('./pages/Tournaments').then(m => ({default:m.Tournaments})));

function PageTransition() {
  const page = pageSurface(useLocation().pathname);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const animation = document.getElementById('main')?.animate?.(
      [{ opacity: 0.65, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: 200, easing: 'ease-out' },
    );
    return () => animation?.cancel();
  }, [page]);
  return null;
}
export function App() {
  return <PageHistory><AppContent /></PageHistory>;
}
function LoadingPage() {
  return <div className="empty-state" role="status">
    <RefreshCw className="loading-spinner" />
    <p>Loading…</p>
  </div>;
}

function AppContent() {
  const { search, pathname } = useLocation();
  const store = useStore(),
    [clear, setClear] = useState(false);
  return (
    <GameAchievementProvider games={store.games} rivalries={store.rivalries}>
      <PageTransition />
      <EntryMotion/>
      <SeasonalDecorations preview={seasonalPreview(import.meta.env.DEV, search)} />
      <JumpLink id="main" className="skip-link">Skip to content</JumpLink>
      <AppNavigation>
      <SiteDesign/>
      <main id="main" className="app-main">
        {!store.cloud && (
          <div className="demo-banner">
            <span>
              <span className="demo-badge">Local</span>{import.meta.env.VITE_TOURNAMENT_SANDBOX==='yes'?'Test league · Saved in this browser only. Slack posts are simulated.':'Changes stay in this browser.'}
            </span>
            <button className="text-button" onClick={() => setClear(true)}>
              Start fresh
              <ArrowUpRight size={14} />
            </button>
          </div>
        )}
        <SyncNotice error={store.error} kind={store.errorKind} hasLoaded={store.hasLoaded}
          refreshing={store.refreshing} busy={store.busy} onRetry={()=>void store.refresh()}/>
        {!store.hasLoaded && store.error && !lastScoringScreen(pathname.match(/^\/game\/([^/]+)\/?$/)?.[1]) ? null : store.loading ? <LoadingPage/> : (
          <Suspense fallback={<LoadingPage/>}>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/tournaments/:id?" element={<Tournaments/>}/>
              <Route path="/games" element={<GameHistory />} />
              <Route path="/league-history" element={<LeagueHistory />} />
              <Route path="/rivalries" element={<Home />} />
              <Route path="/rivalries/all" element={<Rivalries />} />
              <Route path="/changelog" element={<Changelog />} />
              <Route path="/scorigami" element={<Navigate to="/record-book" replace />} />
              <Route path="/record-book" element={<RecordBook />} />
              <Route path="/hall-of-fame" element={<HallOfFame />} />
              <Route path="/backlog" element={<Backlog />} />
              <Route path="/players" element={<Players />} />
              <Route path="/promotion" element={<Promotion />} />
              <Route path="/the-crown" element={<TheCrown />} />
              <Route path="/daily-shot" element={<DailyShot />} />
              <Route path="/profile" element={new URLSearchParams(search).get('tab') === 'daily-shot'
                ? <Navigate to="/daily-shot" replace /> : <PlayerProfile />} />
              <Route path="/profile/manage" element={<ManageProfile />} />
              <Route path="/players/:playerId" element={<PlayerProfile />} />
              <Route path="/players/:playerId/games" element={<PlayerGameHistory />} />
              <Route path="/compare" element={<Compare />} />
              <Route path="/elo" element={<Elo />} />
              <Route path="/forum" element={<Forum />} />
              <Route path="/league-stats" element={<LeagueStats />} />
              <Route path="/leaderboard" element={<Leaderboard />} />
              <Route path="/divisions" element={<Divisions />} />
              <Route path="/rivalry/:id" element={<RivalryPage />} />
              <Route path="/game/:id" element={<GamePage />} />
              <Route path="/game/:id/watch" element={<LiveWatch />} />
              <Route
                path="*"
                element={
                  <div className="empty-state">
                    <h1>Page not found</h1>
                    <BackLink className="button primary" to="/">Home</BackLink>
                  </div>
                }
              />
            </Routes>
          </Suspense>
        )}
      </main>
      <footer className="app-footer">
        <span>
          tabletalk. <span className="muted">Foosball scores</span>
        </span>
        <span>
          <Wifi size={13} />
          {store.cloud ? "Shared with your friends" : "Saved in this browser"}
        </span>
      </footer>
      </AppNavigation>
      {clear && (
        <ConfirmDialog
          title="Start with a clean table?"
          description="This clears all local demo rivalries and games from this browser, including any you added. Supabase records are separate."
          confirm="Clear demo data"
          danger
          onClose={() => setClear(false)}
          onConfirm={async () => {
            await store.clearDemo();
          }}
        />
      )}
    </GameAchievementProvider>
  );
}
