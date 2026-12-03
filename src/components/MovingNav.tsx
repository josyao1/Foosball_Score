import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

type Bounds = { x:number; y:number; width:number; height:number };

/** One shared highlight travels behind the links; navigation stays immediate. */
export function MovingNav({children,className,label,activeKey}:{children:ReactNode;className:string;label:string;activeKey:string}) {
  const nav=useRef<HTMLElement>(null);
  const [bounds,setBounds]=useState<Bounds|null>(null);
  useLayoutEffect(()=>{
    const element=nav.current;
    if(!element)return;
    const measure=()=>{
      const active=element.querySelector<HTMLElement>('.is-active') ?? element.querySelector<HTMLElement>('[aria-current="page"]');
      if(!active){setBounds(null);return;}
      const parent=element.getBoundingClientRect(),row=active.getBoundingClientRect();
      const next=row.width && row.height ? {x:row.left-parent.left+element.scrollLeft-element.clientLeft,y:row.top-parent.top+element.scrollTop-element.clientTop,width:row.width,height:row.height} : null;
      setBounds(previous=>previous?.x===next?.x && previous?.y===next?.y && previous?.width===next?.width && previous?.height===next?.height ? previous : next);
    };
    measure();
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure);
    observer?.observe(element);
    element.querySelectorAll('a,button,.shell-nav-group').forEach(child=>observer?.observe(child));
    window.addEventListener('resize',measure);
    return ()=>{observer?.disconnect();window.removeEventListener('resize',measure);};
  },[activeKey]);
  return <nav ref={nav} className={`${className} shell-moving-nav${bounds?' has-moving-highlight':''}`} aria-label={label}>
    {bounds && <span className="shell-nav-highlight" aria-hidden="true" style={{width:bounds.width,height:bounds.height,transform:`translate(${bounds.x}px, ${bounds.y}px)`}}/>}
    {children}
  </nav>;
}
