import { TabUnderline } from "./components/TabUnderline";
import { useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation, useMatch } from "react-router-dom";
import { ArrowUpRight, RefreshCw, Wifi, AlertCircle, House } from "lucide-react";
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
import { ProfilePicker } from "./components/ProfilePicker";
import { GameAchievementProvider } from "./components/GameAchievements";
import { SeasonalDecorations } from "./components/SeasonalDecorations";
import { seasonalPreview } from "./lib/seasonalTheme";
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}
export function App() {
  const { pathname, search } = useLocation();
  const isScorigami = !!useMatch("/scorigami");
  const isHallOfFame = !!useMatch("/hall-of-fame");
  const isPlayers = pathname.toLowerCase() === "/players" || pathname.toLowerCase().startsWith("/players/");
  const store = useStore(),
    [clear, setClear] = useState(false);
  return (
    <GameAchievementProvider games={store.games} rivalries={store.rivalries}>
      <ScrollToTop />
      <SeasonalDecorations preview={seasonalPreview(import.meta.env.DEV, search)} />
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="app-header">
        <div className="header-inner">
          <Link to="/" className="brand">
            <img src="/ixl-league.svg" width="36" height="36" alt="" />
            <span>
              table<span className="brand-light">talk</span>
              <span className="brand-period">.</span>
            </span>
          </Link>
          <a className="ixl-league" href="https://www.ixl.com/" aria-label="IXL League"><svg viewBox="0 0 116 38" aria-hidden="true"><path d="M1 1h15v36H1zM22 1h16l10 11L58 1h16L56 19l18 18H58L48 26 38 37H22l18-18zM79 1h15v25h18v11H79z" fill="currentColor"/></svg><span>League</span></a>
          <nav className="tab-underline-row" aria-label="Main navigation">
            <Link to="/rivalries" aria-current={pathname.startsWith('/rivalr') || pathname.startsWith('/game/') ? "page" : undefined}>Rivalries</Link>
            <Link to="/scorigami" aria-current={isScorigami ? "page" : undefined}>Scorigami</Link>
            <Link to="/hall-of-fame" aria-current={isHallOfFame ? "page" : undefined}>Hall of Fame</Link>
            <Link to="/players" aria-current={isPlayers ? "page" : undefined}>Players</Link>
            <Link to="/leaderboard" aria-label="Leaderboard" aria-current={pathname === '/leaderboard' ? "page" : undefined}><span className="nav-leaders-long">Leaderboard</span><span className="nav-leaders-short" aria-hidden="true">Leaders</span></Link>
            <TabUnderline selection={pathname} />
          </nav>
          <div className="header-tools"><Link to="/" className="header-home" aria-label="Home" title="Home" aria-current={pathname === '/' || pathname === '/games' ? 'page' : undefined}><House size={20} aria-hidden="true"/></Link><ProfilePicker rivalries={store.rivalries} players={store.players} showPrompt={pathname !== '/'}/></div>
        </div>
      </header>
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
            <Route path="/rivalries" element={<Home />} />
            <Route path="/rivalries/all" element={<Rivalries />} />
            <Route path="/scorigami" element={<Scorigami />} />
            <Route path="/hall-of-fame" element={<HallOfFame />} />
            <Route path="/backlog" element={<Backlog />} />
            <Route path="/players" element={<Players />} />
            <Route path="/players/:playerId/games" element={<PlayerGameHistory />} />
            <Route path="/leaderboard" element={<Leaderboard />} />
            <Route path="/divisions" element={<Navigate to="/leaderboard?group=Divisions" replace />} />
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
