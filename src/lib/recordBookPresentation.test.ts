import {expect,it} from 'vitest';
import {recordHolderGroups,recordTieSummary} from './recordBookPresentation';
import type {BookCandidate,BookRecord} from './recordBook';
const josh={id:'j',name:'Josh',created_at:''},brooks={id:'b',name:'Brooks',created_at:''};
const entry=(key:string,players=[josh],label=players.map(p=>p.name).join(' & ')):BookCandidate=>({key,players,label,value:5,at:'2026-12-01',gameIds:[key]});
const record=(holders:BookCandidate[],id='comeback'):BookRecord=>({id,holders,featured:holders[0],candidates:holders,chapter:'matches',title:'Record',unit:'count',explanation:''});
it('counts players once and groups a repeated holder across games',()=>{
 const r=record([entry('one'),entry('two'),entry('three',[brooks])]);
 expect(recordTieSummary(r)).toBe('2 players · 3 performances');
 expect(recordHolderGroups(r).map(g=>g.performances.length)).toEqual([2,1]);
});
it('keeps different teammate rosters together as teams, not separate individual records',()=>{
 const r=record([entry('one',[josh,brooks]),entry('two',[brooks,josh]),entry('three',[josh])]);
 expect(recordHolderGroups(r).map(g=>g.performances.length)).toEqual([2,1]);
});
it('does not merge league periods with no players or claim they have player holders',()=>{
 const r=record([entry('week-one',[],'Week one'),entry('week-two',[],'Week two')],'weekGames');
 expect(recordTieSummary(r)).toBe('2 performances');
 expect(recordHolderGroups(r)).toHaveLength(2);
});
it('distinguishes participants from individual holders for whole-game records',()=>{
 const r=record([entry('one',[josh,brooks],'Josh vs Brooks')],'highest');
 expect(recordTieSummary(r)).toBe('2 players involved · 1 performance');
});
