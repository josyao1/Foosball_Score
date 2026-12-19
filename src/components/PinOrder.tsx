import { useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Pin } from 'lucide-react';
import { Dialog } from './Dialog';
import type { Thread } from '../lib/forum';
import './pin-order.css';

export function PinOrder({pins,save}:{pins:Thread[];save:(before:string[],after:string[])=>Promise<void>}){
  const [draft,setDraft]=useState<Thread[]>();
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [before,setBefore]=useState<string[]>([]);
  function move(i:number,step:number){
    if(!draft||saving)return;
    const next=draft.slice();
    next.splice(i+step,0,...next.splice(i,1));
    setDraft(next);
  }
  async function submit(){
    if(!draft||saving)return;
    setSaving(true);
    try{await save(before,draft.map(t=>t.id));setDraft(undefined);}
    catch(e){setError(e instanceof Error?e.message:'Couldn’t save the order. Try again.');}
    finally{setSaving(false);}
  }
  if(!draft&&pins.length<2)return null;
  return <>
    <button type="button" className="pin-sort" aria-label="Reorder pins" title="Reorder pins"
      onClick={()=>{setBefore(pins.map(t=>t.id));setDraft(pins);setError('')}}>
      <ArrowUpDown size={16} aria-hidden="true"/>
    </button>
    {draft&&<Dialog className="pin-order" title="Reorder pins" dismissible={!saving} onClose={()=>setDraft(undefined)}>
      <ol aria-live="polite">{draft.map((t,i)=>{
        const name=t.title||t.body.slice(0,75);
        return <li key={t.id}><b>{i+1}</b><span>{name}</span>
          <button type="button" disabled={saving||!i} aria-label={'Move '+name+' up'} onClick={()=>move(i,-1)}><ArrowUp size={18}/></button>
          <button type="button" disabled={saving||i===draft.length-1} aria-label={'Move '+name+' down'} onClick={()=>move(i,1)}><ArrowDown size={18}/></button>
        </li>;
      })}</ol>
      {error&&<p role="alert">{error}</p>}
      <div className="dialog-actions">
        <button className="button" type="button" disabled={saving} onClick={()=>setDraft(undefined)}>Cancel</button>
        <button className="button primary" type="button" disabled={saving||draft.every((t,i)=>t.id===before[i])} onClick={submit}><Pin size={15}/>{saving?'Saving…':'Save order'}</button>
      </div>
    </Dialog>}
  </>;
}
