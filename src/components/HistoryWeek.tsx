import { CalendarDays, ChevronDown } from 'lucide-react';
import { dateFormatter } from '../lib/time';
import '../pages/game-history.css';

const dateLabel = dateFormatter({ weekday:'short', month:'short', day:'numeric', year:'numeric' });
const weekLabel = dateFormatter({ month:'short', day:'numeric', year:'numeric' });
export const historyDate = (day:string) => dateLabel(day+'T12:00:00Z');

export function HistoryWeek({week,weeks,onChange}:{week:string; weeks:string[]; onChange:(week:string)=>void}) {
  return <label className="history-week">
    <CalendarDays size={14} aria-hidden="true"/>
    <span aria-hidden="true">{week && weeks.includes(week) ? `Week of ${weekLabel(week+'T12:00:00Z')}` : 'All weeks'}</span>
    <ChevronDown size={14} aria-hidden="true"/>
    <select aria-label="Week of play" value={week} onChange={e=>onChange(e.target.value)}>
      <option value="">All weeks</option>
      {weeks.map(key=><option key={key} value={key}>Week of {weekLabel(key+'T12:00:00Z')}</option>)}
    </select>
  </label>;
}
