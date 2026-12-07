// @vitest-environment jsdom
import {it,expect,afterEach} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {GameComments} from './GameComments';
import {GameCommentsProvider} from '../lib/useGameComments';
import {createLocalCommentsRepository} from '../lib/commentsRepository';
import {selectProfile} from '../lib/profile';
import type {Game,Player,Rivalry} from '../lib/types';
HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
afterEach(cleanup);
it('posts literal text and exposes author actions without a login',async()=>{
 localStorage.clear();selectProfile('p');const game:Game={id:'g',rivalry_id:'r',revision:1,started_at:new Date().toISOString(),ended_at:null,goals:[]};
 const player:Player={id:'p',name:'josh',created_at:game.started_at},rivalry:Rivalry={id:'r',player_a:'josh',player_b:'brooks',created_at:game.started_at};
 const repo=createLocalCommentsRepository(localStorage,'mine',()=>({game,player,rivalry}));
 render(<MemoryRouter><GameCommentsProvider game={game} rivalry={rivalry} players={[player]} repository={repo}><GameComments/></GameCommentsProvider></MemoryRouter>);
 await waitFor(()=>expect(screen.getByRole('button',{name:'Send comment'}).hasAttribute('disabled')).toBe(true));
 fireEvent.change(screen.getByLabelText('Add a comment'),{target:{value:'<b>nice shot</b>'}});
 fireEvent.click(screen.getByRole('button',{name:'Send comment'}));
 await screen.findByText('<b>nice shot</b>');
 expect(screen.getByText('<b>nice shot</b>').querySelector('b')).toBeNull();
 expect(screen.getByRole('button',{name:'Edit comment'})).toBeTruthy();
 expect(screen.queryByLabelText('Password')).toBeNull();
});

it('does not overwrite a newer edit made while the author editor is open',async()=>{
 localStorage.clear();selectProfile('p');const game:Game={id:'editing',rivalry_id:'r',revision:1,started_at:new Date().toISOString(),ended_at:null,goals:[]};
 const player:Player={id:'p',name:'josh',created_at:game.started_at},rivalry:Rivalry={id:'r',player_a:'josh',player_b:'brooks',created_at:game.started_at};
 const repo=createLocalCommentsRepository(localStorage,'mine',()=>({game,player,rivalry}));
 const row=await repo.send({id:'open-editor',gameId:game.id,authorPlayerId:'p',body:'original',replyToId:null});
 const view=render(<MemoryRouter><GameCommentsProvider game={game} rivalry={rivalry} players={[player]} repository={repo}><GameComments/></GameCommentsProvider></MemoryRouter>);
 await screen.findByText('original');fireEvent.click(screen.getByRole('button',{name:'Edit comment'}));
 fireEvent.change(screen.getByLabelText('Edit comment text'),{target:{value:'stale draft'}});
 await repo.edit(row.id,1,'newer from another tab');await waitFor(()=>expect(screen.getByText(/Edited/)).toBeTruthy());
 fireEvent.click(screen.getByRole('button',{name:'Save'}));
 await screen.findByText('This comment changed. Refresh and try again.');
 expect((await repo.load(game.id)).items[0].body).toBe('newer from another tab');view.unmount();
});

it('sends a supplied image from the picker while preserving draft and supports removal',async()=>{
 localStorage.clear();selectProfile('p');const game:Game={id:'emoji-ui',rivalry_id:'r',revision:1,started_at:new Date().toISOString(),ended_at:null,goals:[]};
 const player:Player={id:'p',name:'josh',created_at:game.started_at},rivalry:Rivalry={id:'r',player_a:'josh',player_b:'brooks',created_at:game.started_at};
 const repo=createLocalCommentsRepository(localStorage,'mine',()=>({game,player,rivalry}));
 render(<MemoryRouter><GameCommentsProvider game={game} rivalry={rivalry} players={[player]} repository={repo}><GameComments/></GameCommentsProvider></MemoryRouter>);
 await screen.findByRole('button',{name:'Send :frank-good-boy:'});
 fireEvent.change(screen.getByLabelText('Add a comment'),{target:{value:'my draft'}});
 fireEvent.click(screen.getByRole('button',{name:'Send :frank-good-boy:'}));
 await screen.findByRole('img',{name:':frank-good-boy:'});
 expect((screen.getByLabelText('Add a comment') as HTMLTextAreaElement).value).toBe('my draft');
 expect(screen.queryByRole('button',{name:'Edit comment'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Delete comment'}));fireEvent.click(screen.getByRole('button',{name:'Remove'}));
 await screen.findByText('Comment removed');expect(screen.queryByRole('img',{name:':frank-good-boy:'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'More emojis'}));
 fireEvent.change(screen.getByLabelText('Find emoji'),{target:{value:'shell'}});
 expect(screen.getByRole('button',{name:'Send :max-shell:'})).toBeTruthy();
});
