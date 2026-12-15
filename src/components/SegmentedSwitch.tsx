import "./segmented-switch.css";
import { useRef, useState, type CSSProperties, type ReactNode } from "react";

type Props<T extends string | number> = {
  label: string;
  options: readonly T[];
  value: T;
  change: (value:T) => void;
  render?: (value:T) => ReactNode;
  primary?: boolean;
  disabled?: boolean;
};

/** Preview while sliding, then commit once on release so passing over Random
 * can't reshuffle the draw or break up a manually selected team. */
export function SegmentedSwitch<T extends string | number>({label, options, value, change, render, primary, disabled}:Props<T>) {
  const selected = options.indexOf(value);
  const [preview,show] = useState<number | null>(null);
  const pointer = useRef<{id:number; x:number; sliding:boolean} | null>(null);
  const indexAt = (el:HTMLDivElement, x:number) => {
    const rect = el.getBoundingClientRect();
    return Math.max(0,Math.min(options.length-1,Math.floor((x-rect.left)*options.length/rect.width)));
  };
  function activate(index:number) {
    if (!disabled && index!==selected) change(options[index]);
  }
  function reset() {
    pointer.current=null;
    show(null);
  }
  return <div role="group" aria-label={label} className={primary?"segmented-switch primary-switch":"segmented-switch"}
    style={{"--steps":options.length,"--index":preview??selected} as CSSProperties}
    onPointerDown={e=>{
      if(disabled || e.button!==0 || !e.isPrimary) return;
      pointer.current={id:e.pointerId,x:e.clientX,sliding:false};
      // Keep taps targeted at their button, including touch taps with implicit capture.
      const button=(e.target as HTMLElement).closest("button");
      (button??e.currentTarget).setPointerCapture(e.pointerId);
    }}
    onPointerMove={e=>{
      const p=pointer.current;
      if(!p || p.id!==e.pointerId || (!p.sliding && Math.abs(e.clientX-p.x)<5)) return;
      if(!p.sliding){
        p.sliding=true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      show(indexAt(e.currentTarget,e.clientX));
    }}
    onPointerUp={e=>{
      const p=pointer.current;
      if(p?.id!==e.pointerId) return;
      if(p.sliding) {
        const index=indexAt(e.currentTarget,e.clientX);
        activate(index);
        e.currentTarget.querySelectorAll("button")[index].focus({preventScroll:true});
      }
      reset();
    }}
    onPointerCancel={reset}
    onKeyDown={e=>{
      const next = e.key==="Home" ? 0 : e.key==="End" ? options.length-1 :
        e.key==="ArrowLeft" ? (selected+options.length-1)%options.length :
        e.key==="ArrowRight" ? (selected+1)%options.length : null;
      if(next===null) return;
      e.preventDefault();
      activate(next);
      e.currentTarget.querySelectorAll("button")[next].focus();
    }}>
    {options.map((item,i)=><button type="button" key={item} disabled={disabled} aria-pressed={i===selected}
      tabIndex={i===selected?0:-1} data-active={i===(preview??selected)}
      onClick={()=>activate(i)}>{render?render(item):item}</button>)}
  </div>;
}
