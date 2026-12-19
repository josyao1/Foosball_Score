import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, TrendingUp } from 'lucide-react';
import { RatingTrail } from './RatingTrail';
import { EloHistoryEntry } from './EloExplanation';
import { Dialog } from './Dialog';
import { eloDelta, eloNumber, formatRecord } from '../lib/elo';
import { playerAppearance } from '../lib/playerAppearance';
import type { useElo } from '../lib/useElo';
import '../pages/elo.css';

type Ratings=ReturnType<typeof useElo>;
export function RatingDialog({row,impacts,format,onClose,profile=false,archived=false}:{
  row:Ratings['rows'][number]; impacts:Ratings['impacts']; format?:string; onClose:()=>void; profile?:boolean; archived?:boolean;
}) {
  const [showAllChanges,setShowAllChanges]=useState(false);
  return <Dialog title={`${row.player.name} · Elo`} onClose={onClose} closeOnBackdrop className="elo-player-dialog">
    <div className="elo-detail" style={{'--elo-color':playerAppearance(row.player).color} as CSSProperties}><RatingTrail key={row.player.id} row={row} impacts={impacts} format={format} archived={archived}/>
    <div className="elo-detail-facts"><span>Peak <b>{eloNumber(row.peak)}</b></span>{archived?<span>Final <b>{eloNumber(row.rating)}</b></span>:<span>This week <b>{eloDelta(row.weekDelta)}</b></span>}<span>Games <b>{row.played}</b></span></div>
    {row.season0&&<div className="elo-detail-facts"><span>Season 0 final <b>{eloNumber(row.season0.closing)}</b></span><span>Season 1 start <b>{eloNumber(row.season0.opening)}</b></span></div>}
    <div className="elo-format-facts"><span>1v1 <b>{formatRecord(row.records.singles)}</b></span><span>2v2 <b>{formatRecord(row.records.doubles)}</b></span><span>1v2 / 2v1 <b>{formatRecord(row.records.uneven)}</b></span></div>
    <div className="elo-changes-heading"><h3>Latest rating changes</h3>
    <div className="elo-modes elo-changes-filter" role="group" aria-label="Rating history games"><button aria-pressed={!showAllChanges} onClick={()=>setShowAllChanges(false)}>Own games</button><button aria-pressed={showAllChanges} onClick={()=>setShowAllChanges(true)}>All games</button></div></div>{!row.played&&<p>Play a finished game in this format to enter the rankings.</p>}<ul className="elo-changes">{row.history.filter(point=>showAllChanges||point.participated).slice(-8).reverse().map(point=><EloHistoryEntry key={point.gameId} point={point} impact={impacts.get(point.gameId)} playerId={row.player.id}/>)}</ul>
    <Link className="profile-panel-link" to={`/compare?a=${encodeURIComponent(row.player.id)}`}>Compare with another player <ArrowUpRight size={16}/></Link>{profile?<Link className="profile-panel-link" to="/elo?mode=solo">All rankings <TrendingUp size={16}/></Link>:<Link className="profile-panel-link" to={`/players/${encodeURIComponent(row.player.id)}`}>Full player profile <TrendingUp size={16}/></Link>}</div></Dialog>;
}
