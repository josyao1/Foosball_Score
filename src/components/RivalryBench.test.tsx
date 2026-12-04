// @vitest-environment jsdom
import {useState} from 'react';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,expect,it} from 'vitest';
import {RivalryBench,type RivalryRosters,type RivalryFormat} from './RivalryBench';
const players=['Ada','Bea','Cy','Dee','Eli','Emos'].map(name=>({id:name,name,created_at:''}));
afterEach(cleanup);
function Harness({format}:{format:RivalryFormat}){const [rosters,setRosters]=useState<RivalryRosters>({Black:[],White:[]});return <><RivalryBench format={format} players={players} rosters={rosters} onChange={setRosters} busy={false}/><output>{JSON.stringify(rosters)}</output></>;}
const pick=(name:string)=>fireEvent.click(screen.getByRole('button',{name:`Select ${name}`}));
it.each([
 ['1v1',['Ada','Bea'],{Black:['Ada'],White:['Bea']}],
 ['1v2',['Ada','Bea','Cy'],{Black:['Ada'],White:['Bea','Cy']}],
 ['2v2',['Ada','Bea','Cy','Dee'],{Black:['Ada','Bea'],White:['Cy','Dee']}],
] as [RivalryFormat,string[],RivalryRosters][])('fills %s in click order and stops at its capacity',(format,names,expected)=>{
 render(<Harness format={format}/>);names.forEach(pick);
 expect(screen.getByRole('status').textContent).toBe(JSON.stringify(expected));
 expect((screen.getByRole('button',{name:'Select Eli'}) as HTMLButtonElement).disabled).toBe(true);
});
it('fills a removed player’s vacancy without moving anyone onto the opposing side',()=>{
 render(<Harness format="2v2"/>);['Ada','Bea','Cy','Dee'].forEach(pick);
 fireEvent.click(screen.getByRole('button',{name:'Remove Ada from Black'}));pick('Eli');
 expect(screen.getByRole('status').textContent).toBe('{"Black":["Bea","Eli"],"White":["Cy","Dee"]}');
 pick('Cy');pick('Ada');
 expect(screen.getByRole('status').textContent).toBe('{"Black":["Bea","Eli"],"White":["Dee","Ada"]}');
});
it('keeps Emos in a collapsed More row',()=>{
 const {container}=render(<Harness format="1v1"/>);
 const more=container.querySelector('details')!;
 expect(more.open).toBe(false);expect(more.querySelector('summary')?.textContent).toBe('More');
 expect(more.querySelector('[aria-label="Select Emos"]')).toBeTruthy();
 expect(container.querySelector('[aria-label="Player jerseys"] [aria-label="Select Emos"]')).toBeNull();
});
