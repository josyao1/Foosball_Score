import { SEASON_ONE_START } from '../lib/seasons';
import { idleMinutes, readBatch, scoringKey } from '../lib/scoringSession';
import { HomeTournaments } from '../components/HomeTournaments';
import { useMemo, useState } from 'react';
import { PromotionBanner } from '../components/DivisionPromotion';
import { HomeWrapped } from '../wrapped/HomeWrapped';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronRight, Eye, MessagesSquare, Swords, Radio } from 'lucide-react';
import { useElo } from '../lib/useElo';
import { useStore } from '../lib/store';
import { useWeeklyFeature } from '../lib/useWeeklyFeature';
import { gameScore } from '../lib/stats';
import { kitOrder } from '../lib/gameStart';
import { playerName } from '../lib/types';
import { useProfile } from '../lib/profile';
import { HomePersonal } from '../components/HomePersonal';
import { HomeWeeklyGame } from '../components/HomeWeeklyGame';
import { allPlayers, matchesProfile } from '../lib/participants';
import { leaderPeriodStart } from '../lib/leaderboard';
import { dateFormatter } from '../lib/time';
import { HomeActivity } from '../components/HomeActivity';
import { NewGameDialog } from '../components/NewGameDialog';
import './dashboard.css';
import './home-form-book.css';

const compactDate=dateFormatter({weekday:'short',month:'short',day:'numeric'});

const homeDate=dateFormatter({weekday:'long',month:'long',day:'numeric'});

export function Dashboard() {
  const { games, allGames, rivalries, players, training } = useStore();
  const { rows, impacts } = useElo('all');
  const feature = useWeeklyFeature(SEASON_ONE_START);
  const profile = useProfile();
  const player=allPlayers(rivalries,players).find(p=>matchesProfile(p,profile));
  const now=useMemo(()=>Math.max(feature.now,Date.now()),[feature.now,training]);
  const ranks = useMemo(() => new Map(feature.topGames.map(({game},i) => [game.id,i+1])), [feature.topGames]);

  const [creating, setCreating] = useState(false);
  const live = (allGames ?? games).filter(g => !g.ended_at && !g.deleted_at && Date.parse(g.started_at) <= now).flatMap(game => {
    const rivalry = rivalries.find(r => r.id === game.rivalry_id && !r.deleted_at);
    return rivalry ? [{game, rivalry}] : [];
  });
  const quiet=now>=SEASON_ONE_START && !training?.some(s=>s.ended_at && Date.parse(s.ended_at)>=SEASON_ONE_START && Date.parse(s.ended_at)<=now)
    && !games.some(g=>!g.deleted_at && g.ended_at && Date.parse(g.ended_at)>=SEASON_ONE_START && Date.parse(g.ended_at)<=now);
  const activity=quiet?null:<HomeActivity training={training} players={players} ranks={ranks} impacts={impacts} games={games} rivalries={rivalries} now={now}/>;
  const liveGames = live.length > 0 && <section className="home-live" aria-label="Live games">{live.map(({game,rivalry}) => {
      const s = gameScore(game), [black,white] = kitOrder(game);
      const idle = idleMinutes(game,now);
      const waiting = readBatch(scoringKey(game))?.goals.some(goal=>!game.goals.some(g=>g.id===goal.id));
      const status = waiting ? 'Unsynced goals on this tab' : idle>=60
        ? (game.paused_at?'Paused':'No scoring')+' · '+(idle>=1440 ? Math.floor(idle/1440)+'d' : Math.floor(idle/60)+'h')
        : null;
      const first = playerName(rivalry,black), second = playerName(rivalry,white);
      return <div className="home-live-card" key={game.id}>
      <Link className="home-live-watch" to={'/game/' + game.id + '/watch'} aria-label={'Watch live: ' + first + ' vs ' + second}>
        <Radio className="home-live-radio" size={18} aria-hidden="true"/>
        <span><strong>{first} vs {second}</strong><small>{status ? <strong className="home-live-warning">{status}</strong> : <><Eye size={13} aria-hidden="true"/> Watch live</>}</small></span>
        <b>{s[black]}–{s[white]}</b><ArrowUpRight size={16} aria-hidden="true"/>
      </Link>
      <Link className="home-live-score-link" to={'/game/' + game.id}>{status?'Review game':'Score game'}</Link>
    </div>;})}</section>;
  return <div className="league-home" data-home="form">
    <header className="league-home-heading"><div><h1>Home</h1><span className="full-date">{homeDate(now)}</span><span className="compact-date">{compactDate(now)}</span></div>
      <button className="button primary" onClick={() => setCreating(true)}><Swords size={17}/>New game</button>
    </header>
    <HomeWrapped player={player}/>
    <PromotionBanner now={now}/>
    <Link className="home-rework" to="/divisions?view=discussion">
      <MessagesSquare size={18} aria-hidden="true"/>
      <strong>Division rework ideas</strong>
      <span>Promotion and relegation</span>
      <b>Discuss <ChevronRight size={16} aria-hidden="true"/></b>
    </Link>
    <HomeTournaments/>
    <HomePersonal liveGames={liveGames} eloRows={rows} weekStart={leaderPeriodStart('week',now)} now={now}
      weeklyGame={feature.settings.enabled ? feature.best : null} rank={feature.bestRank} activity={player?activity:null}/>
    {!player && !quiet && <div className="home-league-section">
      <div className={`home-briefing-grid${feature.settings.enabled ? ' has-weekly' : ''}`}>
        <HomeWeeklyGame feature={feature}/>
        {activity}
      </div>
    </div>}
    {!quiet && !games.length && <p className="home-first-game">Choose <strong>New game</strong> to start scoring.</p>}
    {creating && <NewGameDialog onClose={() => setCreating(false)}/>}
  </div>;
}
