import { useState } from 'react';
import { RatingDialog } from './RatingDialog';
import { RatingTrail } from './RatingTrail';
import { eloNumber } from '../lib/elo';
import { useElo } from '../lib/useElo';

// Reuse the standings' series, including changes from the historical rating fit.
export function ProfileRating({playerId}:{playerId:string}) {
  const [open,setOpen]=useState(false);
  const {rows,impacts} = useElo('solo');
  const row = rows.find(r=>r.player.id===playerId);
  if (!row?.played || !row.history.length) return null;
  const summary=<>
    <span>1v1 Elo <b>{eloNumber(row.rating)}</b></span>
    <RatingTrail row={row} compact/>
    <span>Peak <b>{eloNumber(row.peak)}</b></span>
    {row.season0&&<span>Season 0 final <b>{eloNumber(row.season0.closing)}</b></span>}
  </>;
  return <>
    <button className="profile-rating" aria-haspopup="dialog" aria-label={`Explore ${row.player.name}’s 1v1 Elo history`} onClick={()=>setOpen(true)}>{summary}</button>
    {open&&<RatingDialog profile row={row} impacts={impacts} format="Solo · 1v1" onClose={()=>setOpen(false)}/>}
  </>;
}
