// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { it, expect, vi } from 'vitest';
import type { Review } from './season';

const path=process.env.WRAPPED_SNAPSHOT;
it.skipIf(!path)('keeps the viewport in place through chapters, swipes, player and crown tabs',async()=>{
  const data:Review=JSON.parse(readFileSync(path!,'utf8'));
  const player=data.stories[0].player;
  document.body.innerHTML='<div id="root"></div>';
  history.replaceState(null,'','/wrapped.html?player='+encodeURIComponent(player));
  try {
    vi.stubGlobal('fetch',async()=>({json:async()=>data}));
    const scroll=vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
    vi.spyOn(window,'scrollY','get').mockReturnValue(90);
    await act(async()=>{await import('./main');});
    fireEvent.change(screen.getByLabelText('League password'),{target:{value:'dunk'}});
    await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Enter'}));});
    fireEvent.click(screen.getByRole('button',{name:'Next'}));
    const main=screen.getByRole('main');
    vi.spyOn(main,'getBoundingClientRect').mockReturnValue({top:-90} as DOMRect);
    const click=(name:string)=>fireEvent.click(screen.getByRole('button',{name}));
    click('Signature');
    expect(location.search).toContain('chapter=5');
    expect(main.style.minHeight).toBe(window.innerHeight+90+'px');
    const card=screen.getByRole('article');
    fireEvent.touchStart(card,{touches:[{clientX:160,clientY:90}]});
    fireEvent.touchEnd(card,{changedTouches:[{clientX:40,clientY:90}]});
    expect(location.search).toContain('chapter=6');
    fireEvent.keyDown(window,{key:'ArrowLeft'});
    expect(location.search).toContain('chapter=5');
    click('Next player');
    expect(new URLSearchParams(location.search).get('player')).toBe(data.stories[1].player);
    click('The Crown');
    for(const name of ['D1','D2','League'])click(name);
    click('Wrapped');
    expect(scroll).not.toHaveBeenCalled();
  } finally {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
