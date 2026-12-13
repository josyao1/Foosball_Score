import { eloNumber, type EloRow } from '../lib/elo';

export function RatingTrail({row,compact=false}:{row:EloRow;compact?:boolean}) {
  const initial = row.history[0]?.before ?? row.rating;
  const values = [initial,...row.history.map(p=>p.rating)];
  const low = Math.min(...values)-20, high = Math.max(...values)+20;
  const points = values.map((n,i)=>`${8+i/(values.length-1 || 1)*304},${92-(n-low)/(high-low)*80}`).join(' ');
  return <svg className={compact?'profile-trail':'elo-trail'} preserveAspectRatio={compact?'none':undefined} viewBox="0 0 320 104" role="img" aria-label={`Career Elo from ${initial} to ${eloNumber(row.rating)}, peak ${eloNumber(row.peak)}`}>{compact?<polygon points={'8,104 '+points+' 312,104'} fill="currentColor" opacity=".09"/>:<line x1="8" x2="312" y1={92-(initial-low)/(high-low)*80} y2={92-(initial-low)/(high-low)*80} className="elo-baseline"/>}<polyline points={points} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/><circle cx={values.length>1?312:8} cy={92-(row.rating-low)/(high-low)*80} r="5" fill="currentColor"/></svg>;
}
