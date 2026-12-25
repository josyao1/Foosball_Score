import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { Jerseys } from "./DoublesSetup";
import type { Entry } from "../lib/tournaments";

type Drag = {from:number; to:number; pointer:number; y:number; frame:number};

export function TournamentSeedList({entries, move, openers}:{entries:Entry[];move:(from:number,to:number)=>void;openers?:ReadonlyMap<string,string>}) {
  const drag = useRef<Drag | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const [preview,show] = useState<{from:number;to:number} | null>(null);

  function target(root:HTMLOListElement, y:number) {
    const rows=Array.from(root.children);
    const index=rows.findIndex(row=>y < row.getBoundingClientRect().bottom);
    return index<0 ? rows.length-1 : index;
  }
  function track() {
    const current=drag.current;
    const root=list.current;
    if(!current || !root) return;
    const dialog=root.closest("dialog")!;
    const bounds=dialog.getBoundingClientRect();
    const bottom=dialog.querySelector("footer")!.getBoundingClientRect().top;
    if(current.y < bounds.top+38) dialog.scrollTop-=7;
    else if(current.y > bottom-38) dialog.scrollTop+=7;
    const to=target(root,current.y);
    if(to!==current.to) {
      current.to=to;
      show({from:current.from,to});
    }
    current.frame=requestAnimationFrame(track);
  }
  function stop() {
    if (drag.current) cancelAnimationFrame(drag.current.frame);
    drag.current=null;
    show(null);
  }
  useEffect(()=>()=>{if(drag.current) cancelAnimationFrame(drag.current.frame);},[]);

  return <ol className="cup-seeds" ref={list}>
    {entries.map((p,i)=><li key={p.id} className="cup-seed"
      data-dragging={preview?.from===i || undefined}
      data-drop={preview?.to===i && preview.from!==i ? (preview.from<i?"after":"before") : undefined}>
      <span className="cup-handle" aria-hidden="true"
        onPointerDown={e=>{
          if(e.button!==0 || !e.isPrimary || drag.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current={from:i,to:i,pointer:e.pointerId,y:e.clientY,frame:requestAnimationFrame(track)};
          show({from:i,to:i});
        }}
        onPointerMove={e=>{if(drag.current?.pointer===e.pointerId) drag.current.y=e.clientY;}}
        onPointerUp={e=>{
          const active=drag.current;
          if(active?.pointer!==e.pointerId) return;
          stop();
          move(active.from,target(list.current!,e.clientY));
        }}
        onPointerCancel={stop}
        onLostPointerCapture={stop}>
        <GripVertical size={17}/>
      </span>
      <span className="cup-place">{i+1}</span>
      <Jerseys entry={p}/>
      <b>{p.name} <small>{openers ? openers.get(p.id) : <>{Math.round(p.rating)}{p.penalty>0 && " · −"+p.penalty}</>}</small></b>
      <button disabled={!i} aria-label={"Move "+p.name+" up"} onClick={()=>move(i,i-1)}><ArrowUp size={16}/></button>
      <button disabled={i===entries.length-1} aria-label={"Move "+p.name+" down"} onClick={()=>move(i,i+1)}><ArrowDown size={16}/></button>
    </li>)}
  </ol>;
}
