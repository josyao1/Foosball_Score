// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from '../App';

vi.mock('../lib/store',()=>({useStore:()=>({games:[],rivalries:[],players:[],cloud:true,loading:false,error:null})}));
const files=['src/pages/dashboard.css','src/pages/leaderboard.css','src/styles.css','src/game-scoreboards.css','src/designs.css','src/sides.css','src/live-scoring.css'];
const source=files.map(path=>readFileSync(path,'utf8')).join('\n');
let sheet:HTMLStyleElement|undefined;
afterEach(()=>{cleanup();sheet?.remove();vi.restoreAllMocks();delete document.documentElement.dataset.design;});

// jsdom does not lay out pixels or evaluate media queries. Apply each width's
// rules explicitly to check the cascade, including the real shared styles.
function applyWidth(width:number) {
  const css=postcss.parse(source);
  css.walkAtRules(rule=>{
    if(rule.name==='media') {
      const matches=rule.params.split(',').some(query=>{
        if(/forced-colors|prefers-reduced-motion/.test(query))return false;
        return [...query.matchAll(/(min|max)-width\s*:\s*(\d+)px/g)].every(([,mode,n])=>mode==='max'?width<=Number(n):width>=Number(n));
      });
      if(matches)rule.replaceWith(...rule.nodes!);else rule.remove();
    } else if(['container','supports','keyframes','import','font-face'].includes(rule.name))rule.remove();
  });
  sheet=document.createElement('style');sheet.textContent=css.toString();document.head.append(sheet);
}

it.each([320,375,390,600,700,701,1024,1280,1440])('keeps filters, cards and navigation constrained at %ipx',width=>{
  vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
  applyWidth(width);
  const {container}=render(<MemoryRouter initialEntries={['/leaderboard']}><App/></MemoryRouter>);
  const css=(selector:string)=>getComputedStyle(container.querySelector(selector)!);
  expect(css('.leader-filters').flexDirection).toBe('row');
  expect(css('.leader-filters').flexWrap).toBe('nowrap');
  expect(css('.leader-filter-control').flexDirection).toBe('row');
  expect(css('.leader-filter').fontSize).toBe('16px');
  expect(css('.leader-filter-control').minHeight).toBe('44px');
  expect(css('.leader-card h2').marginTop).toBe('0px');
  expect(['auto','0px']).toContain(css('.leader-card h2').minHeight);
  expect(css('.leader-grid').gridTemplateColumns.replaceAll(' ','')).toBe(`repeat(${width<=700?2:3},minmax(0,1fr))`);
  expect(parseFloat(css('.leader-heading').gap)).toBe(0);
  if(width<=600) {
    expect(css('.leader-heading').marginTop).toBe('0px');
    expect(css('.leader-scope').display).toBe('none');
    expect(css('.header-tools').gridColumn).toBe('2');
    expect(css('.header-tools').gridRow).toBe('1');
    expect(css('.profile-picker').maxWidth).toBe(width<=380?'90px':'116px');
  }
  expect(screen.getByRole('navigation',{name:'Main navigation'}).querySelectorAll('a')).toHaveLength(5);
  expect(screen.getByRole('link',{name:'Home'}).closest('.header-tools')).toBeTruthy();
});
