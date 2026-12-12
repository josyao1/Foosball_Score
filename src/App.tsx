import { SyncNotice } from "./components/SyncNotice";
import { EntryMotion } from "./components/EntryMotion";
import { Changelog } from "./pages/Changelog";
import { LeagueHistory } from "./pages/LeagueHistory";
import { Compare } from "./pages/Compare";
import { Elo } from "./pages/Elo";
import { LeagueStats } from "./pages/LeagueStats";
import { AppNavigation } from "./components/AppNavigation";
import { PlayerProfile } from "./pages/PlayerProfile";
import { Divisions } from "./pages/Divisions";
import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ArrowUpRight, RefreshCw, Wifi } from "lucide-react";
import { useStore } from "./lib/store";
import { SiteDesign } from "./components/SiteDesign";
import { Rivalries } from "./pages/Rivalries";
import { Home } from "./pages/Home";
import { Dashboard } from "./pages/Dashboard";
import { GameHistory } from "./pages/GameHistory";
import { RecordBook } from "./pages/RecordBook";
import { HallOfFame } from "./pages/HallOfFame";
import { Backlog } from "./pages/Backlog";
import { Players } from "./pages/Players";
import { PlayerGameHistory } from "./pages/PlayerGameHistory";
import { Leaderboard } from "./pages/Leaderboard";
import { RivalryPage } from "./pages/Rivalry";
import { GamePage } from "./pages/Game";
import { LiveWatch } from "./pages/LiveWatch";
import { ConfirmDialog } from "./components/Dialog";
import { GameAchievementProvider } from "./components/GameAchievements";
import { SeasonalDecorations } from "./components/SeasonalDecorations";
import { seasonalPreview } from "./lib/seasonalTheme";
import { JumpLink, PageHistory, BackLink } from "./components/PageHistory";
function PageTransition() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const animation = document.getElementById('main')?.animate?.(
      [{ opacity: 0.65, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: 200, easing: 'ease-out' },
    );
    return () => animation?.cancel();
  }, [pathname]);
  return null;
}
import {Tournaments} from './pages/Tournaments'
export function App() {
  return <PageHistory><AppContent /></PageHistory>;
}

function AppContent() {
  const { search } = useLocation();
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
        {store.loading ? (
          <div className="empty-state">
            <RefreshCw className="loading-spinner" />
            <p>Loading…</p>
          </div>
        ) : (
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
            <Route path="/profile" element={<PlayerProfile />} />
            <Route path="/players/:playerId" element={<PlayerProfile />} />
            <Route path="/players/:playerId/games" element={<PlayerGameHistory />} />
            <Route path="/compare" element={<Compare />} />
            <Route path="/elo" element={<Elo />} />
            <Route path="/league-stats" element={<LeagueStats />} />
            <Route path="/leaderboard" element={<Leaderboard />} />
            <Route path="/divisions" element={<Divisions standalone />} />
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
