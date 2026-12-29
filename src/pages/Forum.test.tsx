// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Forum, DivisionBoard } from './Forum';
import { ForumComposer } from '../components/ForumComposer';
import { forumKey, forumParts, forumRepository } from '../lib/forum';
import { selectProfile } from '../lib/profile';
import { COMMENT_EMOJIS } from '../lib/commentEmojis';

const players = ['josh','brooks','Emos','lee','lee ann'].map((name,i)=>({name,id:'p'+i,created_at:'2026-01-01'}));
const games = [{id:'game',rivalry_id:'r',started_at:'2026-12-09T19:00:00Z',ended_at:'2026-12-09T19:01:00Z',goals:[
  {id:'opening',actor_side:'b',elapsed_ms:1000,rung:'middle',flags:[]},
  {id:'last',actor_side:'a',elapsed_ms:30000,rung:'defender',flags:['own_goal']}
]}];
const rivalries = [{id:'r',player_a:'josh',player_b:'brooks'}];
vi.mock('../lib/store',()=>({useStore:()=>({players,cloud:false,games,rivalries})}));
const rpc = vi.hoisted(()=>vi.fn());
vi.mock('../lib/supabase',()=>({leagueClient:()=>({rpc})}));
beforeEach(()=>installDialog());
const mount = ()=>render(<MemoryRouter><Forum/></MemoryRouter>);
const discussion=()=>within(screen.getByRole('dialog',{name:'Discussion'}));
const openThread = async()=>fireEvent.click(await screen.findByRole('button',{name:/^Open discussion/}));
const click = (name:string)=>fireEvent.click(screen.getByRole('button',{name}));
afterEach(()=>{
  cleanup();selectProfile(null);localStorage.clear();vi.restoreAllMocks();
});

it('inserts tags and emotes into drafts and preserves the discussion on reload',async()=>{
  selectProfile('josh');
  mount();
  await screen.findByText('Start the first discussion.');
  click('New post');
  const dialog = screen.getByRole('dialog',{name:'New post'});
  const field = within(dialog).getByLabelText('Start a discussion') as HTMLTextAreaElement;
  fireEvent.change(field,{target:{value:'Ready @br'}});
  click('brooks');
  click('Insert emote');
  expect(within(screen.getByRole('group',{name:'Emotes'})).getAllByRole('button')).toHaveLength(COMMENT_EMOJIS.length);
  click('happy drew');
  expect(field.value).toBe('Ready @brooks :happy-drew: ');
  expect(screen.queryByRole('article')).toBeNull();
  click('Post');
  await openThread();
  expect((await screen.findByRole('link',{name:'@brooks'})).getAttribute('href')).toBe('/players/p1');
  expect(screen.getByRole('img',{name:':happy-drew:'})).toBeTruthy();
  click('Reply to josh');
  fireEvent.change(screen.getByLabelText('Write a reply'),{target:{value:'Meet at noon'}});
  click('Reply');
  await discussion().findByText('Meet at noon');
  cleanup();
  selectProfile('brooks');
  mount();
  await openThread();
  const thread = await screen.findByRole('article');
  expect(within(thread).getByText('Meet at noon')).toBeTruthy();
  fireEvent.click(within(thread).getAllByRole('button',{name:'Reply to josh'})[1]);
  const reply = screen.getByLabelText('Write a reply') as HTMLTextAreaElement;
  expect(reply.value).toBe('@josh ');
  expect(reply.selectionStart).toBe(reply.value.length);
});

it('keeps mentions literal for unknown names, email addresses and reserved profiles',()=>{
  const body = 'a@lee @leet @Emos :unknown: @LEE ANN! @lee.';
  expect(forumParts(body,players)).toEqual(['a@lee @leet @Emos :unknown: ',{player:players[4]},'! ',{player:players[3]},'.']);
  selectProfile('Emos');
  mount();
  click('New post');
  click('Mention a player');
  expect(screen.queryByRole('button',{name:'Emos'})).toBeNull();
  expect(screen.getByRole('button',{name:'Choose profile'})).toBeTruthy();
});

