import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { it,expect } from 'vitest';
import { Chapter } from './Chapters';
import type {Review} from './season';
import {PlayerAppearanceContext} from '../lib/PlayerAppearanceContext';

const path=process.env.WRAPPED_SNAPSHOT;
it.skipIf(!path)('renders every chapter for every player in a local preview snapshot',()=>{
  const data:Review=JSON.parse(readFileSync(path!,'utf8'));
  const names=data.stories.map(s=>s.player);
  expect(names.length).toBeGreaterThan(0);
  for(const s of data.stories){
    expect(s.chapters).toHaveLength(9);
    expect(new Set(s.chapters).size).toBe(9);
    expect(s.best.length).toBeLessThanOrEqual(4);
    expect(new Set(s.best.map(g=>g.id)).size).toBe(s.best.length);
    expect(s.start.steps.map(m=>m.id)).not.toContain(s.featured.id);
    expect(s.chapters.includes('The crown')).toBe(s.earned.length>0);
    for(const [chapter,label] of s.chapters.entries()){
      const html=renderToStaticMarkup(<PlayerAppearanceContext.Provider value={data.players}>
        <Chapter s={s} data={data} chapter={chapter} openCrown={()=>{}}/>
      </PlayerAppearanceContext.Provider>);
      expect(html,s.player+' '+label).not.toMatch(/NaN|undefined|Invalid Date|Infinity/);
      expect(html).toContain(label==='End credits'?'Save ticket':'<h2>');
    }
  }
});
