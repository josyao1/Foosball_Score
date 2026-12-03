// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { EntryMotion } from './EntryMotion';
let intersect:IntersectionObserverCallback;
const observe=vi.fn(),unobserve=vi.fn(),disconnect=vi.fn(),cancel=vi.fn();
function setup(reduced=false) {
  vi.stubGlobal('matchMedia',()=>({matches:reduced,addEventListener:vi.fn(),removeEventListener:vi.fn()}));
  vi.stubGlobal('IntersectionObserver',class {constructor(cb:IntersectionObserverCallback){intersect=cb;} observe=observe;unobserve=unobserve;disconnect=disconnect;});
  const animate=vi.fn((_frames:Keyframe[],_options:KeyframeAnimationOptions)=>({cancel,addEventListener:vi.fn()}));
  Object.defineProperty(HTMLElement.prototype,'animate',{configurable:true,value:animate});
  return animate;
}
function enter(elements:Element[]) {act(()=>intersect(elements.map(target=>({target,isIntersecting:true})) as IntersectionObserverEntry[],{} as IntersectionObserver));}
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks();vi.clearAllMocks();Reflect.deleteProperty(HTMLElement.prototype,'animate');});
it('leaves player cards outside the entrance animation',()=>{
  const animate=setup();render(<><main id="main"><div className="players-page"><ul className="player-carousel-list"><li>Ada</li><li>Bea</li></ul></div></main><EntryMotion/></>);
  expect(observe).not.toHaveBeenCalled();expect(animate).not.toHaveBeenCalled();
});
it('fills bars without scaling chart labels or changing rung segment proportions',()=>{
  const animate=setup();const view=render(<><main id="main"><div className="home-milestone-track"><i/></div><div className="home-rung-strip"><i/></div><span className="sc-bar-fill"><span>10</span></span></main><EntryMotion/></>);
  const targets=[view.container.querySelector('.home-milestone-track i')!,view.container.querySelector('.home-rung-strip')!,view.container.querySelector('.sc-bar-fill')!];
  vi.spyOn(targets[2],'getBoundingClientRect').mockReturnValue({height:80} as DOMRect);
  enter(targets);
  expect(animate.mock.calls[0][0]).toEqual([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0% 0 0)'}]);
  expect(animate.mock.calls[1][0]).toEqual(animate.mock.calls[0][0]);
  expect(animate.mock.calls[2][0]).toEqual([{height:'0px'},{height:'80px'}]);
});
it('leaves content immediately visible with reduced motion',()=>{
  const animate=setup(true);render(<><main id="main"><div className="home-rung-strip"/></main><EntryMotion/></>);
  expect(observe).not.toHaveBeenCalled();expect(animate).not.toHaveBeenCalled();
});

it('observes bars arriving after data loads and releases removed panels',async()=>{
  const animate=setup();const view=render(<><main id="main"/><EntryMotion/></>);
  const bar=document.createElement('div');bar.className='home-rung-strip';
  await act(async()=>{view.container.querySelector('main')!.append(bar);});
  expect(observe).toHaveBeenCalledWith(bar);enter([bar]);expect(animate).toHaveBeenCalledTimes(1);
  await act(async()=>{bar.remove();});expect(cancel).toHaveBeenCalledTimes(1);
});
