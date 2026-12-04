import { Eye } from 'lucide-react';

export function SpectatorCount({count}: {count: number}) {
  if (count < 1) return null;
  return <div className="live-spectator-count" role="status">
    <Eye size={13} aria-hidden="true"/>
    <span>{count} {count === 1 ? 'spectator' : 'spectators'}</span>
  </div>;
}
