// @vitest-environment jsdom
import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {ManageProfile} from './ManageProfile';
import {selectProfile,profileChoices} from '../lib/profile';
import {defaultAppearance} from '../lib/playerAppearance';
import type {Player} from '../lib/types';

const josh:Player={id:'j',name:'Josh',created_at:'',settings_revision:4,availability_revision:2};
const max:Player={id:'m',name:'Max',created_at:'',availability:{status:'out',reason:'Travel',returnDate:''}};
const emos:Player={id:'e',name:' eMoS ',created_at:''};
const store={players:[josh,max,emos],updateAvailability:vi.fn(),updatePlayer:vi.fn()};
vi.mock('../lib/store',()=>({useStore:()=>store}));
const open=()=>render(<MemoryRouter><ManageProfile/></MemoryRouter>);
const click=(name:string)=>fireEvent.click(screen.getByRole('button',{name}));
const change=(label:string,value:string)=>fireEvent.change(screen.getByLabelText(label),{target:{value}});
beforeEach(()=>{vi.resetAllMocks();selectProfile('j');});
afterEach(()=>{cleanup();selectProfile(null);});

it('shows only editable team fields, previews the jersey, and preserves the name and colors',async()=>{
 open();
 expect(screen.getByRole('link',{name:'My profile'}).getAttribute('href')).toBe('/profile');
 expect(screen.queryByLabelText('Name')).toBeNull();
 change('Team','New team');change('Abbreviation','ABC');
 expect(screen.getByRole('img',{name:'Josh: ABC jersey'})).toBeTruthy();
 click('Save changes');
 await screen.findByText('Profile saved.');
 expect(store.updatePlayer).toHaveBeenCalledWith(josh,{name:'Josh',appearance:{...defaultAppearance('Josh'),subtitle:'New team',letters:'ABC'}});
 expect(store.updateAvailability).not.toHaveBeenCalled();
});
it('only saves availability when setting a return date and clears it when available',async()=>{
 open();click('Out');change('Status note','Vacation');change('Start date','2099-12-11');change('Return date','2099-12-15');
 click('Save changes');
 await screen.findByText('Profile saved.');
 expect(store.updateAvailability).toHaveBeenCalledWith(josh,{status:'out',reason:'Vacation',startDate:'2099-12-11',returnDate:'2099-12-15'});
 act(()=>selectProfile('m'));
 expect(screen.getByDisplayValue('Travel')).toBeTruthy();
 click('Available');click('Save changes');
 await screen.findByText('Profile saved.');
 expect(store.updateAvailability).toHaveBeenLastCalledWith(max,null);
 expect(store.updatePlayer).not.toHaveBeenCalled();
});
it('discards drafts when changing player and excludes reserved identities by name or stored ID',()=>{
 open();change('Abbreviation','TEMP');click('Out');
 act(()=>selectProfile('m'));
 expect(screen.getByDisplayValue('RSLN')).toBeTruthy();
 expect(screen.getByRole('button',{name:'Save changes'}).hasAttribute('disabled')).toBe(true);
 expect(profileChoices([],store.players).map(p=>p.key)).toEqual(['j','m']);
 for(const id of ['e','EMOS',null]){
   act(()=>selectProfile(id));
   expect(screen.getByRole('button',{name:'Choose your player'})).toBeTruthy();
   expect(screen.queryByLabelText('Team')).toBeNull();
 }
});
it('validates both edits before saving and retains pending availability after a partial save',async()=>{
 open();click('Out');change('Abbreviation','  ');click('Save changes');
 await screen.findByRole('alert');
 expect(store.updateAvailability).not.toHaveBeenCalled();
 expect(store.updatePlayer).not.toHaveBeenCalled();
 store.updateAvailability.mockRejectedValueOnce(new Error('Refresh and try again.'));
 change('Abbreviation','TT');click('Save changes');
 await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('Team saved.'));
 click('Save changes');
 await screen.findByText('Profile saved.');
 expect(store.updatePlayer).toHaveBeenCalledTimes(1);
 expect(store.updateAvailability).toHaveBeenCalledTimes(2);
});
