import { EntryMotion } from "./components/EntryMotion";
import { Changelog } from "./pages/Changelog";
import { LeagueHistory } from "./pages/LeagueHistory";
import { Compare } from "./pages/Compare";
import { Elo } from "./pages/Elo";
import { EloOnlinePreview } from "./pages/EloOnlinePreview";
import { LeagueStats } from "./pages/LeagueStats";
import { AppNavigation } from "./components/AppNavigation";
import { PlayerProfile } from "./pages/PlayerProfile";
import { Divisions } from "./pages/Divisions";
import { useEffect, useState } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { ArrowUpRight, RefreshCw, Wifi, AlertCircle } from "lucide-react";
import { useStore } from "./lib/store";
import { SiteDesign } from "./components/SiteDesign";
import { Rivalries } from "./pages/Rivalries";
import { Home } from "./pages/Home";
import { Dashboard } from "./pages/Dashboard";
import { GameHistory } from "./pages/GameHistory";
import { Scorigami } from "./pages/Scorigami";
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
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const animation = document.getElementById('main')?.animate?.(
      [{ opacity: 0.65, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: 200, easing: 'ease-out' },
    );
    return () => animation?.cancel();
  }, [pathname]);
  return null;
}
export function App() {
  const { search } = useLocation();
  const store = useStore(),
    [clear, setClear] = useState(false);
  return (
    <GameAchievementProvider games={store.games} rivalries={store.rivalries}>
      <ScrollToTop />
      <EntryMotion/>
      <SeasonalDecorations preview={seasonalPreview(import.meta.env.DEV, search)} />
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <AppNavigation>
      <SiteDesign/>
      <main id="main" className="app-main">
        {!store.cloud && (
          <div className="demo-banner">
            <span>
              <span className="demo-badge">Local</span>Changes stay in this browser.
            </span>
            <button className="text-button" onClick={() => setClear(true)}>
              Start fresh
              <ArrowUpRight size={14} />
            </button>
          </div>
        )}
        {store.error && (
          <div className="error-banner" role="alert">
            <AlertCircle size={18} />
            <div>
              <strong>Couldn’t sync your table</strong>
              <p>{store.error}</p>
            </div>
            <button
              className="button secondary"
              onClick={() => void store.refresh()}
              disabled={store.busy}
            >
              <RefreshCw size={15} />
              Retry
            </button>
          </div>
        )}
        {store.loading ? (
          <div className="empty-state">
            <RefreshCw className="loading-spinner" />
            <p>Loading…</p>
          </div>
        ) : (
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/games" element={<GameHistory />} />
            <Route path="/league-history" element={<LeagueHistory />} />
            <Route path="/rivalries" element={<Home />} />
            <Route path="/rivalries/all" element={<Rivalries />} />
            <Route path="/changelog" element={<Changelog />} />
            <Route path="/scorigami" element={<Scorigami />} />
            <Route path="/hall-of-fame" element={<HallOfFame />} />
            <Route path="/backlog" element={<Backlog />} />
            <Route path="/players" element={<Players />} />
            <Route path="/profile" element={<PlayerProfile />} />
            <Route path="/players/:playerId" element={<PlayerProfile />} />
            <Route path="/players/:playerId/games" element={<PlayerGameHistory />} />
            <Route path="/compare" element={<Compare />} />
            <Route path="/elo" element={<Elo />} />
            <Route path="/elo/online-preview" element={<EloOnlinePreview />} />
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
                  <Link className="button primary" to="/">
                    Back to rivalries
                  </Link>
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
