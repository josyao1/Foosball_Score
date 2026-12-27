// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from '../App';

vi.mock('../lib/store',()=>({useStore:()=>({games:[{id:'g',rivalry_id:'r',revision:1,started_at:'2027-01-03T08:00:00Z',ended_at:'2027-01-03T08:01:00Z',
  goals:[{id:'one',actor_side:'a',rung:'middle',flags:[],elapsed_ms:1000,occurred_at:'2027-01-03T08:00:01Z'}]}],
  rivalries:[{id:'r',player_a:'Josh',player_b:'Brooks',created_at:''}],players:[],cloud:true,loading:false,error:null})}));
const files=['src/pages/dashboard.css','src/pages/leaderboard.css','src/styles.css','src/game-scoreboards.css','src/designs.css','src/sides.css','src/live-scoring.css','src/components/app-navigation.css'];
const source=files.map(path=>readFileSync(path,'utf8')).join('\n');
let sheet:HTMLStyleElement|undefined;
afterEach(()=>{cleanup();sheet?.remove();vi.restoreAllMocks();vi.unstubAllGlobals();delete document.documentElement.dataset.design;});

// jsdom does not lay out pixels or evaluate media queries. Apply each width's
// rules explicitly to check the cascade, including the real shared styles.
function applyWidth(width:number,height=640) {
  const css=postcss.parse(source.replace(/clamp\((\d+)px, ([\d.]+)vh, (\d+)px\)/g,
    (_,min,vh,max)=>Math.max(Number(min),Math.min(Number(max),height*Number(vh)/100))+'px'));
  css.walkAtRules(rule=>{
    if(rule.name==='media') {
      const matches=rule.params.split(',').some(query=>{
        if(/print|forced-colors|prefers-reduced-motion/.test(query))return false;
        return [...query.matchAll(/(min|max)-width\s*:\s*(\d+)px/g)].every(([,mode,n])=>mode==='max'?width<=Number(n):width>=Number(n));
      });
      if(matches)rule.replaceWith(...rule.nodes!);else rule.remove();
    } else if(['container','supports','keyframes','import','font-face'].includes(rule.name))rule.remove();
  });
  sheet=document.createElement('style');sheet.textContent=css.toString();document.head.append(sheet);
}

