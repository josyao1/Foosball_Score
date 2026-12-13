// @vitest-environment jsdom
import {readFileSync} from 'node:fs';
import postcss from 'postcss';
import {cleanup,render,fireEvent} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,expect,it,vi} from 'vitest';
import {LeagueStats} from './LeagueStats';
vi.mock('../lib/store',()=>({useStore:()=>({games:[{id:'g',rivalry_id:'r',revision:1,started_at:'2026-01-01T20:00:00Z',ended_at:'2026-01-01T20:05:00Z',goals:[]}],rivalries:[{id:'r',player_a:'Josh',player_b:'Brooks',created_at:''}]})}));
const source=['src/styles.css','src/designs.css','src/pages/league-stats.css','src/components/views/views.css'].map(p=>readFileSync(p,'utf8')).join('\n');
let sheet:HTMLStyleElement|undefined;
afterEach(()=>{cleanup();sheet?.remove();});
// Review responsive cascade at representative content widths; jsdom does not measure pixels.
it.each([288,343,398,700,960,1200])('keeps the stats layout compact at %ipx content width',width=>{
 const css=postcss.parse(source);
 css.walkAtRules(rule=>{
  if(['media','container'].includes(rule.name)){
   const matches=!/print|forced-colors|prefers/.test(rule.params)&&[...rule.params.matchAll(/(min|max)-width\s*:\s*(\d+)px/g)].every(([,kind,n])=>kind==='max'?width<=Number(n):width>=Number(n));
   if(matches)rule.replaceWith(...rule.nodes!);else rule.remove();
  }else if(['supports','keyframes','import','font-face'].includes(rule.name))rule.remove();
 });
 sheet=document.createElement('style');sheet.textContent=css.toString();document.head.append(sheet);
 const view=render(<MemoryRouter><LeagueStats/></MemoryRouter>),style=(selector:string)=>getComputedStyle(view.container.querySelector(selector)!);
 expect(style('.league-match-bottom').gridTemplateColumns).toBe(width<=650?'minmax(0,1fr)':'1fr 1fr');
 expect(style('.league-stats-period select').minHeight).toBe('44px');
 expect(style('.league-stats-heading').flexWrap).toBe('wrap');
 if(width<=650){
  expect(style('.league-total-strip').gridTemplateColumns).toBe('repeat(6,minmax(0,1fr))');
  expect(style('.league-total-strip > div:nth-child(3)').gridColumn).toBe('span 2');
  expect(style('.league-total-strip > div:nth-child(3)').display).toBe('block');
  expect(style('.league-total-strip dt').justifyContent).toBe('center');
 }
 fireEvent.click(view.getByRole('button',{name:'Activity'}));
 expect(style('.league-activity-pair').gridTemplateColumns).toBe(width<=650?'minmax(0,1fr)':'1fr 1.2fr');
 expect(view.container.querySelectorAll('.league-columns button')).toHaveLength(15);
 fireEvent.click(view.getByRole('button',{name:'Goals'}));
 expect(style('.league-scoring-spread').gridTemplateColumns).toBe(width<=650?'minmax(0,1fr)':'1.1fr 1fr');
 expect(style('.league-goal-wheel').flexShrink).toBe('0');
 if(width<=650){
  expect(style('.league-type-body').flexDirection).toBe('column');
  expect(style('.league-type-legend').width).toBe('100%');
  expect(style('.league-type-legend').maxWidth).toBe('none');
  expect(style('.league-pitch-markings').display).toBe('none');
 }
});
