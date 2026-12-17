// @vitest-environment jsdom
import {it,expect,afterEach} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {CommentsJump,GameComments} from './GameComments';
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
 render(<MemoryRouter><GameCommentsProvider game={game} rivalry={rivalry} players={[player]} repository={repo}><CommentsJump/><GameComments archive/></GameCommentsProvider></MemoryRouter>);
 expect(screen.queryByRole('link',{name:/Comments/})).toBeNull();
 expect(screen.getByRole('heading',{name:'Comments'})).toBeTruthy();
 await waitFor(()=>expect(screen.getByRole('button',{name:'Send comment'}).hasAttribute('disabled')).toBe(true));
 fireEvent.change(screen.getByLabelText('Add a comment'),{target:{value:'<b>nice shot</b>'}});
 fireEvent.click(screen.getByRole('button',{name:'Send comment'}));
 await screen.findByText('<b>nice shot</b>');
 expect(screen.getByRole('link',{name:'Comments 1'}).getAttribute('href')).toBe('#game-comments');
 expect(screen.getByText('<b>nice shot</b>').querySelector('b')).toBeNull();
 expect(screen.getByRole('button',{name:'Edit comment'})).toBeTruthy();
 expect(screen.queryByLabelText('Password')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Delete comment'}));
 fireEvent.click(screen.getByRole('button',{name:'Remove'}));
 await waitFor(()=>expect(screen.queryByRole('link',{name:/Comments/})).toBeNull());
 expect(screen.getByRole('heading',{name:'Comments'})).toBeTruthy();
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
 await screen.findByText('Be the first to comment.');expect(screen.queryByRole('article')).toBeNull();expect(screen.queryByRole('img',{name:':frank-good-boy:'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'More emojis'}));
 fireEvent.change(screen.getByLabelText('Find emoji'),{target:{value:'shell'}});
 expect(screen.getByRole('button',{name:'Send :max-shell:'})).toBeTruthy();
});

it('hides deleted parents and their quotes while keeping replies and drafts',async()=>{
 localStorage.clear();selectProfile('p');
 const game:Game={id:'thread',rivalry_id:'r',revision:1,started_at:new Date().toISOString(),ended_at:null,goals:[]};
 const player:Player={id:'p',name:'josh',created_at:game.started_at},rivalry:Rivalry={id:'r',player_a:'josh',player_b:'brooks',created_at:game.started_at};
 const repo=createLocalCommentsRepository(localStorage,'mine',()=>({game,player,rivalry}));
 const parent=await repo.send({id:'a',gameId:game.id,authorPlayerId:'p',body:'parent',replyToId:null});
 const other=createLocalCommentsRepository(localStorage,'other',()=>({game,player,rivalry}));
 await other.send({id:'b',gameId:game.id,authorPlayerId:'p',body:'surviving reply',replyToId:parent.id});
 const thread=<MemoryRouter><GameCommentsProvider game={game} rivalry={rivalry} players={[player]} repository={repo}><GameComments/></GameCommentsProvider></MemoryRouter>;
 const view=render(thread);
 await screen.findByText('surviving reply');
 fireEvent.click(screen.getAllByText('Reply')[0]);
 fireEvent.change(screen.getByLabelText('Add a comment'),{target:{value:'draft'}});
 await repo.remove(parent.id,parent.revision);
 await waitFor(()=>expect(screen.getAllByRole('article')).toHaveLength(1));
 expect(screen.queryByLabelText('Cancel reply')).toBeNull();
 expect(screen.getByDisplayValue('draft')).toBeTruthy();
 expect(screen.queryByText('Comment removed')).toBeNull();
 view.unmount();
 render(thread);
 await screen.findByText('surviving reply');
 expect(screen.getAllByRole('article')).toHaveLength(1);
 expect(screen.queryByText('Comment removed')).toBeNull();
 expect(screen.getByRole('heading',{name:/Comments 1/})).toBeTruthy();
});

it('blocks comments and emojis from a saved Emos identity without hiding the game',async()=>{
 localStorage.clear();selectProfile('old-id');
 const game:Game={id:'g',rivalry_id:'r',revision:1,started_at:new Date().toISOString(),ended_at:null,goals:[]};
 const player:Player={id:'old-id',name:' EMos ',created_at:game.started_at};
 const rivalry:Rivalry={id:'r',player_a:'emos',player_b:'brooks',created_at:game.started_at};
 const repo=createLocalCommentsRepository(localStorage,'mine',()=>({game,player,rivalry}));
 render(<MemoryRouter><GameCommentsProvider game={game} rivalry={rivalry} players={[player]} repository={repo}><GameComments/></GameCommentsProvider></MemoryRouter>);
 expect(screen.getByRole('button',{name:'Choose profile to comment'})).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Add a comment'),{target:{value:'hello'}});
 expect(screen.getByRole('button',{name:'Send comment'}).hasAttribute('disabled')).toBe(true);
 const input={id:'blocked',gameId:'g',authorPlayerId:player.id,body:'hello',replyToId:null};
 await expect(repo.send(input)).rejects.toThrow('Choose a profile');
 await expect(repo.send({...input,kind:'emoji',emojiId:'max-f'})).rejects.toThrow('Choose a profile');
 expect((await repo.load('g')).total).toBe(0);
 selectProfile(null);
});