it('bumps a discussion, keeps one chain in order, and rejects orphan replies',async()=>{
  const repo = forumRepository(false);
  const root = {threadId:null,body:'First',id:'one',authorId:'p0'};
  await repo.post(root);
  await repo.post({...root,id:'two'});
  for (const id of ['a','b','b']) await repo.post({...root,id,threadId:'one'});
  const [first] = await repo.load(1);
  expect(first.id).toBe('one');
  expect(first.replies.map(r=>r.id)).toEqual(['a','b']);
  await expect(repo.post({...root,threadId:'b',id:'bad'})).rejects.toThrow();
  await expect(repo.post({...root,body:' '.repeat(4)})).rejects.toThrow();
  await expect(repo.post({...root,body:'x'.repeat(5001)})).rejects.toThrow();
});

it('retains the body and reuses the same ID after an interrupted send',async()=>{
  const send=vi.fn().mockRejectedValueOnce(new Error('Offline')).mockResolvedValue(undefined);
  render(<ForumComposer author={players[0]} players={players} send={send}/>);
  const field=screen.getByLabelText('Start a discussion') as HTMLTextAreaElement;
  fireEvent.change(field,{target:{value:'Lunch?'}});
  click('Post');
  await screen.findByText('Offline');
  expect(field.value).toBe('Lunch?');
  click('Post');
  await waitFor(()=>expect(field.value).toBe(''));
  expect(send.mock.calls[0][0].id).toBe(send.mock.calls[1][0].id);
});

it('uses the shared forum RPCs with no game or preview data in cloud mode',async()=>{
  const repo=forumRepository(true);
  rpc.mockResolvedValueOnce({data:[]}).mockResolvedValueOnce({error:null});
  expect(await repo.load(16)).toEqual([]);
  await repo.post({id:'a',authorId:'p0',threadId:'t',body:' Hi! '});
  expect(rpc).toHaveBeenCalledWith('foos_forum_feed',{p_limit:16,p_topic:null,p_token:expect.any(String)});
  expect(rpc).toHaveBeenCalledWith('foos_post_forum',{p_token:expect.any(String),p_id:'a',p_author:'p0',p_thread:'t',p_body:'Hi!',p_details:{},p_revision:null});
  rpc.mockResolvedValueOnce({error:null});
  await repo.post({id:'b',authorId:'p0',threadId:null,title:'Goal review',body:'Notes',topic:'Film study',gameId:'g',goalId:'one'});
  expect(rpc).toHaveBeenLastCalledWith('foos_post_forum',expect.objectContaining({
    p_details:expect.objectContaining({topic:'Film study',title:'Goal review',gameId:'g',goalId:'one'})
  }));
  rpc.mockResolvedValueOnce({error:null});
  await repo.post({id:'a',authorId:'p0',threadId:'t',body:'Corrected',revision:1});
  expect(rpc).toHaveBeenLastCalledWith('foos_post_forum',expect.objectContaining({
    p_revision:1,p_author:'p0',p_id:'a',p_body:'Corrected',p_thread:'t'
  }));
  expect(localStorage.getItem(forumKey)).toBeNull();
});

it('publishes a long study with a marked goal, safe clip and filterable category',async()=>{
  selectProfile('josh');
  mount();
  await screen.findByText('Start the first discussion.');
  click('New post');
  click('Film study');
  const change=(label:string,value:string)=>fireEvent.change(screen.getByLabelText(label),{target:{value}});
  change('Post title','Defending the near side');
  change('Start a discussion','Watch the five-bar. '.repeat(35)+'End of notes.');
  click('Attach game');
  change('Find a game','brooks vs josh');
  fireEvent.click(screen.getByRole('button',{name:/josh 0–2 brooks/}));
  click('Next moment');
  expect(screen.getByText('Goal 1 · 0:01 · 0–1')).toBeTruthy();
  click('Video link');
  change('Video link','https://example.org/film?t=42');
  click('Post');
  await screen.findByText('Defending the near side');
  expect(screen.queryByText(/End of notes/)).toBeNull();
  await openThread();
  expect(screen.getByRole('link',{name:/Goal 1/}).getAttribute('href')).toBe('/game/game?goal=opening');
  expect(screen.getByRole('link',{name:/Watch clip/}).getAttribute('href')).toBe('https://example.org/film?t=42');
  expect(screen.getByText(/End of notes/)).toBeTruthy();
  click('Close dialog');
  click('Search forum');
  const search=screen.getByRole('searchbox');
  fireEvent.change(search,{target:{value:'Strategy'}});
  await screen.findByText('No matching threads.');
  fireEvent.change(search,{target:{value:'Film study'}});
  expect(await screen.findByRole('article')).toBeTruthy();
});

