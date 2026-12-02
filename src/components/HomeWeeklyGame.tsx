import { Link } from 'react-router-dom';
import { ArrowUpRight, Timer } from 'lucide-react';
import { clock, playingTime, score } from '../lib/stats';
import { gameDate } from '../lib/time';
import type { useWeeklyFeature } from '../lib/useWeeklyFeature';
import { BriefingTeams } from './WeeklyBriefing';

export function HomeWeeklyGame({feature,rank}:{feature:ReturnType<typeof useWeeklyFeature>;rank?:number}) {
  if(!feature.settings.enabled)return null;
  const best=feature.best;
  return <section className="home-weekly-game" aria-label="Game of the week">
    <h2>Game of the week</h2>
    <div className="briefing-panel briefing-best">
      {feature.loading?<p className="briefing-empty" role="status">Loading this week’s game…</p>:best?<>
        <div className="briefing-meta"><span>{feature.manualGame?'Weekly pick':'Best so far'} · {gameDate(best.game.started_at)}</span>
          {rank && rank<=20?<span className={`recent-rank-stamp${rank>10?' recent-rank-stamp-subtle':''}`} data-rank={rank} role="img" aria-label={`Hall of Fame #${rank}`}><span>Hall of Fame</span><b>#{rank}</b></span>:null}
        </div>
        <BriefingTeams rivalry={best.rivalry} result={score(best.game.goals)}/>
        <div className="briefing-story"><strong>{best.captions[0]}</strong><span><Timer size={13} aria-hidden="true"/>{clock(playingTime([best.game]))} · {best.rating.total.toFixed(1)} intensity</span></div>
        <Link className="briefing-action" to={`/game/${best.game.id}`}>View game <ArrowUpRight size={16}/></Link>
      </>:<div className="briefing-empty"><p>No finished game this week yet.</p><Link to="/hall-of-fame">Hall of Fame <ArrowUpRight size={16}/></Link></div>}
    </div>
  </section>;
}
