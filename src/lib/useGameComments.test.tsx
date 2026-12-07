// @vitest-environment jsdom
import {it,expect,vi} from 'vitest';
import {render,screen,fireEvent,waitFor} from '@testing-library/react';
import {GameCommentsProvider,useGameComments} from './useGameComments';
import {createLocalCommentsRepository} from './commentsRepository';
import type {Game,Player,Rivalry} from './types';
it('shares a thread, retains it on finish, and handles own edits through independent state',async()=>{
 localStorage.clear();const game:Game={id:'g',rivalry_id:'r',revision:1,started_at:new Date().toISOString(),ended_at:null,goals:[]};
 const player:Player={id:'p',name:'josh',created_at:game.started_at},rivalry:Rivalry={id:'r',player_a:'josh',player_b:'brooks',created_at:game.started_at};
 const repo=createLocalCommentsRepository(localStorage,'mine',()=>({game,player,rivalry}));
 function View(){const c=useGameComments();return <><button onClick={()=>void c.send('p')}>Send</button><input aria-label="draft" value={c.draft} onChange={e=>c.setDraft(e.target.value)}/><span>{c.rows.map(r=>r.body).join(',')}</span><span data-testid="total">{c.total}</span></>;}
 const view=render(<GameCommentsProvider game={game} rivalry={rivalry} players={[player]} repository={repo}><View/></GameCommentsProvider>);
 await waitFor(()=>expect(screen.getByTestId('total').textContent).toBe('0'));
 fireEvent.change(screen.getByLabelText('draft'),{target:{value:'great shot'}});fireEvent.click(screen.getByText('Send'));
 await screen.findByText('great shot');expect(screen.getByTestId('total').textContent).toBe('1');
 view.rerender(<GameCommentsProvider game={{...game,ended_at:new Date().toISOString()}} rivalry={rivalry} players={[player]} repository={repo}><View/></GameCommentsProvider>);
 expect(screen.getByText('great shot')).toBeTruthy();expect(game.revision).toBe(1);view.unmount();vi.restoreAllMocks();
});

it('retries the original author and message ID after a lost acknowledgement',async()=>{
 localStorage.clear();
 const game:Game={id:'retry-game',rivalry_id:'r',revision:1,started_at:new Date().toISOString(),ended_at:null,goals:[]};
 const player:Player={id:'p',name:'josh',created_at:game.started_at},rivalry:Rivalry={id:'r',player_a:'josh',player_b:'brooks',created_at:game.started_at};
 const repo=createLocalCommentsRepository(localStorage,'mine',()=>({game,player,rivalry}));
 const actualSend=repo.send;let attempts=0;const sent:any[]=[];
 repo.send=async input=>{sent.push({...input});const saved=await actualSend(input);if(++attempts===1)throw new Error('Connection lost');return saved;};
 function View(){const c=useGameComments();return <><input aria-label="retry draft" value={c.draft} onChange={e=>c.setDraft(e.target.value)}/><button onClick={()=>void c.send(attempts?'someone-else':'p')}>Try</button><span data-testid="retry-state">{c.pending?'pending':'clear'}</span><span>{c.error}</span></>;}
 const view=render(<GameCommentsProvider game={game} rivalry={rivalry} players={[player]} repository={repo}><View/></GameCommentsProvider>);
 fireEvent.change(screen.getByLabelText('retry draft'),{target:{value:'hello'}});fireEvent.click(screen.getByText('Try'));
 await screen.findByText('Connection lost');expect(screen.getByTestId('retry-state').textContent).toBe('pending');
 fireEvent.click(screen.getByText('Try'));await waitFor(()=>expect(screen.getByTestId('retry-state').textContent).toBe('clear'));
 expect(sent).toHaveLength(2);expect(sent[1]).toEqual(sent[0]);expect((await repo.load(game.id)).items).toHaveLength(1);view.unmount();
});

