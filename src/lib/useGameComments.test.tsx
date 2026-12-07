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
