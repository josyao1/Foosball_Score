// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MovingNav } from './MovingNav';
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();});
function geometry() {
  let compact=false;
  vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(function(this:HTMLElement){
    const top=this.tagName==='NAV'?20:this.textContent==='Home'?30:compact?90:150;
    return {x:10,y:top,left:10,top,right:compact?66:174,bottom:top+36,width:compact?56:164,height:36,toJSON:()=>({})};
  });
  return ()=>{compact=true;};
}
function menu(active:string){return <MovingNav className="shell-nav" label="Test navigation" activeKey={active}><a aria-current={active==='home'?'page':undefined}>Home</a><a aria-current={active==='elo'?'page':undefined}>Elo</a></MovingNav>;}
it('moves the same highlight between active rows without replacing it',()=>{
  geometry();const view=render(menu('home'));const highlight=view.container.querySelector('.shell-nav-highlight') as HTMLElement;
  expect(highlight.style.transform).toBe('translate(0px, 10px)');
  view.rerender(menu('elo'));
  expect(view.container.querySelector('.shell-nav-highlight')).toBe(highlight);
  expect(highlight.style.transform).toBe('translate(0px, 130px)');
  expect(highlight.getAttribute('aria-hidden')).toBe('true');
});
it('repositions when the navigation layout changes and removes the highlight on unmatched pages',()=>{
  const compact=geometry();const view=render(menu('elo'));
  compact();act(()=>window.dispatchEvent(new Event('resize')));
  const highlight=view.container.querySelector('.shell-nav-highlight') as HTMLElement;
  expect(highlight.style.width).toBe('56px');expect(highlight.style.transform).toBe('translate(0px, 70px)');
  view.rerender(menu('unknown'));expect(view.container.querySelector('.shell-nav-highlight')).toBeNull();
});
it('slides horizontally to the mobile Menu control when it opens',()=>{
  vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(function(this:HTMLElement){
    const left=this.tagName==='BUTTON'?240:0;
    return {x:left,y:500,left,top:500,right:left+60,bottom:552,width:60,height:52,toJSON:()=>({})};
  });
  const mobile=(opened:boolean)=><MovingNav className="shell-bottom-nav" label="Mobile" activeKey={String(opened)}><a aria-current="page">Home</a><button className={opened?'is-active':undefined}>Menu</button></MovingNav>;
  const view=render(mobile(false));const highlight=view.container.querySelector('.shell-nav-highlight') as HTMLElement;
  expect(highlight.style.transform).toBe('translate(0px, 0px)');
  view.rerender(mobile(true));expect(highlight.style.transform).toBe('translate(240px, 0px)');
});
