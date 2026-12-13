import type { KeyboardEvent, PointerEvent } from 'react';

// Let vertical gestures scroll the page. Capture on the original bar so taps
// still activate the correct button even when a finger lands on its label.
export function trackBars(select:(index:number)=>void) {
  function track(event:PointerEvent<HTMLDivElement>) {
    if(!event.isPrimary)return;
    const buttons=Array.from(event.currentTarget.querySelectorAll('button'));
    const {left,width}=event.currentTarget.getBoundingClientRect();
    if(!width||!buttons.length)return;
    const index=Math.max(0,Math.min(buttons.length-1,Math.floor((event.clientX-left+event.currentTarget.scrollLeft)/event.currentTarget.scrollWidth*buttons.length)));
    if(event.type==='pointerdown')buttons[index].setPointerCapture?.(event.pointerId);
    select(index);
  }
  return {
    onPointerDown:track,
    onPointerMove:track,
    onKeyDown(event:KeyboardEvent<HTMLDivElement>) {
      const buttons=Array.from(event.currentTarget.querySelectorAll('button'));
      const at=buttons.indexOf(event.target as HTMLButtonElement);
      if(at<0)return;
      const next=({ArrowLeft:at-1,ArrowRight:at+1,Home:0,End:buttons.length-1} as Record<string,number>)[event.key];
      if(next===undefined)return;
      event.preventDefault();
      buttons[next]?.focus();
    }
  };
}
