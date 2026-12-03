import { useEffect, useState } from 'react';
import './count-up.css';

const numberLabel = (value:number) => value.toLocaleString();

/** Visual-only counting: assistive technology receives the final value once. */
export function CountUp({value,replayKey,format=numberLabel}:{value:number;replayKey?:string;format?:(value:number)=>string}) {
  const [display,setDisplay]=useState(value);
  useEffect(()=>{
    const preference=window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if(!preference || preference.matches || !window.requestAnimationFrame) {
      setDisplay(value);return;
    }
    let frame=0;
    const start=performance.now();
    setDisplay(0);
    const tick=(now:number)=>{
      const progress=Math.min(1,Math.max(0,(now-start)/650));
      setDisplay(Math.round(value*(1-(1-progress)**3)));
      if(progress<1)frame=requestAnimationFrame(tick);
    };
    const stop=()=>{cancelAnimationFrame(frame);setDisplay(value);};
    const onPreference=()=>{if(preference.matches)stop();};
    preference.addEventListener?.('change',onPreference);
    frame=requestAnimationFrame(tick);
    return ()=>{cancelAnimationFrame(frame);preference.removeEventListener?.('change',onPreference);};
  },[value,replayKey]);
  const label=format(value);
  return <span className="count-up" role="img" aria-label={label} data-value={label}><span aria-hidden="true">{format(display)}</span></span>;
}
