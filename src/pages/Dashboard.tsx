import { HomeTournaments } from '../components/HomeTournaments';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Eye, Swords, Radio } from 'lucide-react';
import { useElo } from '../lib/useElo';
import { useStore } from '../lib/store';
import { useWeeklyFeature } from '../lib/useWeeklyFeature';
import { score } from '../lib/stats';
import { useProfile } from '../lib/profile';
import { HomePersonal } from '../components/HomePersonal';
import { HomeWeeklyGame } from '../components/HomeWeeklyGame';
import { HomeTrends } from '../components/HomeTrends';
import { allPlayers, matchesProfile } from '../lib/participants';
import { leaderPeriodStart } from '../lib/leaderboard';
import { gameHistory } from '../components/RecentGames';
import { HomeActivity } from '../components/HomeActivity';
import { NewRivalry } from './Home';
import './dashboard.css';

export function Dashboard() {
  const { games, rivalries, players } = useStore();
  const { rows, impacts } = useElo();
  const feature = useWeeklyFeature();
  const profile = useProfile();
  const hasPlayer=allPlayers(rivalries,players).some(p=>matchesProfile(p,profile));
  const now=Math.max(feature.now,Date.now());
  const bestRank = useMemo(() => feature.best ? gameHistory(games.filter(g => g.ended_at && Date.parse(g.ended_at) <= feature.now),rivalries)
    .find(entry => entry.game.id === feature.best?.game.id)?.rank : undefined,[games,rivalries,feature.best,feature.now]);
  const [creating, setCreating] = useState(false);
  const live = games.filter(g => !g.ended_at && !g.deleted_at && Date.parse(g.started_at) <= now).flatMap(game => {
    const rivalry = rivalries.find(r => r.id === game.rivalry_id && !r.deleted_at);
    return rivalry ? [{game, rivalry}] : [];
  });
  return <div className="league-home">
    <header className="league-home-heading"><div><h1>Home</h1><span>{new Intl.DateTimeFormat('en-US', {timeZone:'America/Los_Angeles',weekday:'long',month:'long',day:'numeric'}).format(feature.now)}</span></div>
      <button className="button primary" onClick={() => setCreating(true)}><Swords size={17}/>New game</button>
    </header>
    <HomeTournaments/>
    <div className={`home-personal-grid${hasPlayer?' has-player':''}`}>
      <HomePersonal eloRows={rows} weekStart={leaderPeriodStart('week',now)} now={now}/>
      <HomeTrends now={now}/>
    </div>
    <div className="home-league-section">
    {live.length > 0 && <section className="home-live" aria-label="Live games">{live.map(({game,rivalry}) => {const s=score(game.goals);return <div className="home-live-card" key={game.id}>
      <Link className="home-live-watch" to={'/game/' + game.id + '/watch'} aria-label={'Watch live: ' + rivalry.player_a + ' vs ' + rivalry.player_b}>
        <Radio className="home-live-radio" size={18} aria-hidden="true"/>
        <span><strong>{rivalry.player_a} vs {rivalry.player_b}</strong><small><Eye size={13} aria-hidden="true"/> Watch live · Spectator scoreboard</small></span>
        <b>{s.a}–{s.b}</b><ArrowUpRight size={16} aria-hidden="true"/>
      </Link>
      <Link className="home-live-score-link" to={'/game/' + game.id}>Score game</Link>
    </div>;})}</section>}
    <div className={`home-briefing-grid${feature.settings.enabled ? ' has-weekly' : ''}`}>
      <HomeWeeklyGame feature={feature} rank={bestRank}/>
      <HomeActivity impacts={impacts} games={games} rivalries={rivalries} now={now}/>
    </div>
    </div>
    {!games.length && <p className="home-first-game">Start a rivalry to score your first game. Results and achievements will appear here.</p>}
    {creating && <NewRivalry onClose={() => setCreating(false)}/>}
  </div>;
}
