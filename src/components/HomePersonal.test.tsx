// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { HomePersonal, personalResults } from './HomePersonal';
import { eloRatings, eloNumber } from '../lib/elo';
import { useElo } from '../lib/useElo';
import { OPEN_PROFILE_EVENT, selectProfile } from '../lib/profile';
import type { Game, Player, Rivalry } from '../lib/types';
const josh:Player={id:'j',name:'Josh',created_at:''}, brooks:Player={id:'b',name:'Brooks',created_at:''}, max:Player={id:'m',name:'Max',created_at:''};
const solo:Rivalry={id:'s',player_a:'Brooks',player_b:'Josh',created_at:'',members:{a:[brooks],b:[josh]}};
const team:Rivalry={id:'t',player_a:'Josh and Max',player_b:'Brooks',created_at:'',members:{a:[josh,max],b:[brooks]}};
const now=Date.parse('2026-11-17T20:00:00Z'), weekStart=Date.parse('2026-11-16T08:00:00Z');
function PersonalSummary() {
 const { rows } = useElo();
 return <HomePersonal weekStart={weekStart} now={now} eloRows={rows}/>;
}
function game(id:string,rivalry_id:string,a:number,b:number,ended_at='2026-11-17T19:00:00Z'):Game {
 return {id,rivalry_id,ended_at,started_at:ended_at,revision:1,goals:[...Array(a).fill('a'),...Array(b).fill('b')].map((actor_side,i)=>({id:String(i),actor_side,rung:'attacker',flags:[],elapsed_ms:i*1000,occurred_at:ended_at}))};
}
const state={rivalries:[solo,team],players:[josh,brooks,max],games:[] as Game[]};
vi.mock('../lib/store',()=>({useStore:()=>state}));
beforeEach(()=>{vi.useFakeTimers();vi.setSystemTime(now);localStorage.clear();selectProfile(null);state.games=[];});
afterEach(()=>{cleanup();selectProfile(null);vi.useRealTimers();vi.restoreAllMocks();});
it('offers the shared profile chooser when no valid player is selected',()=>{
 selectProfile('unknown-player');
 const open=vi.fn();window.addEventListener(OPEN_PROFILE_EVENT,open);
 render(<MemoryRouter><PersonalSummary/></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:'Choose your player'}));
 expect(open).toHaveBeenCalledOnce();window.removeEventListener(OPEN_PROFILE_EVENT,open);
});
it('shows the latest result from the viewer’s side and counts lead changes across ties',()=>{
 selectProfile('j');
 const latest=game('latest','s',2,4);
 // B equalizes with an A own goal, takes the lead, then wins after another tie.
 latest.goals[1].flags=['own_goal'];
 latest.goals[3].actor_side='a';
 state.games=[latest];
 render(<MemoryRouter><PersonalSummary/></MemoryRouter>);
 const card=()=>within(screen.getByRole('link',{name:/Your last game/}));
 expect(card().getByText('Win')).toBeTruthy();
 expect(card().getByText('Tied 2 times · 1 lead change')).toBeTruthy();
 expect(card().getByRole('img',{name:'Goal difference after each goal'})).toBeTruthy();
 act(()=>selectProfile('b'));
 expect(card().getByText('Loss')).toBeTruthy();
 expect(card().getByText('Tied 2 times · 1 lead change')).toBeTruthy();
});
it('separates weekly singles and team records and shows the latest score from the selected player’s side',()=>{
 selectProfile('JOSH');
 state.games=[game('solo','s',8,10),game('team','t',3,10,'2026-11-16T19:00:00Z'),game('older','t',10,8,'2026-11-10T19:00:00Z')];
 render(<MemoryRouter><PersonalSummary/></MemoryRouter>);
 expect(within(screen.getByText('Singles').parentElement!).getByText('1W–0L')).toBeTruthy();
 expect(within(within(screen.getByRole('region',{name:'Your week'})).getByText('Teams').parentElement!).getByText('0W–1L')).toBeTruthy();
 expect(screen.getByRole('link',{name:'Won 10–8 vs Brooks'}).getAttribute('href')).toBe('/game/solo');
 act(()=>selectProfile('b'));
 expect(screen.getByRole('heading',{name:'Brooks'})).toBeTruthy();
 expect(screen.getByRole('link',{name:'Lost 8–10 vs Josh'})).toBeTruthy();
});
it('excludes live, deleted, orphaned, future and other players’ games without treating draws as losses',()=>{
 const valid=game('draw','s',3,3);
 const games=[valid,{...game('live','s',3,2),ended_at:null},{...game('deleted','s',10,0),deleted_at:'2026-11-17'},game('future','s',10,0,'2026-11-18T19:00:00Z'),game('orphan','missing',10,0)];
 expect(personalResults(games,[solo,team],'j',now).map(r=>[r.game.id,r.result])).toEqual([['draw','D']]);
 expect(personalResults(games,[solo,team],'m',now)).toEqual([]);
 expect(personalResults(games,[{...solo,deleted_at:'2026-11-17'},team],'j',now)).toEqual([]);
 state.games=[valid];selectProfile('j');
 render(<MemoryRouter><PersonalSummary/></MemoryRouter>);
 expect(screen.getByLabelText('Weekly record').textContent).toContain('0W–0L');
 expect(screen.getByText('1 game · 1 draw')).toBeTruthy();
});
it('totals personal goals and playing time for this week, excluding own goals and older games',()=>{
 selectProfile('j');
 const singles=game('singles','s',2,3);
 singles.goals=singles.goals.map((g,i)=>({...g,elapsed_ms:(i+1)*60000}));
 const doubles=game('doubles','t',4,1);
 doubles.goals=doubles.goals.map((g,i)=>({...g,elapsed_ms:(i+1)*120000,
   rung:i===0?'goalie':'attacker',flags:i===2?['own_goal']:[],
   lineup:{a:{defense:'m',attack:'j'},b:{defense:'b',attack:'b'}}}));
 state.games=[singles,doubles,game('older','s',0,10,'2026-11-10T19:00:00Z')];
 render(<MemoryRouter><PersonalSummary/></MemoryRouter>);
 expect(within(screen.getByText('Goals').parentElement!).getByText('5')).toBeTruthy();
 expect(within(screen.getByText('Table time').parentElement!).getByText('15 min')).toBeTruthy();
});


