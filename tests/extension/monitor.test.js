import {afterEach,expect,it,vi} from 'vitest';
import {installMonitor} from '../../extensions/tabletalk-live/monitor.js';
const id='11111111-1111-4111-8111-111111111111',base='https://foosball-score.vercel.app';
function harness(){
 const handlers={},state={badge:'',title:'',tabs:[],alarm:null};
 const event=name=>({addListener(fn){handlers[name]=fn;}});
 const chrome={action:{onClicked:event('click'),async setBadgeText({text}){state.badge=text;},async setBadgeBackgroundColor({color}){state.color=color;},async setBadgeTextColor(){},async setTitle({title}){state.title=title;}},runtime:{onStartup:event('startup'),onInstalled:event('installed')},alarms:{onAlarm:event('alarm'),async get(){return state.alarm;},async create(name,options){state.alarm={name,...options};}},tabs:{async create({url}){state.tabs.push(url);}}};
 let payload={version:1,checkedAt:new Date().toISOString(),games:[]};
 const fetcher=vi.fn(async()=>{if(payload instanceof Error)throw payload;return new Response(JSON.stringify(payload));});
 const ready=installMonitor(chrome,fetcher);
 return {state,handlers,fetcher,ready,set(value){payload=value;},live(games=[{id,players:'Josh vs Brooks',paused:false}]){payload={version:1,checkedAt:new Date().toISOString(),games};}};
}
afterEach(()=>{vi.useRealTimers();});
it('shows LIVE on install, removes it after finish, and opens the fresh spectator link only on click',async()=>{
 const h=harness();await h.ready;h.live();await h.handlers.installed();expect(h.state.badge).toBe('LIVE');expect(h.state.color).toBe('#287A45');expect(h.state.title).toContain('Josh vs Brooks');expect(h.state.tabs).toEqual([]);
 await h.handlers.click();expect(h.state.tabs).toEqual([`${base}/game/${id}/watch`]);
 h.live([]);await h.handlers.alarm({name:'live-status'});expect(h.state.badge).toBe('');await h.handlers.click();expect(h.state.tabs.at(-1)).toBe(`${base}/`);
});
it('refreshes after restart and recreates the periodic alarm if it is lost',async()=>{
 const h=harness();await h.ready;h.state.alarm=null;h.live();await h.handlers.startup();expect(h.state.alarm.periodInMinutes).toBe(.5);expect(h.state.badge).toBe('LIVE');
});
it('opens Home for multiple games and explains paused games on hover',async()=>{
 const h=harness();await h.ready;h.live([{id,players:'Josh vs Brooks',paused:true}]);await h.handlers.installed();expect(h.state.title).toContain('Paused');expect(h.state.badge).toBe('LIVE');
 h.live([{id,players:'Josh vs Brooks',paused:false},{id:'22222222-2222-4222-8222-222222222222',players:'Chris vs Kevin',paused:false}]);await h.handlers.click();expect(h.state.tabs.at(-1)).toBe(`${base}/`);expect(h.state.title).toContain('Multiple');
});
it('clears misleading live badges on network errors, old responses and unsafe game IDs',async()=>{
 const h=harness();await h.ready;
 for(const payload of [new Error('offline'),{version:1,checkedAt:'2000-01-01T00:00:00Z',games:[]},{version:1,checkedAt:new Date().toISOString(),games:[{id:'https://evil.example',players:'X',paused:false}]},{version:1,checkedAt:new Date().toISOString(),games:null}]){
  h.live();await h.handlers.installed();expect(h.state.badge).toBe('LIVE');h.set(payload);await h.handlers.click();expect(h.state.badge).toBe('');expect(h.state.title).toContain('unavailable');expect(h.state.tabs.at(-1)).toBe(`${base}/`);
 }
});
it('ignores unrelated alarms and rechecks on click rather than using a saved live game',async()=>{
 const h=harness();await h.ready;h.live();await h.handlers.installed();const count=h.fetcher.mock.calls.length;await h.handlers.alarm({name:'unrelated'});expect(h.fetcher.mock.calls.length).toBe(count);h.live([]);await h.handlers.click();expect(h.state.tabs.at(-1)).toBe(`${base}/`);expect(h.fetcher.mock.calls.at(-1)[0]).toContain('?fresh=');
});
