// @vitest-environment jsdom
import {act,fireEvent,render,screen,cleanup} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {MemoryRouter} from 'react-router-dom';
import {useState} from 'react';
import {NewGameDialog} from '../components/NewGameDialog';
import {StoreProvider} from '../lib/store';
import {STORAGE_KEY} from '../lib/storage';
import {PROFILE_KEY,selectProfile} from '../lib/profile';
import {GameHistory} from './GameHistory';
import {HomePersonal} from "../components/HomePersonal";
import {PlayerProfile} from "./PlayerProfile";

vi.mock('../lib/supabase',()=>({cloudConfigured:false}));
HTMLDialogElement.prototype.showModal=function(){this.open=true;};
HTMLDialogElement.prototype.close=function(){if(this.open){this.open=false;this.dispatchEvent(new Event('close'));}};
afterEach(()=>{cleanup();localStorage.clear();sessionStorage.clear();});
function Screen(){
  const [open,setOpen]=useState(true);
  return <>{open && <NewGameDialog onClose={()=>setOpen(false)}/>}<GameHistory/></>;
}
it('logs and reopens training as a single history row without adding a game',async()=>{
  localStorage.setItem(PROFILE_KEY,'ada');
  localStorage.setItem(STORAGE_KEY,JSON.stringify({games:[],rivalries:[],players:['ada','bea'].map(id=>({id,name:id,created_at:'2026-01-01'}))}));
  render(<MemoryRouter><StoreProvider><Screen/></StoreProvider></MemoryRouter>);
  const click=(name:string|RegExp)=>fireEvent.click(screen.getByRole('button',{name}));
  await screen.findByText('Training session');
  click('Training session');
  await screen.findByText('1 selected');
  click('bea');
  click('Start training');
  const entry=await screen.findByRole('textbox',{name:'Diary entry'});
  fireEvent.change(entry,{target:{value:'Practice clears'}});
  click('Pause');
  await screen.findByText('Resume');
  expect((entry as HTMLTextAreaElement).value).toBe('Practice clears');
  click('Add note');
  await screen.findByText('Practice clears');
  click('Close dialog');
  expect(screen.getByText('0 games · 1 training session')).toBeTruthy();
  click('1v1');
  expect(screen.queryByText('Paused')).toBeNull();
  click('Mine');
  expect(screen.queryByText('Paused')).toBeNull();
  click('Training');
  expect(screen.getByRole('button',{name:'Mine'}).getAttribute('aria-pressed')).toBe('true');
  click(/Training.*Paused/);
  await screen.findByText('Practice clears');
  click('Finish session');
  await screen.findByText('Done');
  click('Done');
  expect(screen.getAllByRole('button',{name:/Training.*ada, bea/})).toHaveLength(1);
  expect(screen.queryByText(/0W/)).toBeNull();
  click(/Training.*ada, bea/);
  await screen.findByText('Practice clears');
  expect(screen.queryByRole('textbox',{name:'Diary entry'})).toBeNull();
});

it('returns to an active session on Home and My profile only for participants, even before the first game',async()=>{
  const now=Date.parse('2027-01-02T18:00:00Z');
  const session={id:'s',players:['ada'],started_at:new Date(now-200000).toISOString(),ended_at:null,paused_at:null,paused_ms:0,note_count:1};
  localStorage.setItem(STORAGE_KEY,JSON.stringify({games:[],rivalries:[],players:['ada','bea'].map(id=>({id,name:id,created_at:'2026-01-01'})),
    training:[session],trainingNotes:{s:[{id:'n',body:'First drill',elapsed_ms:1000}]}}));
  selectProfile('ada');
  const home=<HomePersonal weekStart={now-86400000} now={now} eloRows={[]}/>;
  const page=(profile=false)=><MemoryRouter><StoreProvider>{profile?<PlayerProfile/>:home}</StoreProvider></MemoryRouter>;
  const {rerender}=render(page());
  const resume=()=>screen.getByRole('button',{name:/Resume training/});
  await screen.findByRole('button',{name:/Resume training/});
  act(()=>selectProfile('bea'));
  expect(screen.queryByText('Resume training')).toBeNull();
  act(()=>selectProfile('ada'));
  fireEvent.click(resume());
  await screen.findByText('First drill');
  fireEvent.click(screen.getByRole('button',{name:'Pause'}));
  await screen.findByText('Paused');
  fireEvent.click(screen.getByRole('button',{name:'Close dialog'}));
  rerender(page(true));
  expect(resume().textContent).toContain('Paused');
  fireEvent.click(resume());
  await screen.findByText('First drill');
  fireEvent.click(screen.getByRole('button',{name:'Finish session'}));
  await screen.findByText('Done');
  fireEvent.click(screen.getByRole('button',{name:'Done'}));
  expect(screen.queryByText('Resume training')).toBeNull();
  rerender(page());
  expect(screen.queryByText('Resume training')).toBeNull();
});

it('keeps a finished row visible while restricting notes by selected profile, including mid-dialog switches',async()=>{
  const session={id:'s',players:['ada'],started_at:'2026-12-19T17:00:00Z',ended_at:'2026-12-19T17:05:00Z',paused_at:null,paused_ms:0,note_count:1};
  localStorage.setItem(STORAGE_KEY,JSON.stringify({games:[],rivalries:[],players:['ada','bea'].map(id=>({id,name:id,created_at:'2026-01-01'})),
    training:[session],trainingNotes:{s:[{id:'n',body:'Private drill',elapsed_ms:1000}]}}));
  selectProfile('ada');
  render(<MemoryRouter><StoreProvider><GameHistory/></StoreProvider></MemoryRouter>);
  const row=await screen.findByRole('button',{name:/Training.*ada.*5:00/});
  fireEvent.click(row);
  await screen.findByText('Private drill');
  fireEvent.click(screen.getByRole('checkbox',{name:'Members only'}));
  await screen.findByRole('checkbox',{name:'Members only',checked:true});
  act(()=>selectProfile('bea'));
  expect(screen.queryByText('Private drill')).toBeNull();
  expect(screen.queryByRole('checkbox',{name:'Members only'})).toBeNull();
  expect(screen.getByText(/Only session members/)).toBeTruthy();
  expect(row.isConnected).toBe(true);
  act(()=>selectProfile('ada'));
  await screen.findByText('Private drill');
  fireEvent.click(screen.getByRole('checkbox',{name:'Members only'}));
  await screen.findByRole('checkbox',{name:'Members only',checked:false});
  act(()=>selectProfile('bea'));
  await screen.findByText('Private drill');
});
