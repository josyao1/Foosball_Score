import { useEffect } from 'react';

const fills='.home-milestone-track > i, .profile-record-track > i, .home-rung-strip';
const columns='.sc-bar-fill:not(.sc-bar-fill--empty)';
const targets=`${fills}, ${columns}`;

/** Fill each newly mounted bar on first visibility. */
export function EntryMotion() {
  useEffect(()=>{
    const root=document.getElementById('main');
    const preference=window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if(!root || !preference || preference.matches || typeof IntersectionObserver==='undefined' || !HTMLElement.prototype.animate)return;
    const seen=new WeakSet<Element>(),pending=new Set<Element>();
    const animations=new Map<Element,Animation>();
    const observer=new IntersectionObserver(entries=>{
      let columnIndex=0;
      for(const entry of entries) {
        const element=entry.target as HTMLElement;
        if(!entry.isIntersecting || seen.has(element))continue;
        seen.add(element);pending.delete(element);observer.unobserve(element);
        if(preference.matches)continue;
        const column=element.matches(columns);
        const frames:Keyframe[]=column ? [{height:'0px'},{height:`${element.getBoundingClientRect().height}px`}]
          : [{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0% 0 0)'}];
        const delay=column?Math.min(columnIndex++*30,180):0;
        const animation=element.animate(frames,{duration:550,delay,easing:'cubic-bezier(.22,.8,.25,1)',fill:'backwards'});
        animations.set(element,animation);
        animation.addEventListener('finish',()=>animations.delete(element),{once:true});
      }
    },{threshold:0.08});
    const scan=()=>{
      for(const element of pending)if(!element.isConnected){observer.unobserve(element);pending.delete(element);}
      for(const [element,animation] of animations)if(!element.isConnected){animation.cancel();animations.delete(element);}
      root.querySelectorAll(targets).forEach(element=>{
        if(!seen.has(element) && !pending.has(element)){pending.add(element);observer.observe(element);}
      });
    };
    scan();
    const mutations=new MutationObserver(changes=>{
      // Windowed goal rows never contain animated bars. Avoid scanning the
      // entire page as those rows enter and leave the viewport.
      if(changes.every(change=>change.target instanceof Element && change.target.closest('.league-ball-wall')))return;
      if(changes.some(change=>change.type==='attributes' || [...change.addedNodes,...change.removedNodes].some(node=>node.nodeType===1)))scan();
    });
    mutations.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
    const stop=()=>{observer.disconnect();mutations.disconnect();animations.forEach(animation=>animation.cancel());animations.clear();pending.clear();};
    const onPreference=()=>{if(preference.matches)stop();};
    const onFocus=(event:FocusEvent)=>{
      for(const [element,animation] of animations)if(event.target instanceof Node && element.contains(event.target)){animation.cancel();animations.delete(element);}
    };
    preference.addEventListener?.('change',onPreference);
    root.addEventListener('focusin',onFocus);
    return ()=>{stop();preference.removeEventListener?.('change',onPreference);root.removeEventListener('focusin',onFocus);};
  },[]);
  return null;
}