it('keeps short replies and rejects unsafe video links',async()=>{
  const repo=forumRepository(false);
  const idea={authorId:'p0',id:'1',threadId:null,body:'A quick tip'};
  await expect(repo.post({...idea,clip:'javascript:alert(1)'})).rejects.toThrow(/HTTPS/);
  await repo.post(idea);
  await expect(repo.post({...idea,id:'2',threadId:'1',body:'x'.repeat(501)})).rejects.toThrow();
});

it('edits a film post in place and keeps its replies, attachments and date',async()=>{
  const repo=forumRepository(false);
  await repo.post({id:'first',authorId:'p0',threadId:null,body:'Opening',title:'Breakdown',
    topic:'Film study',gameId:'game',goalId:'opening',clip:'https://example.org/clip'});
  await repo.post({id:'comment',authorId:'p1',threadId:'first',body:'Nice play'});
  const [before]=await repo.load(1);
  selectProfile('josh');
  mount();
  await openThread();
  await discussion().findByText('Opening');
  expect(screen.queryByRole('button',{name:'Edit reply'})).toBeNull();
  click('Edit post');
  expect((screen.getByLabelText('Post title') as HTMLInputElement).value).toBe('Breakdown');
  fireEvent.change(screen.getByLabelText('Edit post'),{target:{value:'Opening move @brooks'}});
  click('Save');
  await screen.findByText('· edited');
  expect(screen.getByRole('link',{name:'@brooks'})).toBeTruthy();
  const [after]=await repo.load(1);
  expect(after).toMatchObject({...before,body:'Opening move @brooks',revision:2});
  expect(after.editedAt).toBeTruthy();
  expect(discussion().getByText('Nice play')).toBeTruthy();
  click('Edit post');
  act(()=>selectProfile('brooks'));
  expect(screen.queryByLabelText('Edit post')).toBeNull();
  fireEvent.click(screen.getByLabelText('Reply options'));
  click('Edit reply');
  fireEvent.change(screen.getByLabelText('Edit reply'),{target:{value:'Not yet'}});
  click('Cancel');
  expect(discussion().getByText('Nice play')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Reply options'));
  click('Edit reply');
  fireEvent.change(screen.getByLabelText('Edit reply'),{target:{value:'Great play'}});
  click('Save');
  await discussion().findByText('Great play');
  cleanup();
  mount();
  await openThread();
  await discussion().findByText('Great play');
  expect(screen.getAllByText('· edited')).toHaveLength(2);
  act(()=>selectProfile(null));
  expect(screen.queryByRole('button',{name:/Edit/})).toBeNull();
});

it('blocks stale edits, missing messages and a different author without changing feed order',async()=>{
  const repo=forumRepository(false);
  const post={id:'post',authorId:'p0',threadId:null,body:'Original'};
  await repo.post(post);
  await repo.post({...post,id:'newer'});
  const edit={...post,revision:1,body:'Changed'};
  await expect(repo.post({...edit,authorId:'p1'})).rejects.toThrow(/author/);
  await expect(repo.post({...edit,id:'missing'})).rejects.toThrow();
  await repo.post(edit);
  await expect(repo.post({...edit,body:'Stale'})).rejects.toThrow(/changed/);
  expect((await repo.load(5)).map(p=>p.body)).toEqual(['Original','Changed']);
});

it('keeps unread posts until opened, separates replies and remembers each profile',async()=>{
  const repo=forumRepository(false);
  await repo.post({id:'one',authorId:'p1',threadId:null,body:'Try a bank shot'});
  await repo.post({id:'two',authorId:'p0',threadId:null,body:'My post'});
  selectProfile('josh');
  mount();
  expect((await screen.findByText('New posts')).closest('section')?.textContent).toContain('Try a bank shot');
  expect(screen.getByText('1 updated thread')).toBeTruthy();
  cleanup();
  mount();
  await screen.findByText('New posts');
  fireEvent.click(screen.getByRole('button',{name:/Open discussion · Try/}));
  await waitFor(()=>expect(screen.queryByText('New posts')).toBeNull());
  click('Close dialog');
  cleanup();
  await repo.post({id:'one',authorId:'p1',threadId:null,body:'Updated tip',revision:1});
  await repo.post({id:'reply',authorId:'p1',threadId:'two',body:'Nice'});
  mount();
  expect((await screen.findByText('1 new reply')).closest('article')?.textContent).toContain('My post');
  expect(screen.queryByText('New posts')).toBeNull();
  click('Mark all read');
  await screen.findByText('All caught up');
  act(()=>selectProfile('brooks'));
  expect((await screen.findByText('New posts')).closest('section')?.textContent).toContain('My post');
  act(()=>selectProfile('josh'));
  await screen.findByText('All caught up');
});

it('copies a stable URL, opens an older post in full with replies, and returns to the feed',async()=>{
  const repo=forumRepository(false);
  const post={id:'first',authorId:'p1',body:'Long analysis. '.repeat(30)+'Conclusion.',threadId:null};
  await repo.post(post);
  for (const id of ['a','b']) await repo.post({...post,id,body:'Reply '+id,threadId:'first'});
  const writeText=vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator',{clipboard:{writeText}});
  try {
    mount();
    await screen.findByRole('article');
    await openThread();
    click('Copy link');
    await screen.findByText('Copied');
    expect(writeText).toHaveBeenCalledWith(location.origin+'/forum?post=first');
    cleanup();
    for (let i=0;i<17;i++) await repo.post({...post,id:'other-'+i,body:'Other discussion'});
    render(<MemoryRouter initialEntries={['/forum?post=first']}><Forum/></MemoryRouter>);
    await screen.findByText(/Conclusion\./);
    expect(screen.getByText('Reply a')).toBeTruthy();
    expect(screen.getByText('Reply b')).toBeTruthy();
    expect(screen.getAllByRole('article')).toHaveLength(1);
    fireEvent.click(screen.getByRole('link',{name:'All posts'}));
    fireEvent.click(await screen.findByRole('button',{name:'Mark all read'}));
    await screen.findByText('Older discussions');
    expect(screen.getAllByRole('article')).toHaveLength(15);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('distinguishes a missing post from an empty forum and supports manual copying',async()=>{
  render(<MemoryRouter initialEntries={['/forum?post=missing']}><Forum/></MemoryRouter>);
  await screen.findByText('This post is unavailable.');
  cleanup();
  await forumRepository(false).post({id:'abc',authorId:'p0',body:'Posted',threadId:null});
  mount();
  await screen.findByText('Posted');
  await openThread();
  click('Copy link');
  const input=await screen.findByLabelText('Post link') as HTMLInputElement;
  expect(input.value).toBe(location.origin+'/forum?post=abc');
});

it('lets Josh edit other posts without taking ownership or changing reply permissions',async()=>{
  const repo=forumRepository(false);
  const post={id:'one',authorId:'p1',body:'Original',threadId:null};
  await repo.post(post);
  await repo.post({...post,id:'reply',body:'Reply text',threadId:'one'});
  selectProfile('lee');
  mount();
  await openThread();
  await discussion().findByText('Original');
  expect(screen.queryByRole('button',{name:/Edit/})).toBeNull();
  act(()=>selectProfile('josh'));
  expect(screen.queryByRole('button',{name:'Edit reply'})).toBeNull();
  click('Edit post');
  fireEvent.change(screen.getByLabelText('Edit post'),{target:{value:'Revised'}});
  click('Save');
  await discussion().findByText('Revised');
  expect((await repo.load(1))[0]).toMatchObject({authorId:'p1',revision:2,body:'Revised',replies:[{body:'Reply text'}]});
  click('Edit post');
  act(()=>selectProfile('lee'));
  expect(screen.queryByLabelText('Edit post')).toBeNull();
  act(()=>selectProfile('brooks'));
  expect(screen.getByRole('button',{name:'Edit post'})).toBeTruthy();
});

it('fetches only the linked thread in the cloud and sends the selected editor on revisions',async()=>{
  const id='12345678-1234-1234-1234-123456789abc';
  const repo=forumRepository(true);
  rpc.mockResolvedValueOnce({data:[{id,moderatorId:'p0',pinnedAt:null}]}).mockResolvedValueOnce({error:null});
  expect(await repo.load(1,undefined,id)).toEqual([{id,moderatorId:'p0',pinnedAt:null}]);
  expect(rpc).toHaveBeenLastCalledWith('foos_forum_thread',{p_id:id,p_token:expect.any(String)});
  await repo.post({id,authorId:'p0',revision:2,threadId:null,body:'Revised'});
  expect(rpc).toHaveBeenLastCalledWith('foos_post_forum',expect.objectContaining({p_author:'p0',p_revision:2,p_id:id}));
  expect(await repo.load(1,undefined,'not-a-uuid')).toEqual([]);
});

it('pins and unpins as Josh, with the same order for other readers and direct links',async()=>{
  const repo=forumRepository(false);
  const post={authorId:'p1',threadId:null};
  await repo.post({...post,id:'earlier',body:'House rules'});
  await repo.post({...post,id:'later',body:'New shots'});
  selectProfile('josh');
  mount();
  const rules=await screen.findByText('House rules');
  const card=rules.closest('article')!;
  fireEvent.click(within(card).getByRole('button',{name:/^Open discussion/}));
  click('Pin post');
  await screen.findByRole('button',{name:'Unpin post'});
  expect(discussion().getByText('House rules')).toBeTruthy();
  act(()=>selectProfile('brooks'));
  expect(discussion().getByText('Pinned')).toBeTruthy();
  click('Close dialog');
  expect(within(screen.getByRole('complementary')).getByText('House rules')).toBeTruthy();
  expect(screen.queryByRole('button',{name:/pin post/i})).toBeNull();
  cleanup();
  render(<MemoryRouter initialEntries={['/forum?post=earlier']}><Forum/></MemoryRouter>);
  await screen.findByText('Pinned');
  expect(screen.queryByText('New shots')).toBeNull();
  act(()=>selectProfile('josh'));
  click('Unpin post');
  await screen.findByRole('button',{name:'Pin post'});
  fireEvent.click(screen.getByRole('link',{name:'All posts'}));
  await screen.findByText('New shots');
  expect(screen.getAllByRole('article')[0].textContent).toContain('New shots');
  expect(screen.queryByText('New')).toBeNull();
});

it('ranks multiple pins before filtering and limiting, tolerates retries, and refuses other actors or replies',async()=>{
  const repo=forumRepository(false,'p0');
  const post={authorId:'p1',threadId:null,body:'Test'};
  await repo.post({...post,id:'a'});
  await repo.post({...post,id:'b',topic:'Strategy'});
  for(let i=0;i<20;i++) await repo.post({...post,id:'other'+i});
  await repo.post({...post,id:'reply',threadId:'other0'});
  await expect(repo.setPinned('reply','p0',true)).rejects.toThrow(/unavailable/);
  await expect(repo.setPinned('a','p1',true)).rejects.toThrow(/moderator/);
  await repo.setPinned('a','p0',true);
  await repo.setPinned('b','p0',true);
  await repo.setPinned('a','p0',true);
  expect((await repo.load(2)).map(t=>t.id)).toEqual(['b','a']);
  expect((await repo.load(1,'Discussion'))[0].id).toBe('a');
  await repo.setPinned('b','p0',false);
  expect((await repo.load(2)).map(t=>t.id)).toEqual(['a','other0']);
  rpc.mockResolvedValueOnce({error:null});
  await forumRepository(true).setPinned('a','p0',true);
  expect(rpc).toHaveBeenLastCalledWith('foos_set_forum_pin',{p_token:expect.any(String),p_actor:'p0',p_id:'a',p_pinned:true});
});

it('previews pins on localhost without altering the shared feed before migration',async()=>{
  const posts=[{id:'a',moderatorId:'p0'},{id:'b',moderatorId:'p0'}];
  rpc.mockResolvedValue({data:posts});
  const repo=forumRepository(true);
  await repo.load(2);
  await repo.setPinned('b','p0',true);
  expect((await repo.load(2))[0].id).toBe('b');
  await repo.setPinned('b','p0',false);
  expect((await repo.load(2))[0].id).toBe('a');
  expect(rpc.mock.calls.every(([name])=>name==='foos_forum_feed')).toBe(true);
});

function installDialog() {
  const {showModal,close}=HTMLDialogElement.prototype;
  HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new Event('close'));};
  return ()=>{ Object.assign(HTMLDialogElement.prototype,{showModal,close}); };
}

it('confirms removal, preserves replies and allows Josh to remove the last reply',async()=>{
  const restore=installDialog();
  try {
    const repo=forumRepository(false,'p0');
    await repo.post({id:'a',threadId:null,authorId:'p1',body:'Original',title:'A title',clip:'https://example.com'});
    await repo.post({id:'b',threadId:'a',authorId:'p3',body:'Still here'});
    await repo.setPinned('a','p0',true);
    selectProfile('brooks');
    mount();
    await openThread();
    await discussion().findByText('Original');
    expect(screen.queryByRole('button',{name:'Delete reply'})).toBeNull();
    click('Delete post');
    click('Cancel');
    expect(discussion().getByText('Original')).toBeTruthy();
    click('Delete post');
    act(()=>selectProfile('lee'));
    expect(screen.queryByRole('dialog',{name:'Delete post?'})).toBeNull();
    expect(screen.queryByRole('button',{name:'Delete post'})).toBeNull();
    act(()=>selectProfile('brooks'));
    click('Delete post');
    click('Delete');
    await discussion().findByText('Post deleted');
    expect(discussion().getByText('Still here')).toBeTruthy();
    expect(screen.queryByText('Original')).toBeNull();
    expect(screen.queryByText('Pinned')).toBeNull();
    expect(screen.queryByText('A title')).toBeNull();
    expect(screen.queryByRole('button',{name:/Reply to/})).toBeNull();
    act(()=>selectProfile('josh'));
    fireEvent.click(screen.getByLabelText('Reply options'));
    click('Delete reply');
    click('Delete');
    await screen.findByText('Start the first discussion.');
    expect(await repo.load(1,undefined,'a')).toEqual([]);
  } finally { restore(); }
});

it('refuses stale deletes and protects posts and replies from other profiles',async()=>{
  const repo=forumRepository(false,'p0');
  const root={id:'a',threadId:null,authorId:'p1',body:'Original'};
  await repo.post(root);
  await repo.post({...root,body:'Changed',revision:1});
  await repo.post({id:'b',threadId:'a',authorId:'p3',body:'Reply'});
  await expect(repo.remove('a','p3',2)).rejects.toThrow(/author/);
  await expect(repo.remove('b','p1',1)).rejects.toThrow(/author/);
  await expect(repo.remove('a','p0',1)).rejects.toThrow(/changed/);
  await repo.remove('b','p3',1);
  expect((await repo.load(1))[0]).toMatchObject({body:'Changed',replies:[]});
  await repo.remove('a','p0',2);
  await repo.remove('a','p0',2);
  expect(await repo.load(1)).toEqual([]);
});

it('submits the selected actor, browser token and confirmed revision on shared deletes',async()=>{
  const repo=forumRepository(true);
  rpc.mockResolvedValueOnce({error:{code:'P0001',message:'This message changed.'}});
  await expect(repo.remove('a','p0',3)).rejects.toThrow(/changed/);
  expect(rpc).toHaveBeenLastCalledWith('foos_delete_forum',{p_actor:'p0',p_token:expect.any(String),p_revision:3,p_id:'a'});
});

it('opens compact summaries in place, including the whole chain, attachments and reply controls',async()=>{
  const repo=forumRepository(false);
  await repo.post({id:'first',authorId:'p1',threadId:null,title:'Study',body:'Watch @josh',gameId:'game'});
  await repo.post({id:'a',authorId:'p0',threadId:'first',body:'Great pass'});
  await repo.post({id:'b',authorId:'p1',threadId:'first',body:'Thanks'});
  selectProfile('josh');
  mount();
  await screen.findByRole('button',{name:/^Open discussion · Study/});
  expect(screen.queryByText('Great pass')).toBeNull();
  expect(screen.queryByRole('link',{name:/Replay game/})).toBeNull();
  click('Open discussion · Study · 2 replies');
  expect(screen.getByText('Great pass')).toBeTruthy();
  expect(discussion().getByText('Thanks')).toBeTruthy();
  expect(screen.getByRole('link',{name:'@josh'})).toBeTruthy();
  expect(screen.getByRole('link',{name:/Replay game/})).toBeTruthy();
  fireEvent.click(screen.getAllByLabelText('Reply options')[0]);
  click('Edit reply');
  expect((screen.getByLabelText('Edit reply') as HTMLTextAreaElement).value).toBe('Great pass');
  click('Cancel');
  click('Close dialog');
  expect(screen.queryByText('Great pass')).toBeNull();
  expect(screen.getByText('Thanks')).toBeTruthy();
});

it('formats a selection, keeps tags and emotes, and edits the saved formatting',async()=>{
  selectProfile('josh');
  mount();
  click('New post');
  const field = screen.getByLabelText('Start a discussion') as HTMLTextAreaElement;
  const body='Watch @brooks :happy-drew:';
  fireEvent.change(field,{target:{value:body}});
  field.setSelectionRange(0,body.length);
  click('Bold');
  expect(field.value).toBe('**'+body+'**');
  expect(field.selectionStart).toBe(2);
  fireEvent.keyDown(field,{key:'i',metaKey:true});
  expect(field.value).toBe('***'+body+'***');
  click('Underline');
  click('Post');
  const preview = await screen.findByRole('article');
  await waitFor(()=>expect(preview.querySelector('.fr-title strong em u')?.textContent).toContain('@brooks'));
  await openThread();
  expect((await screen.findByRole('link',{name:'@brooks'})).closest('strong em u')).toBeTruthy();
  expect(screen.getByRole('img',{name:':happy-drew:'}).closest('u')).toBeTruthy();
  click('Edit post');
  const edit = screen.getByLabelText('Edit post') as HTMLTextAreaElement;
  expect(edit.value).toBe('***++'+body+'++***');
  edit.setSelectionRange(5,5+body.length);
  fireEvent.keyDown(edit,{key:'u',ctrlKey:true});
  expect(edit.value).toBe('***'+body+'***');
  click('Save');
  await screen.findByText('· edited');
  expect(discussion().getByRole('article').querySelector('u')).toBeNull();
});

it('places the caret inside a new style and formats replies without interpreting HTML',async()=>{
  selectProfile('josh');
  await forumRepository(false).post({id:'one',authorId:'p0',body:'Look',threadId:null});
  mount();
  await openThread();
  click('Reply to josh');
  const field = screen.getByLabelText('Write a reply') as HTMLTextAreaElement;
  click('Underline');
  expect(field.value).toBe('++++');
  expect(field.selectionStart).toBe(2);
  click('Underline');
  expect(field.value).toBe('');
  fireEvent.change(field,{target:{value:'++<script>safe</script>++ *nice* **unclosed'}});
  click('Reply');
  expect((await discussion().findByText('<script>safe</script>')).tagName).toBe('U');
  expect(discussion().getByText('nice').tagName).toBe('EM');
  expect(screen.getByRole('article').textContent).toContain('**unclosed');
});

it('closes formatting in a clipped preview when the closing marker falls outside it',async()=>{
  await forumRepository(false).post({id:'one',authorId:'p0',body:'**'+ 'a'.repeat(400)+'**',threadId:null});
  mount();
  const card=await screen.findByRole('article');
  expect(card.querySelector('.fr-title strong')?.textContent).toBe('a'.repeat(298));
});

it('toggles styles independently and keeps selected spaces outside the marks',()=>{
  render(<ForumComposer author={players[0]} players={players} send={vi.fn()}/>);
  const field=screen.getByLabelText('Start a discussion') as HTMLTextAreaElement;
  fireEvent.change(field,{target:{value:' a pass '}});
  field.select();
  click('Bold');
  click('Italic');
  click('Underline');
  click('Bold');
  expect(field.value).toBe(' *++a pass++* ');
  click('Underline');
  click('Italic');
  expect(field.value).toBe(' a pass ');
});

it('reuses an unchanged feed and hydrates open discussions without losing the closed count',async()=>{
 const repo=forumRepository(true);
 const root={id:'root',replies:[],replyCount:1,body:'excerpt'};
 rpc.mockReset().mockResolvedValueOnce({data:{version:'one',threads:[root]}})
   .mockResolvedValueOnce({data:{version:'one',unchanged:true}})
   .mockResolvedValueOnce({data:{version:'two',threads:[{id:'root',body:'full',replies:[{id:'reply'}]}]}});
 const page=await repo.load(16,undefined,undefined,[]);
 expect(await repo.load(16,undefined,undefined,[])).toBe(page);
 expect(rpc.mock.calls[1][1].p_version).toBe('one');
 expect((await repo.load(16,undefined,undefined,['root']))[0].replies).toHaveLength(1);
 expect(rpc.mock.calls[2][1]).toMatchObject({p_version:null,p_open:['root']});
});

it('reacts from the feed and removes only the selected player’s reaction',async()=>{
  const repo=forumRepository(false);
  await repo.post({id:'p',authorId:'p0',threadId:null,body:'What a game'});
  selectProfile('josh');
  mount();
  await screen.findByRole('article');
  click('React to post');
  const picker=screen.getByRole('dialog',{name:'React to post'});
  expect(within(picker).getAllByRole('button',{name:/React with/})).toHaveLength(7+COMMENT_EMOJIS.length);
  click('React with happy drew');
  await screen.findByRole('button',{name:'Remove reaction happy drew · josh'});
  expect(screen.getByRole('button',{name:/Open discussion/})).toBeTruthy();
  act(()=>selectProfile('brooks'));
  click('React with happy drew · josh');
  await screen.findByRole('button',{name:'Remove reaction happy drew · josh, brooks'});
  click('Remove reaction happy drew · josh, brooks');
  await screen.findByRole('button',{name:'React with happy drew · josh'});
  expect((await repo.load(1))[0].reactions).toEqual({'happy-drew':['p0']});
});

it('sends explicit reaction state, rejects unattached emoji and keeps moderation separate',async()=>{
  rpc.mockReset().mockResolvedValue({error:null});
  const repo=forumRepository(true);
  await repo.react('post','actor','🔥',true);
  expect(rpc).toHaveBeenCalledWith('foos_react_to_post',expect.objectContaining({
    p_post:'post',p_actor:'actor',p_emoji:'🔥',p_active:true
  }));
  await expect(repo.react('post','actor','invalid',false)).rejects.toThrow();
  expect(rpc).toHaveBeenCalledTimes(1);
});

it('reorders the whole pin set as moderator without changing post history',async()=>{
  const repo=forumRepository(false,'p0');
  for(const id of ['a','b','c']){
    await repo.post({id,authorId:'p1',body:id,threadId:null});
    await repo.setPinned(id,'p0',true);
  }
  const before=['c','b','a'],after=['b','a','c'];
  const original=await repo.load(3);
  await expect(repo.reorderPins('p1',before,after)).rejects.toThrow(/moderator/);
  await expect(repo.reorderPins('p0',before,['a','a','b'])).rejects.toThrow(/Pins changed/);
  await repo.reorderPins('p0',before,after);
  await repo.reorderPins('p0',before,after);
  await expect(repo.reorderPins('p0',before,['a','c','b'])).rejects.toThrow(/Pins changed/);
  expect(await repo.load(3)).toEqual(after.map((id,i)=>({...original.find(t=>t.id===id),pinnedAt:original[i].pinnedAt})));
  rpc.mockResolvedValueOnce({error:null});
  await forumRepository(true).reorderPins('p0',before,after);
  expect(rpc).toHaveBeenLastCalledWith('foos_reorder_forum_pins',{p_token:expect.any(String),p_actor:'p0',p_before:before,p_after:after});
});

it('keeps division proposals in a shared board, with the same thread in Forum',async()=>{
  selectProfile('josh');
  await forumRepository(false).post({id:'other',threadId:null,body:'Off topic',authorId:'p1'});
  const board=()=>render(<MemoryRouter><DivisionBoard/></MemoryRouter>);
  board();
  await screen.findByText('Start the discussion on promotion and relegation.');
  expect(screen.getByRole('heading',{name:'Division rework ideas'})).toBeTruthy();
  click('New post');
  fireEvent.change(screen.getByLabelText('Start a discussion'),{target:{value:'Try a playoff every season'}});
  click('Post');
  await openThread();
  await discussion().findByText('Try a playoff every season');
  cleanup();
  board();
  await screen.findByText('Try a playoff every season');
  expect(screen.queryByText('Off topic')).toBeNull();
  expect(screen.queryByText('Start the discussion on promotion and relegation.')).toBeNull();
  cleanup();
  mount();
  await screen.findByText('Off topic');
  expect(screen.getByText('Try a playoff every season')).toBeTruthy();
});
