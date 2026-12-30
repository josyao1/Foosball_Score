import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { useStore } from '../lib/store';
import { playoffState } from '../lib/playoffSeries';
import { PlayerJersey } from './PlayerJersey';
import './division-promotion.css';

export function DivisionHold() {
  return <section className="division-hold" aria-labelledby="division-status">
    <div>
      <strong>Season 1 · Under construction</strong>
      <h2 id="division-status">ON HOLD</h2>
      <p>Aiden and Frank both move up to D1. The league will meet offline to decide how promotion and relegation work from here.</p>
    </div>
    <svg viewBox="0 0 300 196" fill="none" aria-hidden="true">
      <defs>
        <pattern id="barricade" width="32" height="32" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <rect width="32" height="32" fill="#fff5d7"/><rect width="16" height="32" fill="#ec6837"/>
        </pattern>
      </defs>
      <ellipse cx="150" cy="177" rx="134" ry="8" fill="#0d2a29" opacity=".55"/>
      <g stroke="#132823" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
        <rect x="6" y="79" width="288" height="12" rx="6" fill="#accac6"/>
        <path d="M14 83H285" stroke="#eff6e8" strokeWidth="2"/>
        {[91,209].map((x,i)=><g key={x} transform={'translate('+x+' 0)'}>
          <path d="M-17 65L-29 74V98L-18 103L-12 156H12L18 103L29 98V74L17 65Z" fill={i?'#f57850':'#6fcbb4'}/>
          <circle cy="85" r="7" fill="#fff2ce"/>
          <rect x="-19" y="31" width="38" height="38" rx="15" fill="#fff2ce"/>
          <path d="M-6 50V53M6 50V53M-3 59Q0 62 3 59"/>
          <path d="M-23 38A23 23 0 0 1 23 38Z" fill="#ffb62c"/>
          <path d="M-5 30V14H5V30M-26 39H26" strokeWidth="8" stroke="#132823"/>
          <path d="M-5 30V14H5V30M-26 39H26" strokeWidth="4" stroke="#ffcf55"/>
          <path d="M0 126L-11 177M0 126L11 177" strokeWidth="10"/>
        </g>)}
        <rect x="34" y="113" width="232" height="32" rx="4" fill="url(#barricade)"/>
        <circle cx="150" cy="160" r="17" fill="#ffefca"/>
        <path d="M150 151L158 157L155 166H145L142 157Z" fill="#203b33" strokeWidth="2"/>
        <path d="M52 28L45 20M41 43L29 42M248 28L255 20M259 43L271 42" stroke="#ffce58"/>
      </g>
    </svg>
  </section>;
}

export function SeriesLink() {
  const state=playoffState(useStore());
  if(!state)return null;
  const {winner,series,live,next}=state;
  const [a,b]=series.wins;
  const action=winner ? 'Recap' : live ? 'Resume game '+next : 'View series';
  return <Link className="promotion-panel" to="/promotion">
    <span className="playoff-kits"><PlayerJersey name="aiden" decorative/><PlayerJersey name="frank" decorative/></span>
    <span className="playoff-tease">
      <strong>Aiden {a+b ? a+'–'+b : 'vs'} Frank</strong>
      <small>Best of seven{winner ? ' · '+winner.name+' wins' : live ? ' · Live' : ''}</small>
    </span>
    <b>{action}<ArrowUpRight size={17} aria-hidden="true"/></b>
  </Link>;
}