it.each([320,375,390,600,700,701,1024,1280,1440])('keeps filters, cards and navigation constrained at %ipx',async width=>{
  vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
  vi.spyOn(Date,'now').mockReturnValue(Date.parse('2027-01-03T08:02:00Z'));
  applyWidth(width);
  const {container}=render(<MemoryRouter initialEntries={['/leaderboard']}><App/></MemoryRouter>);
  await screen.findByRole('heading',{name:'Leaderboard'});
  const css=(selector:string)=>getComputedStyle(container.querySelector(selector)!);
  expect(css('.leader-filters').flexDirection).toBe('row');
  expect(css('.leader-filters').flexWrap).toBe('nowrap');
  expect(css('.leader-filter-control').flexDirection).toBe('row');
  expect(css('.leader-filter').fontSize).toBe('16px');
  expect(css('.leader-filter-control').minHeight).toBe('44px');
  expect(css('.leader-card h2').marginTop).toBe('0px');
  expect(['auto','0px']).toContain(css('.leader-card h2').minHeight);
  const grid = css('.leader-grid');
  const columns = grid.getPropertyValue('--leader-columns').trim();
  expect(columns).toBe(width <= 700 ? '1' : '3');
  expect(grid.gridTemplateColumns.replaceAll(' ','').replace('var(--leader-columns)', columns))
    .toBe(`repeat(${columns},minmax(0,1fr))`);
  expect(parseFloat(css('.leader-heading').gap)).toBe(0);
  if(width<=600) {
    expect(css('.leader-heading').marginTop).toBe('0px');
    expect(container.querySelector('.leader-scope')).toBeNull();
    expect(screen.getByLabelText('Leaderboard period').getAttribute('aria-description')).toBe('Since Sunday, Pacific time · All formats');
    expect(css('.profile-picker').maxWidth).toBe(width<=380?'116px':'145px');
  }
  expect(container.querySelectorAll('.shell-sidebar nav a')).toHaveLength(16);
  expect(css('.shell-sidebar').display).toBe(width<1024?'none':'flex');
  expect(css('.shell-bottom-nav').display).toBe(width<1024?'grid':'none');
  expect(css('.shell-content > .app-footer').marginLeft).toBe('auto');
  expect(css('.shell-content > .app-footer').marginRight).toBe('auto');
  expect(css('.shell-content > .app-footer').width.replaceAll(' ','')).toBe(width<=700?'calc(100%-32px)':'calc(100%-56px)');
  const nav=screen.getByRole('navigation',{name:width<1024?'Mobile navigation':'Main navigation'});
  expect(nav.querySelector('[aria-current="page"]')?.getAttribute('href')).toBe('/leaderboard');
});
it('stacks each card below its own column after a height change or a switch to phone width',async()=>{
  vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
  let resizeCard: (()=>void) | undefined;
  vi.stubGlobal('ResizeObserver',class {
    constructor(readonly callback:()=>void){}
    observe(element:Element){
      if (element.matches('.leader-card-link')) resizeCard=this.callback;
    }
    disconnect(){}
  });
  const {container}=render(<MemoryRouter initialEntries={['/leaderboard?group=Specials']}><App/></MemoryRouter>);
  await screen.findByRole('heading',{name:'Leaderboard'});
  const grid=container.querySelector<HTMLElement>('.leader-grid')!;
  const cards=Array.from(grid.querySelectorAll<HTMLElement>('.leader-card-link'));
  const heights=[240,300,270,250,220,200];
  cards.forEach((card,i)=>vi.spyOn(card,'getBoundingClientRect').mockImplementation(()=>new DOMRect(0,0,160,heights[i])));
  grid.style.setProperty('--leader-columns','3');
  grid.style.columnGap='18px';
  resizeCard!();
  expect(cards[3].style.marginBlockStart).toBe('258px');
  heights[0]+=44;
  resizeCard!();
  expect(cards[3].style.marginBlockStart).toBe('302px');
  grid.style.setProperty('--leader-columns','1');
  grid.style.columnGap='12px';
  window.dispatchEvent(new Event('resize'));
  expect(cards[2].style.marginBlockStart).toBe('608px');
  expect(cards[3].style.marginBlockStart).toBe('890px');
});

it('budgets every sidebar item within a 640px laptop viewport without shrinking phone touch targets',()=>{
 vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 applyWidth(1280);
 const {container}=render(<MemoryRouter initialEntries={['/leaderboard']}><App/></MemoryRouter>);
 const px=(value:string)=>Number.parseFloat(value)||0;
 const style=(selector:string)=>getComputedStyle(container.querySelector(selector)!);
 const links=container.querySelectorAll('.shell-sidebar nav a');
 expect(links).toHaveLength(16);
 expect(style('.shell-sidebar .shell-nav a').minHeight).toBe('25px');
 const groups=container.querySelectorAll('.shell-sidebar .shell-nav-group');
 const groupStyle=style('.shell-sidebar .shell-nav-group'),labelStyle=style('.shell-group-label');
 const brandStyle=style('.shell-sidebar-brand'),bottomStyle=style('.shell-sidebar-bottom'),sidebarStyle=style('.shell-sidebar');
 const rowHeight=px(style('.shell-sidebar .shell-nav a').minHeight);
 const total=links.length*rowHeight+groups.length*(px(groupStyle.marginTop)+px(labelStyle.lineHeight)+px(labelStyle.paddingBottom))+(links.length-4)*px(groupStyle.gap)+6*px(style(".shell-sidebar .shell-nav").gap)
  +px(brandStyle.minHeight)+px(brandStyle.marginBottom)+px(bottomStyle.paddingTop)+px(style('.shell-sidebar-bottom button').minHeight)+px(sidebarStyle.paddingBottom)+4;
 expect(total).toBeLessThan(640);
});
