// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import { cleanup, render, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { Elo } from './Elo';
import { PlayerProfile } from './PlayerProfile';
import { Route, Routes } from 'react-router-dom';
vi.mock('../lib/store',()=>({useStore:()=>({games:Array.from({length:10},(_,i)=>({id:String(i),rivalry_id:'r',revision:1,started_at:'2026-01-01T00:00:00Z',ended_at:'2026-01-01T00:01:00Z',goals:[]})),rivalries:[{id:'r',player_a:'Josh',player_b:'Chris',created_at:''}],players:[{id:'josh',name:'Josh',created_at:''}]})}));
const source=['src/pages/elo.css','src/pages/player-profile.css','src/components/views/career.css','src/components/profile-matchups.css','src/components/profile-overview.css','src/components/record-visual.css','src/players.css','src/components/chemistry.css','src/styles.css','src/game-scoreboards.css','src/designs.css','src/sides.css','src/live-scoring.css'].map(file=>readFileSync(file,'utf8')).join('\n');
let sheet:HTMLStyleElement|undefined;
afterEach(()=>{cleanup();sheet?.remove();});
// Code-level cascade review only: jsdom cannot measure rendered pixel geometry.
function apply(width:number) {
 const css=postcss.parse(source);
 css.walkAtRules(rule=>{
  if(['media','container'].includes(rule.name)){
   const scope=rule.name==='container'?Math.min(width<1024?width-32:width-56-Math.max(184,Math.min(252,100+width*.08)),1120):width;
   const matches=!/print|forced-colors|prefers-reduced-motion/.test(rule.params)&&[...rule.params.matchAll(/(min|max)-width\s*:\s*(\d+)px/g)].every(([,mode,n])=>mode==='max'?scope<=Number(n):scope>=Number(n));
   if(matches)rule.replaceWith(...rule.nodes!);else rule.remove();
  }else if(['supports','keyframes','import','font-face'].includes(rule.name))rule.remove();
 });
 sheet=document.createElement('style');sheet.textContent=css.toString();document.head.append(sheet);
}
it.each([320,375,390,768,1024,1280,1440])('constrains ranking columns and profile cards at %ipx',width=>{
 apply(width);
 const result=render(<MemoryRouter><Elo/></MemoryRouter>);
 const computed=(selector:string)=>getComputedStyle(result.container.querySelector(selector)!);
 expect(computed('.elo-standings table').tableLayout).toBe('fixed');
 expect(computed('.elo-movers').gridTemplateColumns.replaceAll(' ','')).toBe('repeat(2,minmax(0,1fr))');
 const pageWidth=width<1024?width-32:width-56-Math.max(184,Math.min(252,100+width*.08));
 expect(computed('.elo-modes button').minHeight).toBe(pageWidth<=600?'30px':'44px');
 expect(computed('.elo-format-col').display).toBe(pageWidth<=800?'none':'table-cell');
 expect(computed('.elo-mobile-records').display).toBe(pageWidth>600&&pageWidth<=800?'flex':'none');
 expect(computed('.elo-player > span > small').display).toBe(pageWidth<=600?'none':'block');
 expect(computed('.elo-player .player-jersey').display).not.toBe('none');
 if(pageWidth<=600){
  expect(computed('.elo-rating-col').width).toBe('24%');
  expect(computed('.elo-week-col').width).toBe('20%');
  expect(computed('.elo-rating').textAlign).toBe('center');
  expect(computed('.elo-standings tbody td:last-child').textAlign).toBe('center');
  expect(computed('.elo-week-col').whiteSpace).toBe('nowrap');
 }
 result.unmount();
 const profile=render(<MemoryRouter initialEntries={['/players/josh?tab=matchups']}><Routes><Route path="/players/:playerId" element={<PlayerProfile/>}/></Routes></MemoryRouter>);
 const style=(selector:string)=>getComputedStyle(profile.container.querySelector(selector)!);
 expect(style('.profile-matchups-grid').alignItems).toBe('stretch');
 expect(style('.profile-matchups-grid').gridTemplateColumns.replaceAll(' ','')).toBe(width<752?'minmax(0,1fr)':'repeat(2,minmax(0,1fr))');
 expect(profile.container.querySelector('.passport-chemistry')).toBeNull();
 expect(style('.profile-matchup-layout').gridTemplateColumns.replaceAll(' ','')).toBe(pageWidth<=720?'minmax(0,1fr)':'190pxminmax(0,1fr)');
 expect(style('.profile-matchup-people').gridTemplateColumns.replaceAll(' ','')).toBe(pageWidth<=720?'repeat(2,minmax(0,1fr))':'none');
 profile.unmount();
 const overview=render(<MemoryRouter initialEntries={['/players/josh']}><Routes><Route path="/players/:playerId" element={<PlayerProfile/>}/></Routes></MemoryRouter>);
 expect(getComputedStyle(overview.container.querySelector('.profile-overview-grid')!).gridTemplateColumns.replaceAll(' ','')).toBe(pageWidth<=720?'minmax(0,1fr)':'repeat(2,minmax(0,1fr))');
 expect(getComputedStyle(overview.container.querySelector('.career-spread')!).gridTemplateColumns.replaceAll(' ','')).toBe(pageWidth<=720?'minmax(0,1fr)':'repeat(2,minmax(0,1fr))');
 fireEvent.click(overview.getByRole('button',{name:'Classic'}));
 expect(getComputedStyle(overview.container.querySelector('.profile-record-feature')!).gridTemplateColumns.replaceAll(' ','')).toBe(pageWidth<=430?'15pxminmax(0,1fr)72px':'18pxminmax(0,1fr)88px');
});
