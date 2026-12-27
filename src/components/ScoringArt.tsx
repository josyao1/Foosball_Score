import type { GoalFlag, Rung } from '../lib/types';

const positions = {
  goalie: [14, 46, 78],
  defender: [26, 66],
  middle: [10, 28, 46, 64, 82],
  attacker: [18, 46, 74],
};

function Figure({x}: {x:number}) {
  return <g transform={`translate(${x} 0)`} fill="currentColor">
    <circle cy="10" r="5"/>
    <path d="M-5 16H5Q7 16 7 18V27L4 29V34L5 39H-5L-4 34V29L-7 27V18Q-7 16-5 16Z"/>
    <path d="M-5 21H5M-4 35H4" stroke="#d49938" strokeWidth="2"/>
  </g>;
}

export function Rod({rung}:{rung:Rung}) {
  return <span className="rung-illustration" aria-hidden="true">
    <svg viewBox="0 0 92 46" fill="none">
      <g stroke="currentColor" strokeWidth="2" opacity=".42">
        {rung==='goalie' && <path d="M25 42V4H67V42M34 4V42M58 4V42M25 12H67M25 33H67"/>}
        {rung==='defender' && <path d="M10 5V42H82V5M37 5V12H55V5"/>}
        {rung==='middle' && <circle cx="46" cy="22" r="21"/>}
        {rung==='attacker' && <path d="M55 40L77 30M61 43L80 36"/>}
      </g>
      <path d="M1 22H91" stroke="currentColor" strokeWidth="4" opacity=".7"/>
      {positions[rung].map(x=><Figure x={x} key={x}/>)}
      {rung==='attacker' && <circle cx="85" cy="30" r="5" fill="#f8bf46" stroke="currentColor" strokeWidth="2"/>}
    </svg>
  </span>;
}

export function Shot({flag}:{flag:GoalFlag}) {
  return <svg className="shot-art" aria-hidden="true" viewBox="0 0 92 46" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M77 11H89V42H77M82 12V41M78 21H89M78 32H89" opacity=".55"
      transform={flag==='own_goal'?'translate(92 0) scale(-1 1)':undefined}/>
    {flag==='dunk' ? <>
      <path d="M24 26H52M35 22H41V32H35ZM37 33V40H40V33" fill="currentColor"/>
      <circle cx="38" cy="16" r="2" fill="currentColor"/>
      <path d="M15 28Q44 -19 75 32M65 28L76 34L77 22"/>
    </> : flag==='bank' ? <>
      <path d="M7 4H77" opacity=".55"/>
      <path d="M16 32L45 7L76 30M65 31L77 31L74 20"/>
      <circle cx="45" cy="7" r="3" fill="currentColor"/>
    </> : <path d="M73 28C83 -6 36 1 36 18V30M56 30H16L25 21M16 30L25 39"/>}
    <g transform={flag==='own_goal'?'translate(72 35)':'translate(10 35)'}>
      <circle r="8" fill="#fff6df"/>
      <path d="M0 -3L3 -1L2 3H-2L-3 -1Z" fill="currentColor" strokeWidth="1"/>
    </g>
  </svg>;
}
