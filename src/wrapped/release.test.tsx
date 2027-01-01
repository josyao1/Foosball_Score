// @vitest-environment jsdom
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Data } from '../lib/types';
import { beginReview } from './backlogPreview';

const load=vi.hoisted(()=>vi.fn<()=>Promise<Data>>());
vi.mock('../lib/supabase',()=>({cloudConfigured:true,createCloudRepository:()=>({load})}));

async function open(date:string,path='/wrapped.html?id=max'){
  vi.spyOn(Date,'now').mockReturnValue(Date.parse(date));
  history.replaceState(null,'',path);
  document.body.innerHTML='<div id="root"></div>';
  await act(async()=>{await import('./main');await vi.dynamicImportSettled();});
  expect(load).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('League password'),{target:{value:'dunk'}});
  await act(async()=>{
    fireEvent.click(screen.getByRole('button',{name:'Enter'}));
    await vi.dynamicImportSettled();
  });
}
afterEach(()=>{localStorage.clear();sessionStorage.clear();vi.unstubAllEnvs();vi.restoreAllMocks();load.mockReset();vi.resetModules();});

it('keeps direct bookmarks closed before the reset without loading the league',async()=>{
  await open('2027-01-01T07:59:59Z');
  expect(screen.getByText(/opens Jan 1, 2027/)).toBeTruthy();
  expect(load).not.toHaveBeenCalled();
});

