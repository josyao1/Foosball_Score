import { Link } from 'react-router-dom';
import { useElo } from '../lib/useElo';
import { eloDelta, eloNumber } from '../lib/elo';
import { playerAppearance } from '../lib/playerAppearance';
import { PlayerJersey } from './PlayerJersey';
import '../pages/elo.css';
export function GameEloImpact({gameId}:{gameId:string}) {
  const {impacts} = useElo();
  const impact = impacts.get(gameId);
  if (!impact) return null;
  return <section className="game-elo-impact" aria-label="Elo changes"><header><h2>Elo changes</h2><Link to="/elo">All-games rating ↗</Link></header><div className="game-elo-players">{impact.changes.map(change=><Link to={`/players/${encodeURIComponent(change.player.id)}`} key={change.player.id}><PlayerJersey name={change.player.name} appearance={playerAppearance(change.player)} decorative/><span><b>{change.player.name}</b><small>{eloNumber(change.before)} → {eloNumber(change.after)}</small></span><strong className={change.delta>=.05?'elo-positive':change.delta<=-.05?'elo-negative':''}>{eloDelta(change.delta)}</strong></Link>)}</div><p>Changes in the schedule-adjusted fit when this game finished. Opponents’ ratings can move too.</p></section>;
}
