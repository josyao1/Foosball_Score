import { expect, it } from 'vitest';
import { seedEntries } from './tournamentSeeding';
const players = (count: number) => Array.from({length:count}, (_,i)=>({id:String(i+1),name:`Player ${i+1}`,rating:2000-i*20,penalty:0}));
it.each([0,1,2,3,4,5,6,7,11,16])('keeps the first seed and Elo bands intact for %i players', count => {
  const original=players(count), result=seedEntries([...original].reverse(),'Elo',()=>0);
  expect(result).toHaveLength(count);
  expect(new Set(result.map(e=>e.id)).size).toBe(count);
  if(count) expect(result[0].id).toBe('1');
  expect(result.slice(1,5).map(e=>e.id).sort()).toEqual(original.slice(1,5).map(e=>e.id).sort());
  expect(result.slice(5).map(e=>e.id).sort()).toEqual(original.slice(5).map(e=>e.id).sort());
});
it('shuffles each band without mutating the source or crossing bands',()=>{
  const source=players(11), before=structuredClone(source);
  const result=seedEntries(source,'Elo',()=>0);
  expect(result.slice(1,5)).not.toEqual(source.slice(1,5));
  expect(result.slice(5)).not.toEqual(source.slice(5));
  expect(source).toEqual(before);
  expect(seedEntries(result,'Manual')).toEqual(result);
  expect(seedEntries(source,'Random',()=>0)[0].id).not.toBe('1');
});
it('resolves tied ratings consistently before shuffling',()=>{
  const source=players(3).map(p=>({...p,rating:1500}));
  expect(seedEntries(source.reverse(),'Elo',()=>0)[0].id).toBe('1');
});
