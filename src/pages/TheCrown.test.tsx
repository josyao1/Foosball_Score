// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { CrownArt } from '../components/CrownArt';
import { PlayerAppearanceContext } from '../lib/PlayerAppearanceContext';
import { defaultAppearance } from '../lib/playerAppearance';
import { SEASON_ONE_START } from '../lib/seasonDates';
import TheCrown from './TheCrown';

const fixture = vi.hoisted(() => ({ winners: ['a','a','b','a'] }));
vi.mock('../lib/store', () => ({useStore: () => ({
  rivalries:[{id:'r',player_a:'josh',player_b:'chris'}],
  games:fixture.winners.map((side,i)=>({
    id:String(i),rivalry_id:'r',ended_at:new Date(i*60000).toISOString(),goals:[{actor_side:side,flags:[]}]
  })),
})}));

it('opens newest first, preserves first holds when reversed and expands the right games', async () => {
  const {container} = render(<MemoryRouter initialEntries={['/the-crown?crown=non-andrew']}><TheCrown/></MemoryRouter>);
  expect(screen.getByRole('button',{name:'Non-Andrew'}).getAttribute('aria-pressed')).toBe('true');
  expect(container.querySelector('.crown-inlay')?.getAttribute('fill')).toBe(defaultAppearance('josh').color);
  const rows = () => screen.getAllByRole('listitem');
  expect(rows()[0].querySelector('.peg')?.textContent).toBe('3');
  expect(within(rows()[0]).getByLabelText('Lost the crown').parentElement?.title).toBe('chris lost the crown');
  expect(within(rows()[2]).queryByLabelText('Lost the crown')).toBeNull();
  expect(within(rows()[0]).queryByText('First hold')).toBeNull();
  expect(screen.getAllByText('First hold')).toHaveLength(2);
  fireEvent.click(screen.getByRole('button',{name:'Show oldest first'}));
  expect(within(rows()[0]).queryByLabelText('Lost the crown')).toBeNull();
  expect(within(rows()[1]).getByLabelText('Lost the crown').parentElement?.title).toBe('josh lost the crown');
  expect(within(rows()[0]).getByText('First hold')).toBeTruthy();
  expect(container.querySelectorAll('.result-line')).toHaveLength(0);
  fireEvent.click(rows()[0].querySelector('summary')!);
  const links = await screen.findAllByRole('link');
  expect(links.map(a=>a.getAttribute('href'))).toEqual(['/game/0','/game/1']);
  fireEvent.click(screen.getByRole('button',{name:'D2'}));
  expect(screen.getByText('No qualifying games yet.')).toBeTruthy();
});

it('reveals seasons at midnight Pacific, preserving the selected board and opening holder', () => {
  vi.useFakeTimers().setSystemTime(SEASON_ONE_START - 1);
  const {container,unmount} = render(<MemoryRouter initialEntries={['/the-crown?crown=non-andrew']}><TheCrown/></MemoryRouter>);
  const page = within(container);
  try {
    expect(page.queryByLabelText('Season')).toBeNull();
    act(()=>{vi.advanceTimersByTime(1);});
    const menu = page.getByRole('combobox',{name:'Season'}) as HTMLSelectElement;
    expect(menu.value).toBe('all');
    fireEvent.change(menu,{target:{value:'1'}});
    expect(page.getByText(/From Season 0/)).toBeTruthy();
    expect(page.getByRole('heading',{name:'josh'})).toBeTruthy();
    expect(page.getByText('Awaiting the first challenge')).toBeTruthy();
    expect(page.queryByRole('listitem')).toBeNull();
    expect(page.getByRole('button',{name:'Non-Andrew'}).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(page.getByRole('button',{name:'League'}));
    expect(menu.value).toBe('1');
    fireEvent.change(menu,{target:{value:'0'}});
    expect(page.getByText('Final holder')).toBeTruthy();
    expect(page.getAllByRole('listitem')).toHaveLength(3);
    fireEvent.change(menu,{target:{value:'all'}});
    expect(page.getByText('Most defenses overall')).toBeTruthy();
  } finally {
    unmount();
    vi.useRealTimers();
  }
});

it('keeps long titles compact and links every defense in order', async () => {
  const original = fixture.winners;
  fixture.winners = Array(8).fill('a');
  try {
    const {container} = render(<MemoryRouter><TheCrown/></MemoryRouter>);
    const ticket = within(container.querySelector('details')!);
    fireEvent.click(container.querySelector('summary')!);
    const links = () => ticket.getAllByRole('link').map(a => a.getAttribute('href'));
    await ticket.findByText('Defenses 1–5 of 7');
    expect(links()).toEqual([0,1,2,3,4,5].map(i=>'/game/'+i));
    fireEvent.click(ticket.getByRole('button',{name:'Next defenses'}));
    expect(links()).toEqual(['/game/0','/game/6','/game/7']);
    expect(ticket.getByRole('button',{name:'Next defenses'}).hasAttribute('disabled')).toBe(true);
    fireEvent.click(ticket.getByRole('button',{name:'Previous defenses'}));
    expect(ticket.getByText('Defenses 1–5 of 7')).toBeTruthy();
  } finally {
    fixture.winners = original;
  }
});

it('holds the visible position when switching to a shorter board and releases it on scroll up',()=>{
  const {container,unmount}=render(<MemoryRouter><TheCrown/></MemoryRouter>);
  try {
    const page=container.querySelector<HTMLElement>('.crown-page')!;
    const scroll=vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
    const y=vi.spyOn(window,'scrollY','get').mockReturnValue(120);
    vi.spyOn(page,'getBoundingClientRect').mockReturnValue({top:-60} as DOMRect);
    fireEvent.click(within(page).getByRole('button',{name:'D2'}));
    expect(within(page).getByText('No qualifying games yet.')).toBeTruthy();
    expect(page.style.minHeight).toBe(window.innerHeight+60+'px');
    expect(scroll).not.toHaveBeenCalled();
    y.mockReturnValue(0);
    fireEvent.scroll(window);
    expect(page.style.minHeight).toBe('');
  } finally {
    unmount();
    vi.restoreAllMocks();
  }
});

it('follows the current holder’s jersey including saved kit changes on every board',()=>{
  const art=(holder:string,color:string)=><PlayerAppearanceContext.Provider value={[
    {id:'1',name:'josh',created_at:'',appearance:{...defaultAppearance('josh'),color}}
  ]}>
    {(['league','d1','d2','non-andrew'] as const).map(crown=><CrownArt key={crown} crown={crown} holder={holder}/>)}
  </PlayerAppearanceContext.Provider>;
  const {container,rerender}=render(art('josh','#112233'));
  const colors=()=>Array.from(container.querySelectorAll('.crown-inlay'),el=>el.getAttribute('fill'));
  expect(colors()).toEqual(Array(4).fill('#112233'));
  rerender(art('josh','#f01111'));
  expect(colors()).toEqual(Array(4).fill('#f01111'));
  rerender(art('chris','#f01111'));
  expect(colors()).toEqual(Array(4).fill(defaultAppearance('chris').color));
});