it('includes historic split-team credit in career milestones instead of skipping it',()=>{
 selectProfile('j');
 // Josh gets all 99 solo goals and half of the 4 legacy team goals with no lineup.
 state.games=[game('solo-career','s',0,99),game('legacy-team','t',4,0,'2026-11-10T19:00:00Z')];
 render(<MemoryRouter><PersonalSummary/></MemoryRouter>);
 expect(screen.getByTitle('101 recorded career goals')).toBeTruthy();
 expect(screen.getByRole('link',{name:/99 goals to 200/})).toBeTruthy();
 expect(screen.getByRole('progressbar',{name:'Progress toward 200 career goals'}).getAttribute('aria-valuenow')).toBe('101');
});

it('orders the newest five first and moves the Latest tag when filtering',()=>{
 selectProfile('j');
 state.games=[1,5,2,4,3,6].map(n=>game(String(n),n%2?'s':'t',8,10,`2026-11-17T1${n}:00:00Z`));
 render(<MemoryRouter><PersonalSummary/></MemoryRouter>);
 const recent=within(screen.getByRole('region',{name:'Your recent games'}));
 const check=(ids:number[])=>{
   const links=recent.getAllByRole('link');
   expect(links.map(a=>a.getAttribute('href'))).toEqual(ids.map(id=>'/game/'+id));
   expect(recent.getByText('Latest').closest('a')).toBe(links[0]);
 };
 check([6,5,4,3,2]);
 fireEvent.click(recent.getByRole('button',{name:'1v1'}));
 check([5,3,1]);
 fireEvent.click(recent.getByRole('button',{name:'Teams'}));
 check([6,4,2]);
});

it('keeps the weekly breakdown visible and filters recent results by format',()=>{
 selectProfile('j');state.games=[game('win','s',8,10),game('loss','t',3,10),game('draw','s',3,3)];
 render(<MemoryRouter><PersonalSummary/></MemoryRouter>);
 expect(screen.getByLabelText('Weekly record').textContent).toContain('1W–1L');
 expect(screen.getByLabelText('Weekly record').textContent).toContain('3 games · 1 draw');
 const recent=within(screen.getByRole('region',{name:'Your recent games'}));
 expect(recent.getAllByRole('link')).toHaveLength(3);
 fireEvent.click(recent.getByRole('button',{name:'Teams'}));
 expect(recent.getByRole('link').getAttribute('href')).toBe('/game/loss');
 fireEvent.click(recent.getByRole('button',{name:'1v1'}));
 expect(recent.getAllByRole('link')).toHaveLength(2);
 expect(screen.getByLabelText('Weekly record').textContent).toContain('3 games');
});