it('repairs missed edits and deletes on focus without resurrecting older revisions',async()=>{
 localStorage.clear();
 const game:Game={id:'repair-game',rivalry_id:'r',revision:1,started_at:new Date().toISOString(),ended_at:null,goals:[]};
 const player:Player={id:'p',name:'josh',created_at:game.started_at},rivalry:Rivalry={id:'r',player_a:'josh',player_b:'brooks',created_at:game.started_at};
 const repo=createLocalCommentsRepository(localStorage,'other',()=>({game,player,rivalry}));
 const first=await repo.send({id:'first',gameId:game.id,authorPlayerId:'p',body:'initial',replyToId:null});
 repo.subscribe=()=>()=>{};
 function View(){const c=useGameComments();return <div>{c.rows.map(r=><span key={r.id}>{r.body??'removed'}</span>)}</div>;}
 const view=render(<GameCommentsProvider game={game} rivalry={rivalry} players={[player]} repository={repo}><View/></GameCommentsProvider>);
 await screen.findByText('initial');await repo.edit(first.id,1,'edited while offline');
 fireEvent.focus(window);await screen.findByText('edited while offline');await repo.remove(first.id,2);
 fireEvent.focus(window);await screen.findByText('removed');expect(screen.queryByText('initial')).toBeNull();view.unmount();
});

it('refreshes off-page reply references after replacing the latest snapshot',async()=>{
 localStorage.clear();
 const game:Game={id:'refs',rivalry_id:'r',revision:1,started_at:new Date().toISOString(),ended_at:null,goals:[]};
 const player:Player={id:'p',name:'josh',created_at:game.started_at},rivalry:Rivalry={id:'r',player_a:'josh',player_b:'brooks',created_at:game.started_at};
 const repo=createLocalCommentsRepository(localStorage,'parent-owner',()=>({game,player,rivalry}));
 const parent=await repo.send({id:'parent',gameId:game.id,authorPlayerId:'p',body:'private quote',replyToId:null});
 for(let i=0;i<51;i++)await createLocalCommentsRepository(localStorage,`other-${i}`,()=>({game,player,rivalry})).send({id:`reply-${i}`,gameId:game.id,authorPlayerId:'p',body:'reply',replyToId:parent.id});
 repo.subscribe=()=>()=>{};
 function View(){const c=useGameComments();return <><button onClick={()=>void c.showLatest()}>Refresh latest</button><div>{c.references.map(r=><span key={r.id}>{r.deletedAt?'quote removed':r.body}</span>)}</div></>;}
 const view=render(<GameCommentsProvider game={game} rivalry={rivalry} players={[player]} repository={repo}><View/></GameCommentsProvider>);
 await screen.findByText('private quote');await repo.remove(parent.id,1);fireEvent.click(screen.getByText('Refresh latest'));
 await screen.findByText('quote removed');expect(screen.queryByText('private quote')).toBeNull();view.unmount();
});

it('bounds reply-reference requests while paging beyond 200 distinct parents',async()=>{
 localStorage.clear();
 const game:Game={id:'many-refs',rivalry_id:'r',revision:1,started_at:new Date().toISOString(),ended_at:null,goals:[]};
 const player:Player={id:'p',name:'josh',created_at:game.started_at},rivalry:Rivalry={id:'r',player_a:'josh',player_b:'brooks',created_at:game.started_at};
 const repo=createLocalCommentsRepository(localStorage,'owner',()=>({game,player,rivalry}));
 const base=await repo.send({id:'base',gameId:game.id,authorPlayerId:'p',body:'base',replyToId:null});
 const rows=Array.from({length:250},(_,i)=>({...base,id:`p${i}`,body:`parent ${i}`,createdAt:new Date(1000+i).toISOString(),changeSeq:i+1}));
 rows.push(...Array.from({length:250},(_,i)=>({...base,id:`c${i}`,body:`child ${i}`,replyToId:`p${i}`,createdAt:new Date(10000+i).toISOString(),changeSeq:i+251})));
 localStorage.setItem('tabletalk.comments.preview.v1',JSON.stringify({rows,originals:{}}));
 let calls=0;const refs=repo.references;repo.references=async(...args)=>{if(++calls>25)throw new Error('Reference loop');return refs(...args);};
 function View(){const c=useGameComments();return <><button disabled={c.loading} onClick={()=>void c.loadEarlier()}>Earlier refs</button><div>{c.references.map(r=><span key={r.id}>{r.body}</span>)}</div></>;}
 const view=render(<GameCommentsProvider game={game} rivalry={rivalry} players={[player]} repository={repo}><View/></GameCommentsProvider>);
 await screen.findByText('parent 200');
 for(const first of [150,100,50,0]){fireEvent.click(screen.getByText('Earlier refs'));await screen.findByText(`parent ${first}`);}
 expect(calls).toBeLessThan(20);expect(screen.queryByText('parent 249')).toBeNull();view.unmount();
});

