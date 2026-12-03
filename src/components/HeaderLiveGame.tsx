import { Link } from 'react-router-dom';
import { ArrowUpRight, Radio } from 'lucide-react';
import { useStore } from '../lib/store';
import { score } from '../lib/stats';

export function HeaderLiveGame() {
  const { games, rivalries } = useStore();
  const parents = new Map(rivalries.filter(r => !r.deleted_at).map(r => [r.id, r]));
  const now = Date.now();
  const live = (games ?? []).filter(game => !game.ended_at && !game.deleted_at &&
    Date.parse(game.started_at) <= now && parents.has(game.rivalry_id))
    .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at) || a.id.localeCompare(b.id));
  if (!live.length) return null;
  const game = live[0], rivalry = parents.get(game.rivalry_id)!, result = score(game.goals);
  return <div className="shell-live-banner">
    <Link className="shell-live-game" to={`/game/${game.id}/watch`}
      aria-label={`Watch live: ${rivalry.player_a} vs ${rivalry.player_b}, ${result.a}–${result.b}`}>
      <span className="shell-live-label"><Radio size={14} aria-hidden="true"/>Live</span>
      <span className="shell-live-name" title={rivalry.player_a}>{rivalry.player_a}</span>
      <strong>{result.a}–{result.b}</strong>
      <span className="shell-live-name" title={rivalry.player_b}>{rivalry.player_b}</span>
      <ArrowUpRight size={15} aria-hidden="true"/>
    </Link>
    {live.length > 1 && <Link className="shell-live-more" to="/" aria-label={`See all ${live.length} live games`}>+{live.length - 1}</Link>}
  </div>;
}
