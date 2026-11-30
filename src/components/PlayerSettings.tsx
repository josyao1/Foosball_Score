import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { useStore } from '../lib/store';
import { playerAppearance } from '../lib/playerAppearance';
import type { Player, PlayerAppearance } from '../lib/types';
import { Dialog } from './Dialog';
import { PlayerJersey } from './PlayerJersey';
import './player-settings.css';

const colorFields = [['color','Shirt'],['trim','Trim'],['lettering','Letters']] as const;
function hexColor(value:string) {
 const text=value.trim();
 return /^#?[0-9a-f]{6}$/i.test(text) ? `#${text.replace(/^#/,'')}` : null;
}
function PlayerEditor({player,onClose,onSaved}:{player:Player;onClose:()=>void;onSaved:()=>void}) {
 const store=useStore();
 const [name,setName]=useState(player.name);
 const [appearance,setAppearance]=useState(()=>playerAppearance(player));
 const [colors,setColors]=useState(()=>{
  const kit=playerAppearance(player);
  return {color:kit.color,trim:kit.trim,lettering:kit.lettering};
 });
 const [saving,setSaving]=useState(false),[error,setError]=useState('');
 const change=(key:keyof PlayerAppearance,value:string)=>setAppearance(a=>({...a,[key]:value}));
 async function save(e:React.FormEvent) {
  e.preventDefault();if(saving)return;setSaving(true);setError('');
  try {
   if(colorFields.some(([key])=>!hexColor(colors[key])))throw new Error('Enter a six-digit hex code for each color, like #4E2A84.');
   await store.updatePlayer(player,{name,appearance});onSaved();
  }
  catch(e){setError(e instanceof Error?e.message:'Could not save player.');setSaving(false);}
 }
 return <Dialog title="Edit player" onClose={onClose} dismissible={!saving} closeOnBackdrop className="player-settings-dialog">
  <form className="player-settings-form" onSubmit={e=>void save(e)}>
   <div className="player-settings-preview"><PlayerJersey name={name} appearance={appearance}/><div><strong>{name||'Player'}</strong><span>{appearance.subtitle||'Your table, your team.'}</span></div></div>
   <label>Name<input autoFocus value={name} onChange={e=>setName(e.target.value)} required maxLength={40} disabled={saving} autoComplete="off"/></label>
   <label>Subtitle<input value={appearance.subtitle} onChange={e=>change('subtitle',e.target.value)} maxLength={100} disabled={saving} placeholder="Team or role"/></label>
   <label>Jersey lettering<input value={appearance.letters} onChange={e=>change('letters',e.target.value)} required maxLength={6} disabled={saving} autoComplete="off"/></label>
   <fieldset className="player-settings-colors"><legend>Uniform colors · hex codes</legend>{colorFields.map(([key,label])=><label key={key}>
    <span>{label}</span><span className="player-settings-hex">
     <i aria-hidden="true" style={{backgroundColor:appearance[key]}}/>
     <input type="text" aria-label={`${label} color`} value={colors[key]} placeholder="#4E2A84" required pattern="#?[0-9a-fA-F]{6}" maxLength={7} spellCheck={false} autoComplete="off" autoCapitalize="off" title="Six-digit hex code, with or without #" onChange={e=>{
      const value=e.target.value.trim();setColors(c=>({...c,[key]:value}));
      const valid=hexColor(value);if(valid)change(key,valid);
     }} disabled={saving}/>
    </span>
   </label>)}</fieldset>
   {error&&<p className="form-error" role="alert">{error}</p>}
   <div className="player-settings-actions"><button type="button" className="text-button" onClick={onClose} disabled={saving}>Cancel</button><button className="button primary" disabled={saving||store.busy}>{saving?'Saving…':'Save changes'}</button></div>
  </form>
 </Dialog>;
}
export function PlayerSettings() {
 const {players=[],loading,error,refresh}=useStore();
 const [editing,setEditing]=useState<Player|null>(null),[notice,setNotice]=useState('');
 return <section className="player-settings" aria-label="Player settings">
  <p className="muted">Names, jerseys, and subtitles. Shared across the table.</p>
  {loading?<p>Loading players…</p>:error?<p role="alert">{error} <button className="text-button" onClick={()=>void refresh()}>Retry</button></p>:null}
  {notice&&<p role="status">{notice}</p>}
  <div className="player-settings-list">{[...players].sort((a,b)=>a.name.localeCompare(b.name)).map(player=><button key={player.id} className="player-settings-row" onClick={()=>{setNotice('');setEditing(player);}} aria-label={`Edit ${player.name}`}>
   <PlayerJersey name={player.name} appearance={playerAppearance(player)} decorative/><span><strong>{player.name}</strong><small>{playerAppearance(player).subtitle||'No subtitle'}</small></span><Pencil size={17}/>
  </button>)}</div>
  {!loading&&!error&&!players.length&&<p>No players yet. Add one from the Players tab.</p>}
  {editing&&<PlayerEditor player={editing} onClose={()=>setEditing(null)} onSaved={()=>{setEditing(null);setNotice('Player updated.');}}/>}
 </section>;
}
