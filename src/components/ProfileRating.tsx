import { RatingTrail } from './RatingTrail';
import { Link } from 'react-router-dom';
import { eloNumber } from '../lib/elo';
import { useElo } from '../lib/useElo';

// Reuse the standings' series, including changes from the historical rating fit.
export function ProfileRating({playerId}:{playerId:string}) {
  const {rows} = useElo('solo');
  const row = rows.find(r=>r.player.id===playerId);
  if (!row?.played || !row.history.length) return null;
  return <Link className="profile-rating" to="/elo?mode=solo">
    <span>1v1 Elo <b>{eloNumber(row.rating)}</b></span>
    <RatingTrail row={row} compact/>
    <span>Peak <b>{eloNumber(row.peak)}</b></span>
  </Link>;
}
