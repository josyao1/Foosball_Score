import { expect, it } from 'vitest';
import { ELO_CALIBRATION } from './eloCalibration';

it('the frozen cutover catalog is immutable, ordered, unique and internally consistent',()=>{
 const c=ELO_CALIBRATION;
 expect(c.version).toBe('hybrid-elo-preview-v1');
 const dates=c.catalog.map(([,at])=>Date.parse(at));
 expect(c.catalog).toHaveLength(256);
 expect(c.cutoff).toBe('2026-12-07T22:26:46.083Z');
 expect(c.catalog.slice(-2).map(([id])=>id)).toEqual([
  'bdb19211-7b3d-4938-bb63-0ef3a276e197',
  '5ff110a8-4039-4c85-907d-94e94c7bd5b8',
 ]);
 // The purged November game must continue to count toward frozen history.
 expect(c.modes.all.impacts['9ac2011f-23af-4815-84d2-d73066defc66']).toBeDefined();
 expect(new Set(c.catalog.map(([id])=>id)).size).toBe(c.catalog.length);
 expect(dates.every(Number.isFinite)).toBe(true);
 expect(dates).toEqual([...dates].sort((a,b)=>a-b));
 expect(Date.parse(c.cutoff)).toBe(dates.at(-1));
 for(const mode of ['all','solo','team'] as const) {
  const m=c.modes[mode];
  for(const [id,row] of Object.entries(m.rows)){
   expect(Number.isFinite(row.rating)).toBe(true);
   expect(Number.isFinite(row.peak)).toBe(true);
   expect(row.peak).toBeGreaterThanOrEqual(row.rating-1e-7);
   expect(row.history.every(([index,rating,present],i)=>
    index>=0&&index<c.catalog.length&&Number.isFinite(rating)&&[0,1].includes(present)&&
    (i===0||index>=row.history[i-1][0]))).toBe(true);
   const last=row.history.at(-1)?.[1]??1500;
   expect(last).toBeCloseTo(row.rating,4);
   expect(c.playerNames[id]).toBeTruthy();
  }
  for(const [gameId,impact] of Object.entries(m.impacts)){
   expect(c.catalog.some(([id])=>id===gameId)).toBe(true);
   expect(impact.changes.length).toBeGreaterThanOrEqual(2);
   expect(impact.changes.every(([id,side,before,after,expected])=>
    !!c.playerNames[id]&&['a','b'].includes(side)&&
    [before,after,expected].every(Number.isFinite)&&
    expected>=0&&expected<=1)).toBe(true);
  }
 }
 expect(Object.keys(c.modes.all.impacts).length).toBe(c.catalog.length);
});