it('sends an emoji without clearing a text reply draft and emits only one accepted echo',async()=>{
 localStorage.clear();const game:Game={id:'emoji-game',rivalry_id:'r',revision:1,started_at:new Date().toISOString(),ended_at:null,goals:[]};
 const player:Player={id:'p',name:'josh',created_at:game.started_at},rivalry:Rivalry={id:'r',player_a:'josh',player_b:'brooks',created_at:game.started_at};
 const repo=createLocalCommentsRepository(localStorage,'mine',()=>({game,player,rivalry}));
 let controller:ReturnType<typeof useGameComments>;
 function View(){controller=useGameComments();return <><button onClick={()=>void controller.sendEmoji('p','max-f')}>Emoji</button><input aria-label="emoji draft" value={controller.draft} onChange={e=>controller.setDraft(e.target.value)}/><span>{controller.rows.map(r=>r.body).join(',')}</span></>;}
 const view=render(<GameCommentsProvider game={game} rivalry={rivalry} players={[player]} repository={repo}><View/></GameCommentsProvider>);
 await waitFor(()=>expect(controller!.loading).toBe(false));
 fireEvent.change(screen.getByLabelText('emoji draft'),{target:{value:'keep my words'}});fireEvent.click(screen.getByText('Emoji'));
 await screen.findByText(':max-f:');expect((screen.getByLabelText('emoji draft') as HTMLInputElement).value).toBe('keep my words');
 expect(controller!.echoes.snapshot()).toHaveLength(1);expect((await repo.load(game.id)).items).toHaveLength(1);view.unmount();
});

it('suppresses history and reconnect catch-up but animates fresh remote messages while comments are closed',async()=>{
 localStorage.clear();const game:Game={id:'live-echo',rivalry_id:'r',revision:1,started_at:new Date().toISOString(),ended_at:null,goals:[]};
 const player:Player={id:'p',name:'josh',created_at:game.started_at},rivalry:Rivalry={id:'r',player_a:'josh',player_b:'brooks',created_at:game.started_at};
 const context=()=>({game,player,rivalry});
 const repo=createLocalCommentsRepository(localStorage,'reader',context);
 const post=(id:string)=>createLocalCommentsRepository(localStorage,id,context).send({id,gameId:game.id,authorPlayerId:'p',body:'',replyToId:null,kind:'emoji',emojiId:'max-f'});
 await post('history');let changed=()=>{},connection=(_state:'connected'|'reconnecting')=>{};
 repo.subscribe=(_id,onChange,onStatus)=>{changed=onChange;connection=onStatus;onStatus('connected');return ()=>{};};
 let controller:ReturnType<typeof useGameComments>;
 function View(){controller=useGameComments();return <span data-testid="echo-total">{controller.total}</span>;}
 const view=render(<GameCommentsProvider game={game} rivalry={rivalry} players={[player]} repository={repo}><View/></GameCommentsProvider>);
 await waitFor(()=>expect(controller!.loading).toBe(false));expect(controller!.echoes.snapshot()).toHaveLength(0);
 await post('fresh');changed();await waitFor(()=>expect(controller!.total).toBe(2));expect(controller!.echoes.snapshot()).toHaveLength(1);
 connection('reconnecting');await post('catchup');connection('connected');await waitFor(()=>expect(controller!.total).toBe(3));expect(controller!.echoes.snapshot()).toHaveLength(0);
 await post('fresh-again');changed();await waitFor(()=>expect(controller!.total).toBe(4));expect(controller!.echoes.snapshot()).toHaveLength(1);
 controller!.setEffectsEnabled(false);await post('off');changed();await waitFor(()=>expect(controller!.total).toBe(5));expect(controller!.echoes.snapshot()).toHaveLength(0);
 controller!.setEffectsEnabled(true);fireEvent.focus(window);await waitFor(()=>expect(controller!.status).toBe('connected'));expect(controller!.echoes.snapshot()).toHaveLength(0);
 view.rerender(<GameCommentsProvider game={{...game,ended_at:new Date().toISOString()}} rivalry={rivalry} players={[player]} repository={repo}><View/></GameCommentsProvider>);
 await post('after-end');changed();await waitFor(()=>expect(controller!.total).toBe(6));expect(controller!.echoes.snapshot()).toHaveLength(0);view.unmount();
});

