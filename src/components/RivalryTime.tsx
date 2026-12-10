import { Timer } from 'lucide-react';
import { playingTimeLabel } from '../lib/stats';
import './rivalry-time.css';

export function RivalryTime({ ms }: { ms: number }) {
  return <span className="rivalry-time" title="Total playing time across completed games, through each final goal">
    <Timer size={14} aria-hidden="true"/>{playingTimeLabel(ms)} total
  </span>;
}
