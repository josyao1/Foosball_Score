// @vitest-environment jsdom
import { cleanup,fireEvent,render,screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach,expect,it,vi } from 'vitest';
import { EloWeeklyGames } from './EloWeeklyGames';
import type { EloGame } from '../lib/elo';
const impacts:EloGame[]=Array.from({length:3},(_,i)=>({game:{id:`g${i}`,rivalry_id:'r',revision:1,started_at:'2026-12-01',ended_at:'2026-12-02',goals:[]},rivalry:{id:'r',player_a:'Josh',player_b:'Brooks',created_at:''},marginMultiplier:1,changes:[{player:{id:'josh',name:'Josh',created_at:''},side:'a',before:1500,after:1530-i,delta:30-i,expected:.5}]}));
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();});
function open(reduced=false){
 vi.stubGlobal('matchMedia',()=>({matches:reduced}));
 const view=render(<MemoryRouter><EloWeeklyGames impacts={impacts} weekStart={0}/></MemoryRouter>);
 const list=screen.getByRole('list',{name:'Biggest rating swings'});
 Object.defineProperty(list,'clientWidth',{configurable:true,value:320});Object.defineProperty(list,'scrollWidth',{configurable:true,value:988});
 vi.spyOn(list,'getBoundingClientRect').mockReturnValue({left:0} as DOMRect);
 [...list.children].forEach((child,i)=>vi.spyOn(child,'getBoundingClientRect').mockImplementation(()=>({left:1+i*334-list.scrollLeft} as DOMRect)));
 const scrollTo=vi.fn((options:ScrollToOptions)=>{list.scrollLeft=Number(options.left);fireEvent.scroll(list);});
 Object.defineProperty(list,'scrollTo',{configurable:true,value:scrollTo});
 fireEvent(window,new Event('resize'));
 return {...view,list,scrollTo};
}
it('keeps phone position, arrows and range indicator in sync with scrolling',()=>{
 const {list,scrollTo}=open();expect(screen.getByRole('status').textContent).toBe('1 / 3');
 fireEvent.click(screen.getByRole('button',{name:'Next rating swing'}));expect(scrollTo).toHaveBeenLastCalledWith({left:334,behavior:'smooth'});
 expect(screen.getByRole('status').textContent).toBe('2 / 3');expect(screen.getByRole('slider',{name:'Rating swing position'}).getAttribute('aria-valuetext')).toBe('2 of 3');
 list.scrollLeft=668;fireEvent.scroll(list);expect(screen.getByRole('status').textContent).toBe('3 / 3');
 expect((screen.getByRole('button',{name:'Next rating swing'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.change(screen.getByRole('slider'),{target:{value:'0'}});expect(screen.getByRole('status').textContent).toBe('1 / 3');
});
it('supports keyboard navigation and reduced motion without intercepting card links',()=>{
 const {list,scrollTo}=open(true);fireEvent.keyDown(list,{key:'End'});expect(scrollTo).toHaveBeenLastCalledWith({left:668,behavior:'auto'});
 scrollTo.mockClear();fireEvent.keyDown(screen.getAllByRole('link')[0],{key:'ArrowRight'});expect(scrollTo).not.toHaveBeenCalled();
});
it('removes swipe controls on desktop and for a single or empty result',()=>{
 const {list,rerender}=open();Object.defineProperty(list,'clientWidth',{configurable:true,value:1000});fireEvent(window,new Event('resize'));
 expect(screen.queryByRole('slider')).toBeNull();expect(list.scrollLeft).toBe(0);
 rerender(<MemoryRouter><EloWeeklyGames impacts={impacts.slice(0,1)} weekStart={0}/></MemoryRouter>);expect(screen.queryByRole('slider')).toBeNull();
 rerender(<MemoryRouter><EloWeeklyGames impacts={[]} weekStart={0}/></MemoryRouter>);expect(screen.getByText('No rating-changing games this week.')).toBeTruthy();
});
