import { useId } from 'react';
import type { CrownId } from '../lib/crowns';
import { usePlayerAppearance } from '../lib/PlayerAppearanceContext';

export const crownLabels={league:'League',d1:'D1',d2:'D2','non-andrew':'Non-Andrew'};

export function CrownArt({crown,holder}:{crown:CrownId;holder:string}){
  const key=useId();
  const gold='url(#'+key+'g)',ink='#392416';
  const jewel=usePlayerAppearance(holder).color;
  return <svg className="crown-art" viewBox="0 0 440 200" aria-hidden="true">
    <defs>
      <linearGradient id={key+'g'} x2="90%" y2="45%">
        {['#af6716','#ffdc80','#ffefaf','#d89a35','#fbe18b','#b67117'].map((c,i)=><stop key={i} offset={i/5} stopColor={c}/>)}
      </linearGradient>
    </defs>
    <g stroke={gold} strokeWidth="2">
      {Array.from({length:25},(_,i)=><path key={i} d={'M220 65V'+(i%2?49:38)} transform={'rotate('+(i-12)*9+' 220 172)'} opacity=".48"/>)}
    </g>
    <rect x="10" y="105" width="420" height="8" rx="4" fill={gold}/>
    {[1,-1].map(side=><g key={side} transform={side===1?'':'translate(440) scale(-1 1)'}>
      {[37,79].map(x=><g key={x} transform={'translate('+x+' 109)'}>
        <circle cy="-25" r="8" fill={gold}/>
        <path d="M-11 -15H11V9L6 12V31H-6V12L-11 9Z" fill={gold} stroke={ink} strokeWidth="1.3"/>
        <path d="M-5 -6H5M-5 1H5" stroke={ink} strokeWidth="2"/>
      </g>)}
    </g>)}
    <path d="M123 60L179 98L220 27L261 98L317 60L293 157H147Z" fill={gold} stroke={ink} strokeWidth="4" strokeLinejoin="round"/>
    <path d="M137 80L180 112L220 46L260 112L303 80L291 131Q220 119 149 131Z" className="crown-inlay" fill={jewel} stroke={ink} strokeWidth="2"/>
    {[[123,58],[220,25],[317,58]].map(([x,y])=><circle key={x} cx={x} cy={y} r="9" fill={gold} stroke={ink} strokeWidth="2"/>)}
    <path d="M141 141Q220 124 299 141L295 174Q220 190 145 174Z" fill={gold} stroke={ink} strokeWidth="3"/>
    <circle cx="220" cy="104" r="30" fill={gold} stroke={ink} strokeWidth="3"/>
    <path d="M220 91L233 100L228 115H212L207 100Z" fill={ink}/>
    {[0,72,144,216,288].map(deg=><path key={deg} transform={'rotate('+deg+' 220 104)'} d="M220 93V80 M211 76L220 83L229 76" stroke={ink} strokeWidth="2" fill={ink}/>)}
    <text x="220" y="166" fill={ink} fontFamily="Georgia,serif" fontWeight="bold" fontSize={crown==='non-andrew'?17:24} textAnchor="middle">{crownLabels[crown]}</text>
    <g fill={jewel}>{crown!=='non-andrew' && [162,278].map(x=><circle key={x} cx={x} cy="157" r="5"/>)}</g>
  </svg>
}