it('replays the bookmarked player after the Home banner expires with one league read across chapters',async()=>{
  load.mockResolvedValue({
    rivalries:[{id:'duel',player_a:'max',player_b:'drew',created_at:''}],
    games:Array.from({length:10},(_,i)=>({
      id:String(i),revision:1,rivalry_id:'duel',started_at:'2026-12-31T09:00:00Z',ended_at:'2026-12-31T09:01:00Z',
      goals:Array.from({length:10},(_,j)=>({id:String(j),actor_side:i%2?'a':'b',rung:'middle',flags:[],elapsed_ms:1000*j,occurred_at:''})),
    })),
  });
  await open('2027-02-15T08:00:00Z','/wrapped.html?id=max&crown=d2');
  expect(location.search).toBe('?id=max');
  expect(screen.getByRole('link',{name:'Home'}).getAttribute('href')).toBe('/');
  expect(document.title).toMatch(/^max · Season 0 Wrapped/);
  const intro=screen.getByRole('main');
  expect(intro.textContent).toContain('max');
  expect(intro.querySelector('.player-jersey')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Next'}));
  expect(screen.queryByLabelText('Preview player')).toBeNull();
  expect(screen.getByRole('link',{name:'Home'}).getAttribute('href')).toBe('/');
  expect(screen.getByRole('link',{name:'Back to Home'}).getAttribute('href')).toBe('/');
  expect(screen.queryByRole('navigation',{name:'Season 0'})).toBeNull();
  expect(screen.queryByRole('button',{name:/crown|wrapped/i})).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Plot twist'}));
  expect(screen.queryByText(/See every handoff/)).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Signature'}));
  expect(screen.queryByRole('button',{name:'Next'})).toBeNull();
  expect(location.search).toBe('?id=max&chapter=5');
  expect(load).toHaveBeenCalledTimes(1);
});

it('keeps the league archive closed before Pacific midnight',async()=>{
  vi.stubEnv('DEV',false);
  await open('2027-01-01T07:59:59Z','/wrapped.html?league&from=stats');
  expect(screen.getByText(/League Wrapped opens Jan 1, 2027/)).toBeTruthy();
  expect(load).not.toHaveBeenCalled();
});

it('reopens the completed season from League stats without counting Season 1 games',async()=>{
  vi.stubEnv('DEV',false);
  load.mockResolvedValue({
    rivalries:[{id:'duel',player_a:'max',player_b:'drew',created_at:''}],
    games:['2027-01-01T07:59:59Z','2027-01-01T08:00:00Z'].map((ended_at,i)=>({
      id:String(i),revision:1,rivalry_id:'duel',started_at:'2027-01-01T07:50:00Z',ended_at,
      goals:Array.from({length:10},(_,j)=>({id:String(j),actor_side:'a',rung:'middle',flags:[],elapsed_ms:1000*j,occurred_at:''})),
    })),
  });
  await open('2027-02-15T08:00:00Z','/wrapped.html?league&from=stats');
  expect(screen.getByRole('main').querySelector('.goal-ball')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Next'}));
  expect(screen.queryByRole('button',{name:'Next'})).toBeNull();
  expect(screen.getByRole('heading',{name:'League Wrapped'})).toBeTruthy();
  expect(screen.getByText(/Through Dec 31, 2026/)).toBeTruthy();
  expect(screen.getByRole('heading',{name:/10 goals later/})).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Milestones'}));
  const wall=within(screen.getByRole('article'));
  expect(wall.queryAllByRole('button')).toHaveLength(0);
  for(const label of ['Goals','Game-winners']){
    const shot=wall.getByRole('link',{name:label+' #1 · max'});
    expect(shot.querySelector('.player-jersey')).toBeTruthy();
  }
  fireEvent.click(within(screen.getByRole('navigation',{name:'Chapters'})).getByRole('button',{name:'Credits'}));
  expect(screen.getByRole('link',{name:'League stats'}).getAttribute('href')).toBe('/league-stats');
  expect(load).toHaveBeenCalledTimes(1);
});

it('shows the three legacy milestone credits only on their own rows',async()=>{
  vi.stubEnv('DEV',false);
  const rivalry={id:'legacy',player_a:'andrew',player_b:'josh and brooks',created_at:''};
  const games:Data['games']=['4a56ecd7-e482-4966-89c6-0466d8f9610a','c63b778e-4343-48c7-bdad-5dde11f403c3','0645b14b-4809-448d-8608-27afe5cedb16'].map((id,i)=>({
    id,revision:1,rivalry_id:'legacy',started_at:'2026-12-01T07:45:00Z',ended_at:'2026-12-01T07:5'+i+':00Z',
    goals:[...(i?'aaaaaaaaabba':'baaaaaaaaaa')].map((side,j)=>({
      id:String(j),actor_side:side==='a'?'a':'b',rung:'middle',elapsed_ms:j*1000,occurred_at:'',
      flags:i===2&&j===9?['bank']:!i&&j===1?['own_goal']:[],
    })),
  }));
  games[0].goals[1].actor_side='b';
  load.mockResolvedValue({rivalries:[rivalry],games});
  await open('2027-02-15T08:00:00Z','/wrapped.html?league');
  fireEvent.click(screen.getByRole('button',{name:'Next'}));
  fireEvent.click(within(screen.getByRole('navigation',{name:'Chapters'})).getByRole('button',{name:'Milestones'}));
  const wall=within(screen.getByRole('article'));
  for(const [label,player] of [['Own goals','brooks'],['Match points saved','josh'],['Banks','josh']]){
    const mark=within(wall.getByRole('region',{name:label})).getByRole('link');
    expect(mark.lastElementChild?.textContent?.toLowerCase()).toBe(player);
    expect(mark.querySelectorAll('.player-jersey')).toHaveLength(1);
  }
  const goals=within(wall.getByRole('region',{name:'Goals'})).getByRole('link');
  expect(goals.lastElementChild?.textContent).toBe('Josh & Brooks');
  expect(goals.querySelectorAll('.player-jersey')).toHaveLength(2);
});

it('keeps a copied Backlog preview link closed outside the reviewing tab',async()=>{
  vi.stubEnv('DEV',false);
  await open('2026-12-20T08:00:00Z','/wrapped.html?from=backlog&id=max');
  expect(screen.getByText(/opens Jan 1/)).toBeTruthy();
  expect(load).not.toHaveBeenCalled();
});

it('offers a way back to the roster when a preview fails to load',async()=>{
  vi.stubEnv('DEV',false);
  beginReview();
  load.mockRejectedValue(new Error('Offline'));
  await open('2026-12-20T08:00:00Z','/wrapped.html?from=backlog&id=max');
  expect(screen.getByRole('link',{name:'Backlog'}).getAttribute('href')).toBe('/backlog?tab=wrapped');
  expect(screen.getByRole('button',{name:'Retry'})).toBeTruthy();
  expect(load).toHaveBeenCalledTimes(1);
});

it('returns to Backlog from a league without finished games',async()=>{
  vi.stubEnv('DEV',false);
  beginReview();
  load.mockResolvedValue({rivalries:[],games:[]});
  await open('2026-12-20T08:00:00Z','/wrapped.html?from=backlog&league');
  expect(screen.getByText(/No completed games yet/)).toBeTruthy();
  expect(screen.getByRole('link',{name:'Backlog'}).getAttribute('href')).toBe('/backlog?tab=wrapped');
});

it('lets Backlog review the league before launch and return to Wrapped',async()=>{
  vi.stubEnv('DEV',false);
  beginReview();
  load.mockResolvedValue({
    rivalries:[{id:'duel',player_a:'max',player_b:'drew',created_at:''}],
    games:[{id:'1',revision:1,rivalry_id:'duel',started_at:'2026-12-10T07:50:00Z',ended_at:'2026-12-10T08:00:00Z',
      goals:Array.from({length:10},(_,j)=>({id:String(j),actor_side:'a',rung:'middle',flags:[],elapsed_ms:1000*j,occurred_at:''}))}],
  });
  await open('2026-12-20T08:00:00Z','/wrapped.html?from=backlog&league');
  fireEvent.click(screen.getByRole('button',{name:'Next'}));
  expect(screen.getByRole('link',{name:'Backlog'}).getAttribute('href')).toBe('/backlog?tab=wrapped');
  expect(screen.getByRole('heading',{name:'League Wrapped'})).toBeTruthy();
  expect(load).toHaveBeenCalledTimes(1);
});

it('reviews different players in place with one read before release',async()=>{
  vi.stubEnv('DEV',false);
  beginReview();
  load.mockResolvedValue({
    rivalries:[{id:'duel',player_a:'max',player_b:'drew',created_at:''}],
    games:Array.from({length:10},(_,i)=>({
      id:String(i),revision:1,rivalry_id:'duel',started_at:'2026-12-10T09:00:00Z',ended_at:'2026-12-10T09:01:00Z',
      goals:Array.from({length:10},(_,j)=>({id:String(j),actor_side:i%2?'a':'b',rung:'middle',flags:[],elapsed_ms:1000*j,occurred_at:''})),
    })),
  });
  await open('2026-12-20T08:00:00Z','/wrapped.html?from=backlog&id=max');
  fireEvent.click(screen.getByRole('button',{name:'Next'}));
  expect(screen.getByRole('link',{name:'Backlog'}).getAttribute('href')).toBe('/backlog?tab=wrapped');
  expect((screen.getByLabelText('Preview player') as HTMLSelectElement).value).toBe('max');
  fireEvent.click(screen.getByRole('button',{name:'Signature'}));
  fireEvent.click(screen.getByRole('button',{name:'Next player'}));
  expect((screen.getByLabelText('Preview player') as HTMLSelectElement).value).toBe('drew');
  expect(location.search).toContain('id=drew');
  expect(location.search).toContain('chapter=5');
  expect(location.search).toContain('from=backlog');
  fireEvent.click(screen.getByRole('button',{name:'The Crown'}));
  expect(location.pathname).toBe('/wrapped.html');
  expect(load).toHaveBeenCalledTimes(1);
});