it('uses fresh server deltas for echoes when a send acknowledgement has a different clock',async()=>{
 localStorage.clear();const game:Game={id:'clock-echo',rivalry_id:'r',revision:1,started_at:new Date().toISOString(),ended_at:null,goals:[]};
 const player:Player={id:'p',name:'josh',created_at:game.started_at},rivalry:Rivalry={id:'r',player_a:'josh',player_b:'brooks',created_at:game.started_at};
 const repo=createLocalCommentsRepository(localStorage,'mine',()=>({game,player,rivalry}));repo.subscribe=()=>()=>{};
 const realSend=repo.send,realChanges=repo.changes;
 repo.send=async input=>{const saved=await realSend(input);saved.createdAt=new Date(Date.now()+60000).toISOString();const data=JSON.parse(localStorage.getItem('tabletalk.comments.preview.v1')!);data.rows[0]=saved;localStorage.setItem('tabletalk.comments.preview.v1',JSON.stringify(data));return saved;};
 repo.changes=async(...args)=>({...await realChanges(...args),serverNow:new Date(Date.now()+60000).toISOString()});
 let c:ReturnType<typeof useGameComments>;function View(){c=useGameComments();return <button onClick={()=>void c.sendEmoji('p','max-f')}>Clock send</button>;}
 const view=render(<GameCommentsProvider game={game} rivalry={rivalry} players={[player]} repository={repo}><View/></GameCommentsProvider>);
 await waitFor(()=>expect(c!.loading).toBe(false));fireEvent.click(screen.getByText('Clock send'));
 await waitFor(()=>expect(c!.sending).toBe(false));expect(c!.echoes.snapshot()).toHaveLength(1);view.unmount();
});

it('does not swallow a concurrent remote emoji in the post-send refresh',async()=>{
 localStorage.clear();const game:Game={id:'concurrent-echo',rivalry_id:'r',revision:1,started_at:new Date().toISOString(),ended_at:null,goals:[]};
 const player:Player={id:'p',name:'josh',created_at:game.started_at},rivalry:Rivalry={id:'r',player_a:'josh',player_b:'brooks',created_at:game.started_at};
 const context=()=>({game,player,rivalry}),repo=createLocalCommentsRepository(localStorage,'mine',context);repo.subscribe=()=>()=>{};const send=repo.send;
 repo.send=async input=>{const own=await send(input);await createLocalCommentsRepository(localStorage,'remote',context).send({...input,id:'remote',emojiId:'sad-frank'});return own;};
 let c:ReturnType<typeof useGameComments>;function View(){c=useGameComments();return <button onClick={()=>void c.sendEmoji('p','max-f')}>Concurrent send</button>;}
 const view=render(<GameCommentsProvider game={game} rivalry={rivalry} players={[player]} repository={repo}><View/></GameCommentsProvider>);
 await waitFor(()=>expect(c!.loading).toBe(false));fireEvent.click(screen.getByText('Concurrent send'));
 await waitFor(()=>expect(c!.total).toBe(2));expect(c!.echoes.snapshot()).toHaveLength(2);view.unmount();
});