it('resets both panels on profile changes and tracks the same opponents on both charts',()=>{
 selectProfile('b');
 state.games=[game('win','s',8,10),game('loss','t',3,10,'2026-11-16T19:00:00Z')];
 render(<MemoryRouter><PersonalSummary/></MemoryRouter>);
 const trends=within(screen.getByRole('region',{name:'Your recent trends'}));
 fireEvent.keyDown(trends.getByRole('slider',{name:/Scoring pace/}),{key:'ArrowLeft'});
 expect(trends.getAllByText('Josh & Max')).toHaveLength(2);
 fireEvent.click(screen.getByRole('button',{name:'Teams'}));
 for (const id of ['j','b','j','b']) {
   act(()=>selectProfile(id));
   expect(screen.getAllByRole('region',{name:'Your recent trends'})).toHaveLength(1);
   expect(screen.getAllByRole('region',{name:'Your recent games'})).toHaveLength(1);
   expect(screen.getByRole('button',{name:'All'}).getAttribute('aria-pressed')).toBe('true');
   expect(screen.getByRole('slider',{name:/Scoring pace/}).getAttribute('aria-valuenow')).toBe('2');
 }
});

it('shows signed changes for the selected game on both charts and clears them on exit',()=>{
 selectProfile('j');
 const first=game('first','s',10,8,'2026-11-16T19:00:00Z');
 const next=game('next','s',8,10);
 for(const g of [first,next])g.goals.at(-1)!.elapsed_ms=600000;
 state.games=[next,first];
 render(<MemoryRouter><PersonalSummary/></MemoryRouter>);
 const guide=within(screen.getByRole('region',{name:'Your recent trends'}));
 const pace=guide.getByRole('slider',{name:/Scoring pace/});
 const rating=guide.getByRole('slider',{name:/Elo/});
 fireEvent.keyDown(pace,{key:'ArrowRight'});
 expect(guide.getByText('+0.20')).toBeTruthy();
 expect(pace.getAttribute('aria-valuetext')).toContain('+0.20 goals per minute vs previous game');
 expect(rating.getAttribute('aria-valuetext')).toMatch(/\+\d+\.\d Elo this game/);
 fireEvent.keyDown(rating,{key:'ArrowLeft'});
 expect(guide.queryByText('+0.20')).toBeNull();
 expect(rating.getAttribute('aria-valuetext')).toMatch(/−\d+\.\d Elo this game/);
 fireEvent.keyDown(rating,{key:'Escape'});
 expect(rating.getAttribute('aria-valuetext')).not.toContain('this game');
});

it('uses all games for both Elo readings, even when recent results are filtered to 1v1',()=>{
 selectProfile('j');
 state.games=[game('team','t',3,10),game('solo','s',8,10,'2026-11-16T19:00:00Z')];
 render(<MemoryRouter><PersonalSummary/></MemoryRouter>);
 const rating=eloRatings(state.games,state.rivalries,state.players,'all',now).rows.find(r=>r.player.id==='j')!;
 const value=eloNumber(rating.rating);
 fireEvent.click(screen.getByRole('button',{name:'1v1'}));
 expect(screen.getByRole('link',{name:/Elo this week/}).textContent).toContain(value);
 expect(screen.getByRole('slider',{name:/Overall Elo/}).getAttribute('aria-valuetext')).toContain(value+' Elo');
});

it('shows weekly Elo movement for the selected player and links to the rankings',()=>{
 selectProfile('j');state.games=[game('win','s',8,10)];
 render(<MemoryRouter><PersonalSummary/></MemoryRouter>);
 const movement=screen.getByRole('link',{name:/Elo this week/});
 expect(movement.getAttribute('href')).toBe('/elo?mode=all');
 expect(movement.querySelector('strong')!.textContent).toMatch(/^\+/);
 act(()=>selectProfile('b'));
 expect(movement.querySelector('strong')!.textContent).toMatch(/^−/);
 act(()=>{vi.setSystemTime(new Date('2026-11-23T08:00:00Z'));vi.advanceTimersByTime(60000);});
 expect(movement.querySelector('strong')!.textContent).toBe('0.0');
});

it('does not invent an Elo change for a player without a completed 1v1',()=>{
 selectProfile('m');state.games=[game('team-only','t',10,8)];
 render(<MemoryRouter><PersonalSummary/></MemoryRouter>);
 expect(screen.getByRole('link',{name:/Elo this week/}).getAttribute('aria-label')).toContain('Play a 1v1 to join');
});