it('keeps reconnect catch-up suppressed when a prior request finishes after reconnection',async()=>{
 localStorage.clear();const game:Game={id:'race-echo',rivalry_id:'r',revision:1,started_at:new Date().toISOString(),ended_at:null,goals:[]};
 const player:Player={id:'p',name:'josh',created_at:game.started_at},rivalry:Rivalry={id:'r',player_a:'josh',player_b:'brooks',created_at:game.started_at};
 const context=()=>({game,player,rivalry}),repo=createLocalCommentsRepository(localStorage,'reader',context);let changed=()=>{},status=(_s:'connected'|'reconnecting')=>{};
 repo.subscribe=(_id,fn,st)=>{changed=fn;status=st;st('connected');return ()=>{};};
 const realChanges=repo.changes;let defer=false,release:(value:Awaited<ReturnType<typeof realChanges>>)=>void=()=>{};
 repo.changes=async(...args)=>{const result=await realChanges(...args);if(defer){defer=false;return new Promise(resolve=>{release=()=>resolve(result);});}return result;};
 let c:ReturnType<typeof useGameComments>;function View(){c=useGameComments();return <span>{c.total}</span>;}
 const view=render(<GameCommentsProvider game={game} rivalry={rivalry} players={[player]} repository={repo}><View/></GameCommentsProvider>);
 await waitFor(()=>expect(c!.loading).toBe(false));defer=true;changed();await new Promise(resolve=>setTimeout(resolve,0));
 status('reconnecting');await createLocalCommentsRepository(localStorage,'remote',context).send({id:'catchup-race',gameId:game.id,authorPlayerId:'p',body:'',replyToId:null,kind:'emoji',emojiId:'max-f'});status('connected');release({} as never);
 await waitFor(()=>expect(c!.total).toBe(1));expect(c!.echoes.snapshot()).toHaveLength(0);view.unmount();
});


it('shows a fresh spectator emoji over the scorer with comments closed and inside fullscreen',async()=>{
 localStorage.clear();
 const game:Game={id:'scorer-echo',rivalry_id:'r',revision:1,started_at:new Date().toISOString(),ended_at:null,goals:[]};
 const player:Player={id:'p',name:'josh',created_at:game.started_at};
 const rivalry:Rivalry={id:'r',player_a:'josh',player_b:'brooks',created_at:game.started_at};
 const context=()=>({game,player,rivalry});
 const scorer=createLocalCommentsRepository(localStorage,'scorer',context);
 let controller:ReturnType<typeof useGameComments>;
 function ClosedScorer(){controller=useGameComments();return <section className="live-score-panel"><button>Score goal</button><details><summary>Comments</summary></details><dialog className="table-mode"><div className="table-surface"/></dialog></section>;}
 const view=render(<GameCommentsProvider game={game} rivalry={rivalry} players={[player]} repository={scorer}><ClosedScorer/></GameCommentsProvider>);
 try {
  await waitFor(()=>expect(controller!.loading).toBe(false));
  await createLocalCommentsRepository(localStorage,'spectator',context).send({id:'remote-scorer-echo',gameId:game.id,authorPlayerId:'p',body:'',replyToId:null,kind:'emoji',emojiId:'max-f'});
  await waitFor(()=>expect(document.querySelector('.comment-echo img')?.getAttribute('src')).toContain('max-f'));
  expect(view.container.querySelector('details')!.open).toBe(false);
  const dialog=view.container.querySelector('dialog')!;dialog.open=true;
  await waitFor(()=>expect(dialog.querySelector('.table-surface .comment-echo img')).toBeTruthy());
  dialog.open=false;
  await waitFor(()=>expect(document.body.querySelector(':scope > .comment-echoes .comment-echo img')).toBeTruthy());
 } finally {view.unmount();}
});
